import { Schema, model, type InferSchemaType } from "mongoose";

// A WaitRequest means "someone is waiting for an auto at this stop".
// Passengers don't log in yet (Weekend 7), so each phone gets a random
// deviceId that the browser keeps in localStorage.
//
// Wait requests are short-lived on purpose. If someone taps "I'm waiting" and
// then walks away, we don't want drivers seeing them forever, so MongoDB
// deletes each request by itself once `expiresAt` has passed (TTL index below).
const waitRequestSchema = new Schema(
  {
    route: { type: Schema.Types.ObjectId, ref: "Route", required: true },
    // Index into route.stops, same idea as Trip.currentStopIndex.
    stopIndex: { type: Number, required: true, min: 0 },
    deviceId: { type: String, required: true },
    // Set to "now + 15 min" each time the passenger says they're waiting,
    // so tapping "Still waiting" pushes it back.
    expiresAt: { type: Date, required: true },
  },
  { timestamps: true }
);

// TTL index: MongoDB deletes a document once the time in `expiresAt` has
// passed (expireAfterSeconds: 0 = "delete AT that time, not later").
//
// Two things to know about TTL:
// 1. A background job runs about once a minute, so a document can stay up to
//    ~60s past its time. Queries must still filter `expiresAt > now`.
// 2. The deletion is silent: no event tells our server it happened. That's why
//    browsers get each request's `expiresAt` and stop counting it themselves.
waitRequestSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

// One phone waits at ONE stop per route. Saying "I'm waiting" again (at the
// same or another stop) updates the same document instead of adding a new one.
waitRequestSchema.index({ route: 1, deviceId: 1 }, { unique: true });

export type WaitRequestDoc = InferSchemaType<typeof waitRequestSchema>;
export const WaitRequest = model("WaitRequest", waitRequestSchema);

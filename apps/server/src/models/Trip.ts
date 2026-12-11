import { Schema, model, type InferSchemaType } from "mongoose";

// A Trip is one auto's single run along a route.
//
// Lifecycle (state machine) — trips only move forward:
//
//   LOADING ──► DEPARTED ──► COMPLETED
//      │            │
//      └────────────┴──► CANCELLED
//
// The rules for moving between states live in services/trip.service.ts.
export const TRIP_STATUSES = ["LOADING", "DEPARTED", "COMPLETED", "CANCELLED"] as const;
export type TripStatus = (typeof TRIP_STATUSES)[number];

// A trip is "active" while the auto is on the road (loading or moving).
export const ACTIVE_STATUSES: TripStatus[] = ["LOADING", "DEPARTED"];

const tripSchema = new Schema(
  {
    route: { type: Schema.Types.ObjectId, ref: "Route", required: true, index: true },
    // No auth yet, so we store a plain driver name/vehicle number for now.
    driverName: { type: String, required: true, trim: true },
    vehicleNumber: { type: String, required: true, uppercase: true, trim: true },
    capacity: { type: Number, default: 6, min: 1, max: 10 },
    seatsFilled: { type: Number, default: 0, min: 0 },
    status: { type: String, enum: TRIP_STATUSES, default: "LOADING", index: true },
    // Index into route.stops of the last stop the auto reached (0 = the stand).
    currentStopIndex: { type: Number, default: 0, min: 0 },
    // Copied from the route when the trip starts, so "advance to next stop"
    // can check the limit without loading the route again (denormalization).
    stopCount: { type: Number, required: true, min: 2 },
    departedAt: Date,
    completedAt: Date,
    cancelledAt: Date,
  },
  { timestamps: true }
);

// Database-level rule: one vehicle can have only ONE active trip at a time.
// "partialFilterExpression" means the unique check only applies to documents
// that match it — finished/cancelled trips don't count, so the same auto
// can do many trips over a day.
tripSchema.index(
  { vehicleNumber: 1 },
  { unique: true, partialFilterExpression: { status: { $in: ACTIVE_STATUSES } } }
);

export type TripDoc = InferSchemaType<typeof tripSchema>;
export const Trip = model("Trip", tripSchema);

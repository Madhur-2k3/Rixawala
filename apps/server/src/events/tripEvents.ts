// A tiny in-process "event bus" for trip changes.
//
//   trip.service.ts  --emit("trip:changed")-->  tripEvents  --> realtime/socket.ts --> browsers
//
// Why not call Socket.IO directly from the service?
// - The service stays about business rules only (easy to test, no network code).
// - Anything else can listen too later (notifications, analytics) without
//   touching the service.
// - In Phase 2 we can swap this for Redis pub/sub so events reach EVERY
//   server instance, not just this one.
import { EventEmitter } from "node:events";

export type TripChangedEvent = {
  routeCode: string;
  trip: unknown; // the full trip, as the API returns it
};

type TripEventMap = {
  "trip:changed": [TripChangedEvent];
};

export const tripEvents = new EventEmitter<TripEventMap>();

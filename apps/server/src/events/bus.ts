// A tiny in-process "event bus" for things that change.
//
//   trip.service.ts    --emit("trip:changed")-->     bus --> realtime/socket.ts --> browsers
//   waiting.service.ts --emit("waiting:changed")-->  bus --> realtime/socket.ts --> browsers
//
// Why not call Socket.IO directly from the services?
// - The services stay about business rules only (easy to test, no network code).
// - Anything else can listen too later (notifications, analytics) without
//   touching the services.
// - In Phase 2 we can swap this for Redis pub/sub so events reach EVERY
//   server instance, not just this one.
import { EventEmitter } from "node:events";

export type TripChangedEvent = {
  routeCode: string;
  trip: unknown; // the full trip, as the API returns it
};

export type WaitingChangedEvent = {
  routeCode: string;
  waiting: unknown[]; // every live wait request on the route (see waiting.service.ts)
};

type BusEventMap = {
  "trip:changed": [TripChangedEvent];
  "waiting:changed": [WaitingChangedEvent];
};

export const bus = new EventEmitter<BusEventMap>();

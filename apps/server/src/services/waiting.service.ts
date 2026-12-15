// Rules for "I'm waiting at this stop".
// Same split as trip.service.ts: rules here, HTTP in routes/waiting.routes.ts.
import type { Types } from "mongoose";
import { Route, WaitRequest } from "../models";
import { HttpError } from "../middleware/errorHandler";
import { bus } from "../events/bus";

export const WAIT_MINUTES = 15;

// What browsers see about each wait request. No deviceId, so nobody can tell
// which phone is waiting where, or remove someone else's request.
export type WaitingEntry = { stopIndex: number; expiresAt: Date };

async function getRouteOrThrow(routeCode: string) {
  const route = await Route.findOne({ code: routeCode.toUpperCase(), isActive: true })
    .select("_id code stops")
    .lean();
  if (!route) throw new HttpError(404, `Route ${routeCode} not found`);
  return route;
}

// Every wait request on the route that hasn't expired yet.
async function findWaiting(routeId: Types.ObjectId): Promise<WaitingEntry[]> {
  return WaitRequest.find({
    route: routeId,
    // The TTL job may not have deleted expired requests yet (it runs about
    // once a minute), so we filter them out ourselves.
    expiresAt: { $gt: new Date() },
  })
    .select({ _id: 0, stopIndex: 1, expiresAt: 1 })
    .sort({ stopIndex: 1 })
    .lean();
}

// Tell every screen on the route the new list. We send the whole list, not
// "+1 at stop 2": it's small, and a screen that missed an event is fixed by
// the next one instead of staying wrong.
async function announce(routeId: Types.ObjectId, routeCode: string) {
  const waiting = await findWaiting(routeId);
  bus.emit("waiting:changed", { routeCode, waiting });
}

export async function listWaiting(routeCode: string): Promise<WaitingEntry[]> {
  const route = await Route.findOne({ code: routeCode.toUpperCase() }).select("_id").lean();
  if (!route) return [];
  return findWaiting(route._id);
}

// "I'm waiting at stop #stopIndex". Calling it again moves the passenger to
// another stop or, for the same stop, restarts the 15 minutes.
export async function startWaiting(input: { routeCode: string; stopIndex: number; deviceId: string }) {
  const route = await getRouteOrThrow(input.routeCode);

  if (input.stopIndex >= route.stops.length) {
    throw new HttpError(400, `Route ${route.code} has only ${route.stops.length} stops`);
  }
  if (input.stopIndex === route.stops.length - 1) {
    throw new HttpError(400, "Autos don't pick up at the last stop");
  }

  const expiresAt = new Date(Date.now() + WAIT_MINUTES * 60_000);

  // Upsert = "update it if it exists, otherwise insert it", in one operation.
  // If two taps race and both try to insert, the unique index on
  // { route, deviceId } stops a duplicate, and MongoDB retries the loser as
  // an update by itself.
  await WaitRequest.findOneAndUpdate(
    { route: route._id, deviceId: input.deviceId },
    { $set: { stopIndex: input.stopIndex, expiresAt } },
    { upsert: true }
  );

  await announce(route._id, route.code);
  return { routeCode: route.code, stopIndex: input.stopIndex, expiresAt };
}

// "I got an auto" / "I'm not waiting any more".
export async function stopWaiting(input: { routeCode: string; deviceId: string }) {
  const route = await getRouteOrThrow(input.routeCode);
  const { deletedCount } = await WaitRequest.deleteOne({ route: route._id, deviceId: input.deviceId });
  if (deletedCount > 0) await announce(route._id, route.code);
}

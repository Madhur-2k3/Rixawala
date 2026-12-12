// All the RULES about trips live here — not in the route handlers.
// Route handlers only deal with HTTP (read the request, send a response).
// This split means the same rules can be reused later by Socket.IO events,
// the simulator, or tests, without copying code.
import { Route, Trip, TRIP_STATUSES, ACTIVE_STATUSES, type TripStatus } from "../models";
import { HttpError } from "../middleware/errorHandler";
import { tripEvents } from "../events/tripEvents";

// ---------------------------------------------------------------------------
// State machine: which status can move to which.
// ---------------------------------------------------------------------------
const ALLOWED_MOVES: Record<TripStatus, TripStatus[]> = {
  LOADING: ["DEPARTED", "CANCELLED"],
  DEPARTED: ["COMPLETED", "CANCELLED"],
  COMPLETED: [], // final
  CANCELLED: [], // final
};

// When a trip enters a status, record the time in this field.
const TIMESTAMP_FIELD: Partial<Record<TripStatus, string>> = {
  DEPARTED: "departedAt",
  COMPLETED: "completedAt",
  CANCELLED: "cancelledAt",
};

// Every trip we send back includes these route fields, so the client always
// gets the SAME shape whether it started, read or updated a trip.
const ROUTE_FIELDS = "code name";

// Announce that a trip changed (anyone listening, e.g. Socket.IO, reacts),
// then hand the trip back so callers can `return notify(updated)`.
function notify<T extends { route: unknown }>(trip: T): T {
  // `route` is populated with { code, name } by the queries in this file.
  const routeCode = (trip.route as { code?: string } | null)?.code;
  if (routeCode) tripEvents.emit("trip:changed", { routeCode, trip });
  return trip;
}

// Fetch a trip or throw 404. Used to explain WHY an update didn't happen.
async function getTripOrThrow(id: string) {
  const trip = await Trip.findById(id).lean();
  if (!trip) throw new HttpError(404, `Trip ${id} not found`);
  return trip;
}

// ---------------------------------------------------------------------------
// Create + read
// ---------------------------------------------------------------------------
export async function startTrip(input: {
  routeCode: string;
  driverName: string;
  vehicleNumber: string;
  capacity?: number;
}) {
  const route = await Route.findOne({ code: input.routeCode.toUpperCase(), isActive: true }).lean();
  if (!route) throw new HttpError(404, `Route ${input.routeCode} not found`);

  try {
    const trip = await Trip.create({
      route: route._id,
      driverName: input.driverName,
      vehicleNumber: input.vehicleNumber,
      capacity: input.capacity,
      stopCount: route.stops.length,
    });
    return notify(await getTrip(String(trip._id))); // re-read with the route filled in
  } catch (err) {
    // 11000 = MongoDB "duplicate key" error. Our partial unique index on
    // vehicleNumber fires when this auto already has an active trip.
    if (err && typeof err === "object" && "code" in err && err.code === 11000) {
      throw new HttpError(409, `Vehicle ${input.vehicleNumber.toUpperCase()} already has an active trip`);
    }
    throw err;
  }
}

export async function listTrips(filter: {
  routeCode?: string;
  status?: TripStatus;
  vehicleNumber?: string;
}) {
  const query: Record<string, unknown> = {};

  if (filter.vehicleNumber) {
    // Stored uppercase without surrounding spaces (see the Trip model).
    query.vehicleNumber = filter.vehicleNumber.trim().toUpperCase();
  }

  if (filter.routeCode) {
    const route = await Route.findOne({ code: filter.routeCode.toUpperCase() }).select("_id").lean();
    if (!route) return []; // unknown route -> simply no trips
    query.route = route._id;
  }
  // Default: only trips that are on the road right now.
  query.status = filter.status ?? { $in: ACTIVE_STATUSES };

  return Trip.find(query)
    .populate("route", ROUTE_FIELDS) // only bring these fields of the route
    .sort({ createdAt: 1 }) // oldest first = the auto that has waited longest
    .lean();
}

export async function getTrip(id: string) {
  const trip = await Trip.findById(id).populate("route", ROUTE_FIELDS).lean();
  if (!trip) throw new HttpError(404, `Trip ${id} not found`);
  return trip;
}

// ---------------------------------------------------------------------------
// Seats — the race-condition-safe way
// ---------------------------------------------------------------------------
// WRONG way (don't do this):
//   const trip = await Trip.findById(id);   // two taps both read seats = 5
//   trip.seatsFilled += 1;                  // both compute 6... or 7
//   await trip.save();                      // both save -> overfilled!
//
// RIGHT way: ONE atomic database operation that checks AND updates together.
// MongoDB guarantees no other write can sneak in between the check and the $inc.
export async function changeSeats(id: string, delta: number) {
  const updated = await Trip.findOneAndUpdate(
    {
      _id: id,
      status: { $in: ACTIVE_STATUSES },
      // $expr lets us compare fields of the same document:
      // 0 <= seatsFilled + delta <= capacity
      $expr: {
        $and: [
          { $gte: [{ $add: ["$seatsFilled", delta] }, 0] },
          { $lte: [{ $add: ["$seatsFilled", delta] }, "$capacity"] },
        ],
      },
    },
    { $inc: { seatsFilled: delta } },
    { new: true } // return the document AFTER the update
  )
    .populate("route", ROUTE_FIELDS)
    .lean();

  if (updated) return notify(updated);

  // Nothing matched. Load the trip to give a helpful error message.
  const trip = await getTripOrThrow(id);
  if (!ACTIVE_STATUSES.includes(trip.status as TripStatus)) {
    throw new HttpError(409, `Trip is ${trip.status}; seats can't change`);
  }
  if (delta > 0) {
    throw new HttpError(409, `Only ${trip.capacity - trip.seatsFilled} seat(s) left`);
  }
  throw new HttpError(409, `Only ${trip.seatsFilled} passenger(s) on board`);
}

// ---------------------------------------------------------------------------
// Status changes
// ---------------------------------------------------------------------------
async function moveTo(id: string, to: TripStatus) {
  // Which statuses are allowed to move to `to`? e.g. to=COMPLETED -> [DEPARTED]
  const allowedFrom = TRIP_STATUSES.filter((s) => ALLOWED_MOVES[s].includes(to));

  const set: Record<string, unknown> = { status: to };
  const timeField = TIMESTAMP_FIELD[to];
  if (timeField) set[timeField] = new Date();

  // Same atomic pattern: only update if the CURRENT status allows this move.
  const updated = await Trip.findOneAndUpdate(
    { _id: id, status: { $in: allowedFrom } },
    { $set: set },
    { new: true }
  )
    .populate("route", ROUTE_FIELDS)
    .lean();

  if (updated) return notify(updated);

  const trip = await getTripOrThrow(id);
  throw new HttpError(409, `Can't move a ${trip.status} trip to ${to}`);
}

export const departTrip = (id: string) => moveTo(id, "DEPARTED");
export const completeTrip = (id: string) => moveTo(id, "COMPLETED");
export const cancelTrip = (id: string) => moveTo(id, "CANCELLED");

// Move a departed auto to the next stop on its route.
export async function advanceTrip(id: string) {
  const updated = await Trip.findOneAndUpdate(
    {
      _id: id,
      status: "DEPARTED",
      $expr: { $lt: [{ $add: ["$currentStopIndex", 1] }, "$stopCount"] }, // not past the last stop
    },
    { $inc: { currentStopIndex: 1 } },
    { new: true }
  )
    .populate("route", ROUTE_FIELDS)
    .lean();

  if (updated) return notify(updated);

  const trip = await getTripOrThrow(id);
  if (trip.status !== "DEPARTED") {
    throw new HttpError(409, `Trip is ${trip.status}; only a DEPARTED trip can move to the next stop`);
  }
  throw new HttpError(409, "Already at the last stop; complete the trip instead");
}

// Typed client for the Rixawala API.
// Types mirror the server's Mongoose models (after .populate()).
// Later we can move these into a shared package so they never drift.

export type Stop = {
  _id: string;
  name: string;
  isStand: boolean;
  location: { type: "Point"; coordinates: [number, number] }; // [lng, lat]
};

export type Route = {
  _id: string;
  code: string;
  name: string;
  isActive: boolean;
  stops: { stop: Stop; order: number; fareFromStart: number }[];
};

export type TripStatus = "LOADING" | "DEPARTED" | "COMPLETED" | "CANCELLED";

export type Trip = {
  _id: string;
  route: { _id: string; code: string; name: string }; // populated by the server
  driverName: string;
  vehicleNumber: string;
  capacity: number;
  seatsFilled: number;
  status: TripStatus;
  currentStopIndex: number;
  stopCount: number;
  createdAt: string;
  updatedAt: string;
  departedAt?: string;
  completedAt?: string;
  cancelledAt?: string;
};

// One "I'm waiting here" request. The server never sends the deviceId.
export type WaitingEntry = {
  stopIndex: number;
  expiresAt: string; // ISO date; stop counting it after this time
};

export const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000";

// An error that keeps the HTTP status, so the UI can react differently
// to 404 (not found) vs 409 (conflict, e.g. auto is full).
export class ApiError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

async function request<T>(method: string, path: string, body?: unknown): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${API_URL}${path}`, {
      method,
      headers: body !== undefined ? { "Content-Type": "application/json" } : undefined,
      body: body !== undefined ? JSON.stringify(body) : undefined,
      cache: "no-store",
    });
  } catch {
    // fetch only throws when the server can't be reached at all.
    throw new ApiError(0, "Can't reach the server. Is it running?");
  }

  const data = await res.json().catch(() => null);
  if (!res.ok) {
    // Our server always answers errors as { error: "message" }.
    throw new ApiError(res.status, data?.error ?? `Request failed (${res.status})`);
  }
  return data as T;
}

export const api = {
  // Routes
  getRoutes: () => request<Route[]>("GET", "/api/routes"),
  getRoute: (code: string) => request<Route>("GET", `/api/routes/${code}`),

  // Stops
  // Closest first. radius is in metres.
  nearbyStops: (lat: number, lng: number, radius = 2000) =>
    request<Stop[]>("GET", `/api/stops/nearby?lat=${lat}&lng=${lng}&radius=${radius}`),

  // Trips
  getTrip: (id: string) => request<Trip>("GET", `/api/trips/${id}`),
  findActiveTrip: async (vehicleNumber: string) => {
    const trips = await request<Trip[]>(
      "GET",
      `/api/trips?vehicle=${encodeURIComponent(vehicleNumber)}`
    );
    return trips[0] ?? null;
  },
  startTrip: (input: {
    routeCode: string;
    driverName: string;
    vehicleNumber: string;
    capacity?: number;
  }) => request<Trip>("POST", "/api/trips", input),
  changeSeats: (id: string, delta: number) =>
    request<Trip>("PATCH", `/api/trips/${id}/seats`, { delta }),
  depart: (id: string) => request<Trip>("POST", `/api/trips/${id}/depart`),
  advance: (id: string) => request<Trip>("POST", `/api/trips/${id}/advance`),
  complete: (id: string) => request<Trip>("POST", `/api/trips/${id}/complete`),
  cancel: (id: string) => request<Trip>("POST", `/api/trips/${id}/cancel`),

  // Waiting passengers
  startWaiting: (input: { routeCode: string; stopIndex: number; deviceId: string }) =>
    request<{ routeCode: string; stopIndex: number; expiresAt: string }>("POST", "/api/waiting", input),
  stopWaiting: (routeCode: string, deviceId: string) =>
    request<null>(
      "DELETE",
      `/api/waiting/${encodeURIComponent(deviceId)}?route=${encodeURIComponent(routeCode)}`
    ),
};

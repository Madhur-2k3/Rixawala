// Real-time layer: pushes route changes to browsers with Socket.IO.
//
// How it works:
// 1. A browser connects and says "route:join NDG-BLP".
// 2. We put that socket in a ROOM named "route:NDG-BLP" and send it a
//    snapshot of the route right now (trips + waiting passengers).
// 3. Whenever something on that route changes, we send it to everyone in
//    that room, and only them:
//    - "trip:updated"    a trip changed (seats, status, stop)
//    - "waiting:updated" the list of waiting passengers changed
import type { Server as HttpServer } from "node:http";
import { Server } from "socket.io";
import { env } from "../config/env";
import { bus } from "../events/bus";
import { listTrips } from "../services/trip.service";
import { listWaiting } from "../services/waiting.service";

// Event names + payloads, so typos are caught by TypeScript.
// The browser has a matching copy in apps/web/src/lib/socket.ts.
interface ClientToServerEvents {
  "route:join": (routeCode: string) => void;
  "route:leave": (routeCode: string) => void;
}
interface ServerToClientEvents {
  "route:snapshot": (data: { routeCode: string; trips: unknown[]; waiting: unknown[] }) => void;
  "trip:updated": (trip: unknown) => void;
  "waiting:updated": (data: { routeCode: string; waiting: unknown[] }) => void;
}

const roomFor = (routeCode: string) => `route:${routeCode.trim().toUpperCase()}`;

export function initRealtime(httpServer: HttpServer) {
  const io = new Server<ClientToServerEvents, ServerToClientEvents>(httpServer, {
    cors: { origin: env.CORS_ORIGIN }, // same allowed websites as the REST API
  });

  io.on("connection", (socket) => {
    socket.on("route:join", async (routeCode) => {
      if (typeof routeCode !== "string" || routeCode.trim() === "") return;
      const room = roomFor(routeCode);

      // A screen watches one route at a time: leave any other route room.
      for (const r of socket.rooms) {
        if (r.startsWith("route:") && r !== room) await socket.leave(r);
      }
      await socket.join(room);

      // Send what's happening right now, so the screen isn't empty until the
      // next change. Also runs again after a reconnect (the client re-joins).
      try {
        const [trips, waiting] = await Promise.all([listTrips({ routeCode }), listWaiting(routeCode)]);
        socket.emit("route:snapshot", { routeCode: routeCode.trim().toUpperCase(), trips, waiting });
      } catch (err) {
        console.error("snapshot failed:", err);
      }
    });

    socket.on("route:leave", async (routeCode) => {
      if (typeof routeCode === "string") await socket.leave(roomFor(routeCode));
    });
  });

  // Bridge: a service says "something changed" -> tell that route's room.
  bus.on("trip:changed", ({ routeCode, trip }) => {
    io.to(roomFor(routeCode)).emit("trip:updated", trip);
  });
  bus.on("waiting:changed", ({ routeCode, waiting }) => {
    io.to(roomFor(routeCode)).emit("waiting:updated", { routeCode, waiting });
  });

  return io;
}

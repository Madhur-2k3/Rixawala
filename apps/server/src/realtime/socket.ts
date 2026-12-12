// Real-time layer: pushes trip changes to browsers with Socket.IO.
//
// How it works:
// 1. A browser connects and says "route:join NDG-BLP".
// 2. We put that socket in a ROOM named "route:NDG-BLP" and send it a
//    snapshot of the trips on that route right now.
// 3. Whenever a trip on that route changes, we send "trip:updated" to
//    everyone in that room — and only them.
import type { Server as HttpServer } from "node:http";
import { Server } from "socket.io";
import { env } from "../config/env";
import { tripEvents } from "../events/tripEvents";
import { listTrips } from "../services/trip.service";

// Event names + payloads, so typos are caught by TypeScript.
// The browser has a matching copy in apps/web/src/lib/socket.ts.
interface ClientToServerEvents {
  "route:join": (routeCode: string) => void;
  "route:leave": (routeCode: string) => void;
}
interface ServerToClientEvents {
  "route:snapshot": (data: { routeCode: string; trips: unknown[] }) => void;
  "trip:updated": (trip: unknown) => void;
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
        const trips = await listTrips({ routeCode });
        socket.emit("route:snapshot", { routeCode: routeCode.trim().toUpperCase(), trips });
      } catch (err) {
        console.error("snapshot failed:", err);
      }
    });

    socket.on("route:leave", async (routeCode) => {
      if (typeof routeCode === "string") await socket.leave(roomFor(routeCode));
    });
  });

  // Bridge: service says "a trip changed" -> tell that route's room.
  tripEvents.on("trip:changed", ({ routeCode, trip }) => {
    io.to(roomFor(routeCode)).emit("trip:updated", trip);
  });

  return io;
}

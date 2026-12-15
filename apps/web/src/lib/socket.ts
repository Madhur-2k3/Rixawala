// One shared Socket.IO connection for the whole browser tab.
// Every component that needs live data uses getSocket(), so we never open
// two connections by accident.
import { io, type Socket } from "socket.io-client";
import { API_URL, type Trip, type WaitingEntry } from "./api";

// Must match the server's event names (apps/server/src/realtime/socket.ts).
interface ServerToClientEvents {
  "route:snapshot": (data: { routeCode: string; trips: Trip[]; waiting: WaitingEntry[] }) => void;
  "trip:updated": (trip: Trip) => void;
  "waiting:updated": (data: { routeCode: string; waiting: WaitingEntry[] }) => void;
}
interface ClientToServerEvents {
  "route:join": (routeCode: string) => void;
  "route:leave": (routeCode: string) => void;
}

export type LiveSocket = Socket<ServerToClientEvents, ClientToServerEvents>;

let socket: LiveSocket | null = null;

export function getSocket(): LiveSocket {
  if (!socket) {
    // Socket.IO connects to the same server/port as the REST API.
    // It reconnects automatically if the connection drops.
    socket = io(API_URL);
  }
  return socket;
}

"use client";
// Custom hook: "give me the live list of trips on this route".
// Components just call useRouteTrips("NDG-BLP") and re-render on every change.

import { useEffect, useState } from "react";
import type { Trip } from "@/lib/api";
import { getSocket } from "@/lib/socket";

export type ConnectionStatus = "connecting" | "live" | "offline";

const isActive = (t: Trip) => t.status === "LOADING" || t.status === "DEPARTED";

// Put an updated trip into the list: replace it if we have it, add it if new,
// remove it if it's finished.
function upsert(trips: Trip[], trip: Trip): Trip[] {
  const others = trips.filter((t) => t._id !== trip._id);
  if (!isActive(trip)) return others;
  return [...others, trip].sort((a, b) => a.createdAt.localeCompare(b.createdAt));
}

// Pass null to switch it off (e.g. the driver has no trip yet).
export function useRouteTrips(routeCode: string | null) {
  const [trips, setTrips] = useState<Trip[]>([]);
  const [status, setStatus] = useState<ConnectionStatus>("connecting");
  const [loaded, setLoaded] = useState(false); // got the first snapshot yet?

  useEffect(() => {
    // New route (or switched off): forget the previous route's data.
    setTrips([]);
    setLoaded(false);
    if (!routeCode) return;

    const code = routeCode.toUpperCase();
    const socket = getSocket();

    // (Re)join the route room every time we connect. After a network drop,
    // Socket.IO reconnects by itself, fires "connect" again, we re-join, and
    // the server sends a fresh snapshot — so we never show stale data.
    const handleConnect = () => {
      setStatus("live");
      socket.emit("route:join", code);
    };
    const handleDisconnect = () => setStatus("offline");
    const handleSnapshot = (data: { routeCode: string; trips: Trip[] }) => {
      if (data.routeCode !== code) return;
      setTrips(data.trips);
      setLoaded(true);
    };
    const handleUpdate = (trip: Trip) => {
      if (trip.route.code !== code) return;
      setTrips((current) => upsert(current, trip)); // functional update: always uses the latest list
    };

    socket.on("connect", handleConnect);
    socket.on("disconnect", handleDisconnect);
    socket.on("route:snapshot", handleSnapshot);
    socket.on("trip:updated", handleUpdate);
    if (socket.connected) handleConnect(); // already connected (e.g. navigated from another page)

    // Cleanup when the component unmounts or routeCode changes:
    // stop listening, or we'd get duplicate handlers and memory leaks.
    return () => {
      socket.emit("route:leave", code);
      socket.off("connect", handleConnect);
      socket.off("disconnect", handleDisconnect);
      socket.off("route:snapshot", handleSnapshot);
      socket.off("trip:updated", handleUpdate);
    };
  }, [routeCode]);

  return { trips, status, loaded };
}

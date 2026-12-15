"use client";
// Map of the route: stops, waiting passengers and autos.
//
// Leaflet draws the map; OpenStreetMap provides the map pictures ("tiles")
// for free. Leaflet uses `window` as soon as it's imported, so this file must
// never run on the server: LiveRoute loads it with next/dynamic + ssr: false.

import "leaflet/dist/leaflet.css";
import L, { type LatLngTuple } from "leaflet";
import { CircleMarker, MapContainer, Marker, Polyline, TileLayer, Tooltip } from "react-leaflet";
import type { Route, Stop, Trip } from "@/lib/api";

// MongoDB stores [longitude, latitude]; Leaflet wants [latitude, longitude].
// Mixing these up puts your stops in the ocean.
const toLatLng = (stop: Stop): LatLngTuple => [stop.location.coordinates[1], stop.location.coordinates[0]];

type Props = { route: Route; trips: Trip[]; waitingCounts: number[] };

export default function RouteMap({ route, trips, waitingCounts }: Props) {
  const points = route.stops.map(({ stop }) => toLatLng(stop));

  return (
    // `isolate` keeps Leaflet's high z-indexes from covering the rest of the page.
    <div className="isolate overflow-hidden rounded-2xl border border-gray-200">
      <MapContainer
        bounds={L.latLngBounds(points)} // zoom so every stop fits
        boundsOptions={{ padding: [30, 30] }}
        zoomSnap={0.25} // allow in-between zoom levels, so the route fills the box
        scrollWheelZoom={false} // don't hijack page scrolling on a laptop
        className="h-72 w-full"
      >
        <TileLayer
          url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
          // OpenStreetMap's tiles are free on the condition that we credit them.
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
        />

        {/* Straight lines between stops. Not the real road: we'd need a
            routing service for that. */}
        <Polyline positions={points} pathOptions={{ color: "#6b7280", weight: 3, dashArray: "6 6" }} />

        {route.stops.map(({ stop }, i) => {
          const waiting = waitingCounts[i] ?? 0;
          return (
            <CircleMarker
              key={stop._id}
              center={points[i]}
              radius={stop.isStand ? 9 : 7}
              pathOptions={{ color: "#111827", weight: 2, fillColor: waiting > 0 ? "#f97316" : "#ffffff", fillOpacity: 1 }}
            >
              <Tooltip>
                {stop.name}
                {waiting > 0 && ` · ${waiting} waiting`}
              </Tooltip>
            </CircleMarker>
          );
        })}

        {/* Orange "3 waiting" badge on the LEFT of each stop with people */}
        {route.stops.map(({ stop }, i) =>
          (waitingCounts[i] ?? 0) > 0 ? (
            <Marker
              key={`waiting-${stop._id}`}
              position={points[i]}
              icon={badgeIcon(`👤 ${waitingCounts[i]}`, "bg-orange-500 text-white", "left", 0)}
              interactive={false}
            />
          ) : null
        )}

        {/* Autos on the RIGHT of the stop they're at. We don't have GPS yet,
            so an auto sits at its current stop. Several autos at one stop
            stack downwards. */}
        {trips.map((trip) => {
          const position = points[trip.currentStopIndex];
          if (!position) return null;
          const sameStop = trips.filter((t) => t.currentStopIndex === trip.currentStopIndex);
          const row = sameStop.findIndex((t) => t._id === trip._id);
          const seatsLeft = trip.capacity - trip.seatsFilled;
          const look = trip.status === "LOADING" ? "bg-yellow-300 text-yellow-950" : "bg-green-600 text-white";
          return (
            <Marker key={trip._id} position={position} icon={badgeIcon(`🛺 ${seatsLeft}`, look, "right", row)}>
              <Tooltip>
                {trip.vehicleNumber} · {trip.status === "LOADING" ? "loading" : "on the way"} · {seatsLeft} seat
                {seatsLeft === 1 ? "" : "s"} left
              </Tooltip>
            </Marker>
          );
        })}
      </MapContainer>
    </div>
  );
}

// A small pill drawn with HTML instead of a picture.
// (Leaflet's default pin images break with bundlers like Next.js, and pills
// can show a number, so we don't use them.)
const BADGE_W = 46;
const BADGE_H = 22;
function badgeIcon(text: string, colors: string, side: "left" | "right", row: number) {
  return L.divIcon({
    // className "" removes Leaflet's default white square behind the icon.
    className: "",
    html: `<div class="flex items-center justify-center rounded-full text-xs font-bold shadow ${colors}" style="width:${BADGE_W}px;height:${BADGE_H}px">${text}</div>`,
    iconSize: [BADGE_W, BADGE_H],
    // iconAnchor = which pixel of the icon sits exactly on the stop.
    // Right side: the stop is 10px left of the icon. Left side: 10px right of it.
    // Each extra row moves the icon down by one badge height + 2px.
    iconAnchor: [side === "right" ? -10 : BADGE_W + 10, BADGE_H / 2 - row * (BADGE_H + 2)],
  });
}

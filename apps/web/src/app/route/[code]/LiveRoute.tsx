"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import type { Route, Trip } from "@/lib/api";
import { useLiveRoute, type ConnectionStatus } from "@/hooks/useLiveRoute";
import { useNow } from "@/hooks/useNow";
import { countWaiting } from "@/lib/waiting";
import WaitingCard from "./WaitingCard";

// Leaflet only works in the browser (it uses `window` as soon as it loads),
// so we skip it during server rendering and load it after the page appears.
const RouteMap = dynamic(() => import("./RouteMap"), {
  ssr: false,
  loading: () => <div className="h-72 animate-pulse rounded-2xl bg-gray-100" />,
});

export default function LiveRoute({ route }: { route: Route }) {
  const { trips, waiting, status, loaded } = useLiveRoute(route.code);
  // Re-render every 15s so "waiting 4 min" stays fresh and expired wait
  // requests drop out of the counts.
  const now = useNow(15_000);
  const waitingCounts = countWaiting(waiting, route.stops.length, now);

  const stopName = (i: number) => route.stops[i]?.stop.name ?? `Stop ${i + 1}`;
  const loading = trips.filter((t) => t.status === "LOADING"); // oldest first = leaves next
  const moving = trips.filter((t) => t.status === "DEPARTED");

  return (
    <main className="mx-auto min-h-screen max-w-md bg-white p-4 text-gray-900">
      <header className="mb-4">
        <div className="flex items-center justify-between">
          <Link href="/" className="text-sm text-gray-500">← Routes</Link>
          <LiveIndicator status={status} />
        </div>
        <h1 className="mt-2 text-2xl font-bold leading-tight">{route.name}</h1>
      </header>

      <div className="mb-6">
        <WaitingCard route={route} now={now} />
      </div>

      {!loaded ? (
        <p className="py-10 text-center text-gray-500">Connecting to live updates…</p>
      ) : (
        <div className="space-y-6">
          {/* Autos waiting at the stand */}
          <section>
            <h2 className="mb-2 text-sm font-semibold uppercase tracking-wide text-gray-500">
              Loading at {stopName(0)}
            </h2>
            {loading.length === 0 ? (
              <Empty>No autos at the stand right now.</Empty>
            ) : (
              <ul className="space-y-2">
                {loading.map((t, i) => (
                  <TripCard key={t._id} trip={t} highlight={i === 0}>
                    <p className="text-sm text-gray-600">
                      {i === 0 ? "Leaves next · " : ""}waiting {minutesSince(t.createdAt, now)}
                    </p>
                  </TripCard>
                ))}
              </ul>
            )}
          </section>

          {/* Autos on the road */}
          <section>
            <h2 className="mb-2 text-sm font-semibold uppercase tracking-wide text-gray-500">On the way</h2>
            {moving.length === 0 ? (
              <Empty>No autos on the road.</Empty>
            ) : (
              <ul className="space-y-2">
                {moving.map((t) => {
                  const atLast = t.currentStopIndex >= t.stopCount - 1;
                  return (
                    <TripCard key={t._id} trip={t}>
                      <p className="text-sm text-gray-600">
                        {atLast
                          ? `Reached ${stopName(t.currentStopIndex)}`
                          : `At ${stopName(t.currentStopIndex)} → next ${stopName(t.currentStopIndex + 1)}`}
                      </p>
                    </TripCard>
                  );
                })}
              </ul>
            )}
          </section>

          {/* Where every auto is on the route */}
          <section>
            <h2 className="mb-2 text-sm font-semibold uppercase tracking-wide text-gray-500">Route</h2>
            <div className="mb-4">
              <RouteMap route={route} trips={trips} waitingCounts={waitingCounts} />
            </div>
            <ol className="relative ml-2 border-l-2 border-gray-200">
              {route.stops.map(({ stop, fareFromStart }, i) => {
                const autosHere = trips.filter((t) => t.currentStopIndex === i);
                return (
                  <li key={stop._id} className="relative pb-4 pl-5 last:pb-0">
                    <span className="absolute -left-[7px] top-1.5 h-3 w-3 rounded-full border-2 border-white bg-gray-400" />
                    <div className="flex items-baseline justify-between gap-2">
                      <span className="font-medium">
                        {stop.name}
                        {waitingCounts[i] > 0 && (
                          <span className="ml-2 text-sm font-semibold text-orange-600">👤 {waitingCounts[i]} waiting</span>
                        )}
                      </span>
                      <span className="text-sm text-gray-500">₹{fareFromStart}</span>
                    </div>
                    {autosHere.length > 0 && (
                      <div className="mt-1 flex flex-wrap gap-1">
                        {autosHere.map((t) => (
                          <span
                            key={t._id}
                            className={`rounded-full px-2 py-0.5 text-xs font-semibold ${
                              t.status === "LOADING" ? "bg-yellow-200 text-yellow-900" : "bg-green-100 text-green-800"
                            }`}
                          >
                            🛺 {t.vehicleNumber.slice(-4)} · {t.capacity - t.seatsFilled} free
                          </span>
                        ))}
                      </div>
                    )}
                  </li>
                );
              })}
            </ol>
          </section>
        </div>
      )}
    </main>
  );
}

// ---------------------------------------------------------------------------

function TripCard({ trip, highlight = false, children }: { trip: Trip; highlight?: boolean; children: React.ReactNode }) {
  const seatsLeft = trip.capacity - trip.seatsFilled;
  return (
    <li className={`overflow-hidden rounded-2xl border ${highlight ? "border-yellow-400" : "border-gray-200"}`}>
      {/* Changing `key` remounts this div, which replays the flash animation
          every time this trip gets a live update. */}
      <div key={trip.updatedAt} className="flex items-center justify-between gap-3 p-3 animate-flash">
        <div className="min-w-0">
          <p className="font-semibold tracking-wide">{trip.vehicleNumber}</p>
          {children}
        </div>
        <div className="shrink-0 text-right">
          <p className={`text-2xl font-extrabold tabular-nums ${seatsLeft === 0 ? "text-red-600" : ""}`}>
            {seatsLeft}
          </p>
          <p className="text-xs text-gray-500">{seatsLeft === 1 ? "seat left" : "seats left"}</p>
        </div>
      </div>
      <div className="flex h-1.5">
        {Array.from({ length: trip.capacity }, (_, i) => (
          <span key={i} className={`flex-1 ${i < trip.seatsFilled ? "bg-green-500" : "bg-gray-100"}`} />
        ))}
      </div>
    </li>
  );
}

function LiveIndicator({ status }: { status: ConnectionStatus }) {
  const look = {
    live: { dot: "bg-green-500 animate-pulse", text: "Live" },
    connecting: { dot: "bg-yellow-400", text: "Connecting…" },
    offline: { dot: "bg-red-500", text: "Reconnecting…" },
  }[status];
  return (
    <span className="flex items-center gap-1.5 text-xs font-medium text-gray-600">
      <span className={`h-2 w-2 rounded-full ${look.dot}`} />
      {look.text}
    </span>
  );
}

function Empty({ children }: { children: React.ReactNode }) {
  return <p className="rounded-2xl bg-gray-50 p-4 text-center text-sm text-gray-500">{children}</p>;
}

function minutesSince(iso: string, now: number) {
  const mins = Math.max(0, Math.round((now - new Date(iso).getTime()) / 60_000));
  return mins < 1 ? "just now" : `${mins} min`;
}

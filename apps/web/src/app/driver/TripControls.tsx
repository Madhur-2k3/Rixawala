"use client";

import { useState } from "react";
import { api, ApiError, type Route, type Trip } from "@/lib/api";

type Props = {
  trip: Trip;
  route?: Route; // full route with stop names (may be missing if it was added after page load)
  updateTrip: (fn: (t: Trip) => Trip) => void;
  onFinished: (trip: Trip) => void;
  onGone: () => void; // the trip was deleted on the server (404)
  // How many seat requests are still waiting for the server. Owned by
  // DriverApp, because its live-update listener needs to see it too.
  pendingSeatRequests: { current: number };
  // How many passengers wait at each stop (index = stop), from live updates.
  waitingCounts: number[];
};

type Action = "depart" | "advance" | "complete" | "cancel";

export default function TripControls({ trip, route, updateTrip, onFinished, onGone, pendingSeatRequests, waitingCounts }: Props) {
  const [busy, setBusy] = useState<Action | null>(null);
  const [error, setError] = useState<string | null>(null);

  const stopNames = route?.stops.map((s) => s.stop.name) ?? [];
  const stopName = (i: number) => stopNames[i] ?? `Stop ${i + 1}`;
  const isLastStop = trip.currentStopIndex >= trip.stopCount - 1;
  const seatsLeft = trip.capacity - trip.seatsFilled;
  // A stop is behind the auto once it has departed and driven past it.
  const isPassed = (i: number) => trip.status === "DEPARTED" && i < trip.currentStopIndex;
  const waitingAhead = waitingCounts.reduce((sum, n, i) => (isPassed(i) ? sum : sum + n), 0);

  // ---- Seats: OPTIMISTIC update ------------------------------------------
  // 1. Change the number on screen immediately (feels instant to the driver).
  // 2. Tell the server.
  // 3. If the server says no, undo the change and show why.
  async function changeSeats(delta: number) {
    setError(null);
    updateTrip((t) => ({ ...t, seatsFilled: t.seatsFilled + delta })); // step 1
    pendingSeatRequests.current += 1;
    try {
      const saved = await api.changeSeats(trip._id, delta); // step 2
      pendingSeatRequests.current -= 1;
      // Only take the server's copy once ALL quick taps are answered;
      // otherwise an early answer (seats=1) would overwrite a later tap (seats=2).
      if (pendingSeatRequests.current === 0) updateTrip(() => saved);
    } catch (err) {
      pendingSeatRequests.current -= 1;
      if (err instanceof ApiError && err.status === 404) return onGone();
      updateTrip((t) => ({ ...t, seatsFilled: t.seatsFilled - delta })); // step 3: undo
      setError(err instanceof Error ? err.message : "Couldn't update seats");
    }
  }

  // ---- Status actions: wait for the server (not optimistic) ---------------
  // Departing or completing is important, so we show "…" until it's confirmed.
  async function run(action: Action) {
    if (action === "cancel" && !window.confirm("Cancel this trip?")) return;
    setBusy(action);
    setError(null);
    try {
      const updated = await api[action](trip._id);
      if (updated.status === "COMPLETED" || updated.status === "CANCELLED") onFinished(updated);
      else updateTrip(() => updated);
    } catch (err) {
      if (err instanceof ApiError && err.status === 404) return onGone();
      setError(err instanceof Error ? err.message : "Something went wrong");
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="space-y-5">
      {/* Route + status */}
      <section className="rounded-2xl bg-gray-900 p-4 text-white">
        <div className="flex items-start justify-between gap-2">
          <div>
            <p className="text-sm text-gray-400">{trip.route.code} · {trip.vehicleNumber}</p>
            <h2 className="text-lg font-semibold leading-tight">{trip.route.name}</h2>
          </div>
          <StatusBadge status={trip.status} />
        </div>
        <p className="mt-3 text-sm text-gray-300">
          {trip.status === "LOADING"
            ? `Waiting at ${stopName(0)}`
            : isLastStop
              ? `Reached ${stopName(trip.currentStopIndex)}`
              : `At ${stopName(trip.currentStopIndex)} → next: ${stopName(trip.currentStopIndex + 1)}`}
        </p>
      </section>

      {/* Seats */}
      <section className="rounded-2xl border border-gray-200 p-4 text-center">
        <p className="text-sm font-medium text-gray-500">Passengers</p>
        <p className="my-1 text-6xl font-extrabold tabular-nums">
          {trip.seatsFilled}
          <span className="text-3xl text-gray-400"> / {trip.capacity}</span>
        </p>
        <SeatDots filled={trip.seatsFilled} capacity={trip.capacity} />
        <p className={`mt-2 text-sm font-medium ${seatsLeft === 0 ? "text-red-600" : "text-gray-500"}`}>
          {seatsLeft === 0 ? "Auto is full" : `${seatsLeft} seat${seatsLeft === 1 ? "" : "s"} left`}
        </p>

        <div className="mt-4 grid grid-cols-3 gap-3">
          <button
            onClick={() => changeSeats(-1)}
            disabled={trip.seatsFilled <= 0}
            className="rounded-2xl bg-gray-100 py-6 text-3xl font-bold active:scale-95 disabled:opacity-30"
            aria-label="Passenger got out"
          >
            −1
          </button>
          <button
            onClick={() => changeSeats(1)}
            disabled={seatsLeft <= 0}
            className="col-span-2 rounded-2xl bg-green-500 py-6 text-3xl font-bold text-white active:scale-95 disabled:opacity-30"
            aria-label="Passenger got in"
          >
            +1
          </button>
        </div>
      </section>

      {error && <p className="rounded-xl bg-red-50 p-3 text-center text-red-700">{error}</p>}

      {/* Main action — changes with the trip status */}
      {trip.status === "LOADING" && (
        <BigButton onClick={() => run("depart")} busy={busy === "depart"} className="bg-yellow-400">
          Depart now
        </BigButton>
      )}
      {trip.status === "DEPARTED" && !isLastStop && (
        <BigButton onClick={() => run("advance")} busy={busy === "advance"} className="bg-yellow-400">
          Reached {stopName(trip.currentStopIndex + 1)}
        </BigButton>
      )}
      {trip.status === "DEPARTED" && (
        <BigButton
          onClick={() => run("complete")}
          busy={busy === "complete"}
          className={isLastStop ? "bg-yellow-400" : "bg-gray-100 !py-3 !text-base"}
        >
          {isLastStop ? "Complete trip" : "End trip here"}
        </BigButton>
      )}

      {/* Stop list */}
      <section>
        <h3 className="mb-2 flex justify-between text-sm font-medium text-gray-500">
          <span>Route</span>
          {waitingAhead > 0 && (
            <span className="font-semibold text-orange-600">{waitingAhead} waiting ahead</span>
          )}
        </h3>
        <ol className="space-y-1">
          {Array.from({ length: trip.stopCount }, (_, i) => {
            const passed = isPassed(i);
            const waiting = waitingCounts[i] ?? 0;
            const current = i === trip.currentStopIndex;
            return (
              <li
                key={i}
                className={`flex items-center gap-3 rounded-xl px-3 py-2 ${
                  current ? "bg-yellow-100 font-semibold" : passed ? "text-gray-400 line-through" : ""
                }`}
              >
                <span
                  className={`h-3 w-3 shrink-0 rounded-full ${
                    current ? "bg-yellow-500" : passed ? "bg-gray-300" : "border-2 border-gray-300"
                  }`}
                />
                <span className="flex-1">{stopName(i)}</span>
                {waiting > 0 && !passed && (
                  <span className="rounded-full bg-orange-500 px-2 py-0.5 text-xs font-bold text-white">
                    👤 {waiting} waiting
                  </span>
                )}
              </li>
            );
          })}
        </ol>
      </section>

      <button
        onClick={() => run("cancel")}
        disabled={busy !== null}
        className="w-full py-3 text-sm font-medium text-red-600 underline disabled:opacity-50"
      >
        {busy === "cancel" ? "Cancelling…" : "Cancel trip"}
      </button>
    </div>
  );
}

function StatusBadge({ status }: { status: Trip["status"] }) {
  const styles: Record<Trip["status"], string> = {
    LOADING: "bg-yellow-400 text-gray-900",
    DEPARTED: "bg-green-500 text-white",
    COMPLETED: "bg-gray-500 text-white",
    CANCELLED: "bg-red-500 text-white",
  };
  return <span className={`rounded-full px-3 py-1 text-xs font-bold ${styles[status]}`}>{status}</span>;
}

function SeatDots({ filled, capacity }: { filled: number; capacity: number }) {
  return (
    <div className="flex justify-center gap-2" aria-hidden>
      {Array.from({ length: capacity }, (_, i) => (
        <span key={i} className={`h-4 w-4 rounded-full ${i < filled ? "bg-green-500" : "bg-gray-200"}`} />
      ))}
    </div>
  );
}

function BigButton({
  children,
  onClick,
  busy,
  className = "",
}: {
  children: React.ReactNode;
  onClick: () => void;
  busy: boolean;
  className?: string;
}) {
  return (
    <button
      onClick={onClick}
      disabled={busy}
      className={`w-full rounded-2xl py-5 text-xl font-bold text-gray-900 active:scale-[0.98] disabled:opacity-50 ${className}`}
    >
      {busy ? "…" : children}
    </button>
  );
}

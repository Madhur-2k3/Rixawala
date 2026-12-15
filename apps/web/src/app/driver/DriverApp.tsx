"use client";
// CLIENT Component: runs in the browser, so it can use state, effects,
// button clicks and localStorage.

import { useCallback, useEffect, useRef, useState } from "react";
import { api, ApiError, type Route, type Trip } from "@/lib/api";
import { readStorage, writeStorage, STORAGE_KEYS } from "@/lib/storage";
import { useLiveRoute, type ConnectionStatus } from "@/hooks/useLiveRoute";
import { useNow } from "@/hooks/useNow";
import { countWaiting } from "@/lib/waiting";
import StartTripForm from "./StartTripForm";
import TripControls from "./TripControls";

const isActive = (t: Trip) => t.status === "LOADING" || t.status === "DEPARTED";

export default function DriverApp({ routes }: { routes: Route[] }) {
  const [trip, setTrip] = useState<Trip | null>(null);
  const [booting, setBooting] = useState(true); // checking for a saved trip
  const [notice, setNotice] = useState<string | null>(null);
  // How many "+1/-1" requests from THIS screen are still waiting for the server.
  // useRef = a value that survives re-renders but doesn't cause one.
  const pendingSeatRequests = useRef(0);

  // Live updates for the route this driver is on (switched off when no trip).
  const { trips: liveTrips, waiting, loaded, status } = useLiveRoute(trip?.route.code ?? null);
  const now = useNow(15_000); // so expired wait requests drop out of the counts

  // On first load: if this phone already started a trip, resume it.
  // (A driver might close the browser or the phone might restart.)
  useEffect(() => {
    const savedId = readStorage(STORAGE_KEYS.tripId);
    if (!savedId) {
      setBooting(false);
      return;
    }
    api
      .getTrip(savedId)
      .then((t) => {
        if (isActive(t)) setTrip(t);
        else writeStorage(STORAGE_KEYS.tripId, null); // finished trip: forget it
      })
      .catch(() => writeStorage(STORAGE_KEYS.tripId, null))
      .finally(() => setBooting(false));
  }, []);

  const handleStarted = useCallback((t: Trip) => {
    writeStorage(STORAGE_KEYS.tripId, t._id);
    writeStorage(STORAGE_KEYS.driverName, t.driverName);
    writeStorage(STORAGE_KEYS.vehicleNumber, t.vehicleNumber);
    setNotice(null);
    setTrip(t);
  }, []);

  const handleFinished = useCallback((t: Trip) => {
    writeStorage(STORAGE_KEYS.tripId, null);
    setNotice(t.status === "COMPLETED" ? "Trip completed. Ready for the next one!" : "Trip cancelled.");
    setTrip(null);
  }, []);

  // The server says this trip doesn't exist any more (404), e.g. after
  // `npm run seed` wiped the database. Nothing to cancel: just start over.
  const handleGone = useCallback(() => {
    writeStorage(STORAGE_KEYS.tripId, null);
    setNotice("That trip no longer exists on the server. Start a new one.");
    setTrip(null);
  }, []);

  // Keep our trip in sync with changes made ELSEWHERE (another phone,
  // requests.http, the simulator later...).
  useEffect(() => {
    if (!trip || !loaded) return;

    // Rule 1: our own taps are still in flight. Their answers will bring the
    // true count, and the echoes arriving now would make the number jump back.
    if (pendingSeatRequests.current > 0) return;

    const live = liveTrips.find((t) => t._id === trip._id);
    if (live) {
      // Rule 2: only accept NEWER data. updatedAt is an ISO date string, and
      // ISO strings sort in time order, so ">" compares them correctly.
      if (live.updatedAt > trip.updatedAt) setTrip(live);
      return;
    }

    // Our trip isn't in the route's ACTIVE list any more. It may have been
    // completed or cancelled on another device (or while we were offline).
    // Ask the server to be sure before leaving the screen.
    let ignore = false;
    api
      .getTrip(trip._id)
      .then((t) => {
        if (!ignore && !isActive(t)) handleFinished(t);
      })
      .catch((err) => {
        // 404 = deleted. Other errors (server down...) = keep the trip and
        // check again on the next update.
        if (!ignore && err instanceof ApiError && err.status === 404) handleGone();
      });
    return () => {
      ignore = true; // the effect re-ran or unmounted: drop this old answer
    };
  }, [liveTrips, loaded, trip, handleFinished, handleGone]);

  // Lets child components change the trip based on its CURRENT value,
  // which matters when several taps happen quickly (see TripControls).
  const updateTrip = useCallback((fn: (t: Trip) => Trip) => {
    setTrip((current) => (current ? fn(current) : current));
  }, []);

  if (booting) {
    return <Shell><p className="text-center text-gray-500">Loading…</p></Shell>;
  }

  return (
    <Shell liveStatus={trip ? status : undefined}>
      {notice && !trip && (
        <p className="mb-4 rounded-xl bg-green-50 p-3 text-center font-medium text-green-800">{notice}</p>
      )}
      {trip ? (
        <TripControls
          trip={trip}
          route={routes.find((r) => r.code === trip.route.code)}
          updateTrip={updateTrip}
          onFinished={handleFinished}
          onGone={handleGone}
          pendingSeatRequests={pendingSeatRequests}
          waitingCounts={countWaiting(waiting, trip.stopCount, now)}
        />
      ) : (
        <StartTripForm routes={routes} onStarted={handleStarted} />
      )}
    </Shell>
  );
}

function Shell({ children, liveStatus }: { children: React.ReactNode; liveStatus?: ConnectionStatus }) {
  return (
    <main className="mx-auto min-h-screen max-w-md bg-white p-4 text-gray-900">
      <header className="mb-4 flex items-center justify-between">
        <h1 className="text-xl font-bold">Rixawala</h1>
        <div className="flex items-center gap-3">
          {liveStatus && (
            <span className="flex items-center gap-1.5 text-xs text-gray-500">
              <span
                className={`h-2 w-2 rounded-full ${
                  liveStatus === "live" ? "bg-green-500" : liveStatus === "offline" ? "bg-red-500" : "bg-yellow-400"
                }`}
              />
              {liveStatus === "live" ? "Live" : liveStatus === "offline" ? "Offline" : "…"}
            </span>
          )}
          <span className="rounded-full bg-yellow-300 px-3 py-1 text-xs font-semibold">DRIVER</span>
        </div>
      </header>
      {children}
    </main>
  );
}

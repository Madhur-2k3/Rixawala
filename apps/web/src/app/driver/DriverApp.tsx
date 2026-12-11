"use client";
// CLIENT Component: runs in the browser, so it can use state, effects,
// button clicks and localStorage.

import { useCallback, useEffect, useState } from "react";
import { api, type Route, type Trip } from "@/lib/api";
import { readStorage, writeStorage, STORAGE_KEYS } from "@/lib/storage";
import StartTripForm from "./StartTripForm";
import TripControls from "./TripControls";

export default function DriverApp({ routes }: { routes: Route[] }) {
  const [trip, setTrip] = useState<Trip | null>(null);
  const [booting, setBooting] = useState(true); // checking for a saved trip
  const [notice, setNotice] = useState<string | null>(null);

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
        if (t.status === "LOADING" || t.status === "DEPARTED") setTrip(t);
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

  // Lets child components change the trip based on its CURRENT value,
  // which matters when several taps happen quickly (see TripControls).
  const updateTrip = useCallback((fn: (t: Trip) => Trip) => {
    setTrip((current) => (current ? fn(current) : current));
  }, []);

  if (booting) {
    return <Shell><p className="text-center text-gray-500">Loading…</p></Shell>;
  }

  return (
    <Shell>
      {notice && !trip && (
        <p className="mb-4 rounded-xl bg-green-50 p-3 text-center font-medium text-green-800">{notice}</p>
      )}
      {trip ? (
        <TripControls
          trip={trip}
          route={routes.find((r) => r.code === trip.route.code)}
          updateTrip={updateTrip}
          onFinished={handleFinished}
        />
      ) : (
        <StartTripForm routes={routes} onStarted={handleStarted} />
      )}
    </Shell>
  );
}

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <main className="mx-auto min-h-screen max-w-md bg-white p-4 text-gray-900">
      <header className="mb-4 flex items-center justify-between">
        <h1 className="text-xl font-bold">Rixawala</h1>
        <span className="rounded-full bg-yellow-300 px-3 py-1 text-xs font-semibold">DRIVER</span>
      </header>
      {children}
    </main>
  );
}

"use client";

import { useEffect, useState } from "react";
import { api, ApiError, type Route, type Trip } from "@/lib/api";
import { readStorage, STORAGE_KEYS } from "@/lib/storage";

type Props = {
  routes: Route[];
  onStarted: (trip: Trip) => void;
};

export default function StartTripForm({ routes, onStarted }: Props) {
  const [routeCode, setRouteCode] = useState(routes[0]?.code ?? "");
  const [driverName, setDriverName] = useState("");
  const [vehicleNumber, setVehicleNumber] = useState("");
  const [capacity, setCapacity] = useState(6);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Set when the server says "this auto already has an active trip".
  const [canResume, setCanResume] = useState(false);

  // Pre-fill the name and vehicle the driver used last time.
  useEffect(() => {
    setDriverName(readStorage(STORAGE_KEYS.driverName) ?? "");
    setVehicleNumber(readStorage(STORAGE_KEYS.vehicleNumber) ?? "");
  }, []);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault(); // stop the browser from reloading the page
    setSubmitting(true);
    setError(null);
    setCanResume(false);
    try {
      const trip = await api.startTrip({ routeCode, driverName, vehicleNumber, capacity });
      onStarted(trip);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong");
      if (err instanceof ApiError && err.status === 409) setCanResume(true);
    } finally {
      setSubmitting(false);
    }
  }

  async function handleResume() {
    setSubmitting(true);
    try {
      const trip = await api.findActiveTrip(vehicleNumber);
      if (trip) onStarted(trip);
      else setError("No active trip found for this auto");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong");
    } finally {
      setSubmitting(false);
    }
  }

  if (routes.length === 0) {
    return <p className="text-gray-500">No routes yet. Run npm run seed.</p>;
  }

  const inputClass =
    "w-full rounded-xl border border-gray-300 bg-white px-4 py-3 text-lg focus:border-yellow-500 focus:outline-none";

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <h2 className="text-2xl font-bold">Start a trip</h2>

      <label className="block">
        <span className="mb-1 block text-sm font-medium text-gray-600">Route</span>
        <select value={routeCode} onChange={(e) => setRouteCode(e.target.value)} className={inputClass}>
          {routes.map((r) => (
            <option key={r.code} value={r.code}>
              {r.name}
            </option>
          ))}
        </select>
      </label>

      <label className="block">
        <span className="mb-1 block text-sm font-medium text-gray-600">Your name</span>
        <input
          value={driverName}
          onChange={(e) => setDriverName(e.target.value)}
          placeholder="e.g. Ravi"
          required
          minLength={2}
          className={inputClass}
        />
      </label>

      <label className="block">
        <span className="mb-1 block text-sm font-medium text-gray-600">Auto number</span>
        <input
          value={vehicleNumber}
          onChange={(e) => setVehicleNumber(e.target.value.toUpperCase())}
          placeholder="e.g. TS09AB1234"
          required
          className={`${inputClass} uppercase tracking-wider`}
        />
      </label>

      <div>
        <span className="mb-1 block text-sm font-medium text-gray-600">Seats in your auto</span>
        <div className="grid grid-cols-5 gap-2">
          {[3, 4, 5, 6, 7].map((n) => (
            <button
              key={n}
              type="button"
              onClick={() => setCapacity(n)}
              className={`rounded-xl py-3 text-lg font-semibold ${
                capacity === n ? "bg-gray-900 text-white" : "bg-gray-100 text-gray-800"
              }`}
            >
              {n}
            </button>
          ))}
        </div>
      </div>

      {error && (
        <div className="rounded-xl bg-red-50 p-3 text-red-700">
          <p>{error}</p>
          {canResume && (
            <button type="button" onClick={handleResume} className="mt-2 font-semibold underline">
              Continue that trip instead
            </button>
          )}
        </div>
      )}

      <button
        type="submit"
        disabled={submitting}
        className="w-full rounded-2xl bg-yellow-400 py-5 text-xl font-bold text-gray-900 active:scale-[0.98] disabled:opacity-50"
      >
        {submitting ? "Starting…" : "I'm at the stand — start loading"}
      </button>
    </form>
  );
}

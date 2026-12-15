"use client";
// "I'm waiting here": tells drivers someone is waiting at a stop.
// The server forgets the request after 15 minutes unless "Still waiting" is tapped.

import { useEffect, useState } from "react";
import { api, type Route } from "@/lib/api";
import { getDeviceId, readStorage, writeStorage, STORAGE_KEYS } from "@/lib/storage";
import { canUseLocation, distanceInMetres, formatDistance, getCurrentPosition } from "@/lib/location";

// What this phone remembers about its own request, so a page refresh
// still shows "You're waiting at ...".
type MyWait = { routeCode: string; stopIndex: number; expiresAt: string };

function loadMyWait(routeCode: string): MyWait | null {
  try {
    const saved = JSON.parse(readStorage(STORAGE_KEYS.myWait) ?? "null") as MyWait | null;
    return saved?.routeCode === routeCode ? saved : null;
  } catch {
    return null; // broken JSON: act as if nothing was saved
  }
}

export default function WaitingCard({ route, now }: { route: Route; now: number }) {
  const [myWait, setMyWait] = useState<MyWait | null>(null);
  const [stopIndex, setStopIndex] = useState(0);
  const [editing, setEditing] = useState(false); // choosing another stop
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // "Nearest stop" button. Its own busy flag, so "I'm waiting here" doesn't show "…".
  const [locating, setLocating] = useState(false);
  const [canLocate, setCanLocate] = useState(false);
  // "📍 Nearest: ISB Road · about 1.5 km away", shown after the button finds a stop.
  const [suggestion, setSuggestion] = useState<string | null>(null);

  // localStorage only exists in the browser, so read it after the first render.
  useEffect(() => {
    const saved = loadMyWait(route.code);
    setMyWait(saved);
    if (saved) setStopIndex(saved.stopIndex);
  }, [route.code]);

  // Also browser-only. Checking during render would differ between the server
  // (no navigator) and the browser, and React would warn about a mismatch.
  useEffect(() => setCanLocate(canUseLocation()), []);

  // Expired requests count as "not waiting" (the server dropped them too).
  const active = myWait !== null && new Date(myWait.expiresAt).getTime() > now;
  // Round (not ceil): `now` can be a few seconds old, so a fresh request
  // would otherwise say "16 min".
  const minutesLeft = active ? Math.max(1, Math.round((new Date(myWait.expiresAt).getTime() - now) / 60_000)) : 0;
  // Autos don't pick up at the last stop, so it isn't offered.
  const pickupStops = route.stops.slice(0, -1);

  function remember(wait: MyWait | null) {
    setMyWait(wait);
    writeStorage(STORAGE_KEYS.myWait, wait ? JSON.stringify(wait) : null);
  }

  async function wait(at: number) {
    setBusy(true);
    setError(null);
    try {
      const saved = await api.startWaiting({ routeCode: route.code, stopIndex: at, deviceId: getDeviceId() });
      remember(saved);
      setEditing(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't save that");
    } finally {
      setBusy(false);
    }
  }

  // Pick the closest stop in the dropdown. It does NOT start waiting:
  // the passenger checks the choice and taps "I'm waiting here".
  async function selectNearestStop() {
    setLocating(true);
    setError(null);
    setSuggestion(null);
    try {
      const here = await getCurrentPosition();
      const { lat, lng } = here;
      const nearby = await api.nearbyStops(lat, lng); // closest first

      // The API returns Stop documents (with _id), but the dropdown needs a
      // position in THIS route. The closest stop may also be the last stop
      // (no pickups there) or, later, a stop on another route, so take the
      // first one that's a pickup stop here.
      const index = nearby
        .map((s) => pickupStops.findIndex(({ stop }) => stop._id === s._id))
        .find((i) => i !== -1);

      if (index !== undefined) {
        setStopIndex(index);
        const { stop } = pickupStops[index];
        const [stopLng, stopLat] = stop.location.coordinates; // [lng, lat]!
        const away = distanceInMetres(here, { lat: stopLat, lng: stopLng });
        setSuggestion(`📍 Nearest: ${stop.name} · about ${formatDistance(away)} away`);
      } else {
        // Nothing to pick. Say why if the passenger stands at the last stop.
        const lastStop = route.stops[route.stops.length - 1].stop;
        setError(
          nearby.some((s) => s._id === lastStop._id)
            ? `Autos on this route end at ${lastStop.name}, so they don't pick up there`
            : "No stop on this route near you"
        );
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't find your location");
    } finally {
      setLocating(false);
    }
  }

  async function stop() {
    setBusy(true);
    setError(null);
    try {
      await api.stopWaiting(route.code, getDeviceId());
      remember(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't cancel");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="rounded-2xl border-2 border-orange-300 bg-orange-50 p-4">
      {active && !editing ? (
        <>
          <p className="text-sm text-orange-900">You&apos;re waiting at</p>
          <p className="text-xl font-bold">{route.stops[myWait.stopIndex]?.stop.name}</p>
          <p className="mt-1 text-sm text-orange-900">
            Drivers can see you · disappears in {minutesLeft} min{" "}
            <button onClick={() => setEditing(true)} className="underline">change stop</button>
          </p>
          <div className="mt-3 grid grid-cols-2 gap-2">
            <button
              onClick={() => wait(myWait.stopIndex)}
              disabled={busy}
              className="rounded-xl bg-white py-3 font-semibold text-orange-900 active:scale-95 disabled:opacity-50"
            >
              Still waiting
            </button>
            <button
              onClick={stop}
              disabled={busy}
              className="rounded-xl bg-green-600 py-3 font-semibold text-white active:scale-95 disabled:opacity-50"
            >
              Got an auto
            </button>
          </div>
        </>
      ) : (
        <>
          <label htmlFor="wait-stop" className="text-sm font-medium text-orange-900">
            Waiting for an auto? Let drivers know.
          </label>
          <div className="mt-2 flex gap-2">
            <select
              id="wait-stop"
              value={stopIndex}
              onChange={(e) => {
                setStopIndex(Number(e.target.value));
                setSuggestion(null); // they picked by hand: the suggestion no longer matches
              }}
              className="min-w-0 flex-1 rounded-xl border border-orange-200 bg-white px-3 py-3"
            >
              {pickupStops.map(({ stop }, i) => (
                <option key={stop._id} value={i}>{stop.name}</option>
              ))}
            </select>
            <button
              onClick={() => wait(stopIndex)}
              disabled={busy}
              className="shrink-0 rounded-xl bg-orange-500 px-4 py-3 font-bold text-white active:scale-95 disabled:opacity-50"
            >
              {busy ? "…" : "I'm waiting here"}
            </button>
          </div>
          {suggestion && <p className="mt-2 text-sm font-semibold text-orange-900">{suggestion}</p>}
          {canLocate && (
            <button
              onClick={selectNearestStop}
              disabled={locating}
              className="mt-2 mr-4 text-sm font-medium text-orange-900 underline disabled:no-underline disabled:opacity-60"
            >
              {locating ? "Finding you…" : "📍 Pick my nearest stop"}
            </button>
          )}
          {editing && (
            <button onClick={() => setEditing(false)} className="mt-2 text-sm text-orange-900 underline">
              Keep my current stop
            </button>
          )}
        </>
      )}
      {error && <p className="mt-2 text-sm text-red-700">{error}</p>}
    </section>
  );
}

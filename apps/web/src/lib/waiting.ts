import type { WaitingEntry } from "./api";

// How many people wait at each stop: counts[i] = people at route.stops[i].
//
// We skip requests whose time is up. MongoDB deletes them by itself (TTL),
// but up to a minute late and without telling anyone, so the server can't
// push "someone stopped waiting". The screen checks the time instead.
// (If the phone's clock is wrong, this can be off by that much; good enough.)
export function countWaiting(waiting: WaitingEntry[], stopCount: number, now: number): number[] {
  const counts = Array<number>(stopCount).fill(0);
  for (const w of waiting) {
    if (w.stopIndex < stopCount && new Date(w.expiresAt).getTime() > now) counts[w.stopIndex] += 1;
  }
  return counts;
}

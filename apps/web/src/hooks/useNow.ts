"use client";
import { useEffect, useState } from "react";

// The current time, refreshed every `intervalMs`. Use it instead of calling
// Date.now() while rendering, so the screen updates on its own (e.g. "waiting
// 4 min", or a wait request that just expired) and render stays pure.
export function useNow(intervalMs: number) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), intervalMs);
    return () => clearInterval(id);
  }, [intervalMs]);
  return now;
}

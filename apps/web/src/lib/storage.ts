// Small wrappers around localStorage.
// localStorage can throw (private mode, blocked storage) and doesn't exist
// on the server, so every access is guarded.

export function readStorage(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

export function writeStorage(key: string, value: string | null): void {
  try {
    if (value === null) window.localStorage.removeItem(key);
    else window.localStorage.setItem(key, value);
  } catch {
    // ignore — the app still works, it just won't remember
  }
}

export const STORAGE_KEYS = {
  tripId: "rixawala.driver.tripId",
  driverName: "rixawala.driver.name",
  vehicleNumber: "rixawala.driver.vehicle",
} as const;

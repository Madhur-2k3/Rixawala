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
  deviceId: "rixawala.deviceId",
  myWait: "rixawala.passenger.wait",
} as const;

// A random id for this browser, made once and then remembered.
// Until login (Weekend 7) it's how the server tells phones apart, so a
// passenger can only have one "I'm waiting" per route.
export function getDeviceId(): string {
  let id = readStorage(STORAGE_KEYS.deviceId);
  if (!id) {
    id = makeRandomId();
    writeStorage(STORAGE_KEYS.deviceId, id);
  }
  return id;
}

function makeRandomId(): string {
  // crypto.randomUUID() only exists on https:// and http://localhost. On your
  // phone (http://192.168.x.x) it's missing, so fall back to Math.random,
  // which is fine for an id that isn't a secret.
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return Array.from({ length: 4 }, () => Math.random().toString(36).slice(2, 10).padEnd(8, "0")).join("-");
}

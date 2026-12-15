// Where is this phone? A promise wrapper around the browser's geolocation API.
//
// navigator.geolocation.getCurrentPosition() uses CALLBACKS (one for success,
// one for failure). Wrapping it in a Promise lets us `await` it like fetch().

// Geolocation only works on https:// or http://localhost ("secure context").
// On your phone via http://192.168.x.x it always fails, so we hide the button.
export function canUseLocation(): boolean {
  return typeof window !== "undefined" && window.isSecureContext && "geolocation" in navigator;
}

export function getCurrentPosition(): Promise<{ lat: number; lng: number }> {
  return new Promise((resolve, reject) => {
    navigator.geolocation.getCurrentPosition(
      (pos) => resolve({ lat: pos.coords.latitude, lng: pos.coords.longitude }),
      (err) => reject(new Error(locationErrorMessage(err))),
      {
        timeout: 10_000, // give up after 10s instead of spinning forever
        maximumAge: 60_000, // a position from the last minute is good enough
      }
    );
  });
}

// Turn the browser's error codes into words a passenger understands.
function locationErrorMessage(err: GeolocationPositionError): string {
  switch (err.code) {
    case err.PERMISSION_DENIED:
      return "Allow location access to find your stop";
    case err.TIMEOUT:
      return "Finding your location took too long. Try again";
    default:
      return "Couldn't find your location";
  }
}

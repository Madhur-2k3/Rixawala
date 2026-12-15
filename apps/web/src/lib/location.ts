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

// Straight-line distance in metres between two points ("haversine" formula:
// the Earth is a ball, so we can't use plain Pythagoras over long distances).
// The real walk is longer, because roads aren't straight.
export function distanceInMetres(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  const R = 6_371_000; // Earth's radius in metres
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

// 350 -> "350 m", 1480 -> "1.5 km"
export function formatDistance(metres: number): string {
  return metres < 1000 ? `${Math.round(metres / 10) * 10} m` : `${(metres / 1000).toFixed(1)} km`;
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

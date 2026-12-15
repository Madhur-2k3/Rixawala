// Seeds the routes below into the database.
// Run with: npm run seed  (from the repo root)
//
// WARNING: this DELETES all stops, routes, trips and wait requests first, then reloads them.
//
// Coordinates come from OpenStreetMap (Nominatim) unless marked CHECK.
// Fares are PLACEHOLDERS — replace them with the real per-seat fares.
//
// To add a route: add an entry to `routes`. A stop used by several routes
// must have exactly the same name in each; it's created once and shared
// (that's why Stop has its own collection).
import { connectDB, disconnectDB } from "../db/connect";
import { Stop } from "../models/Stop";
import { Route } from "../models/Route";
import { Trip } from "../models/Trip";
import { WaitRequest } from "../models/WaitRequest";

type SeedStop = { name: string; isStand: boolean; lat: number; lng: number; fare: number };
type SeedRoute = { code: string; name: string; stops: SeedStop[] }; // stops in route order

// `fare` = per-seat fare (INR) from the first stop.
const routes: SeedRoute[] = [
  {
    code: "NDG-BLP",
    name: "Nadergul → Balapur X Road (via MVSR, Badangpet)",
    stops: [
      { name: "Nadergul Stand", isStand: true, lat: 17.2746364, lng: 78.5399456, fare: 0 },
      { name: "MVSR Engineering College", isStand: false, lat: 17.2814455, lng: 78.5396206, fare: 10 },
      { name: "Gandhi Nagar", isStand: false, lat: 17.2904136, lng: 78.5301459, fare: 15 },
      // CHECK: OpenStreetMap has no single "Badangpet" point; this is a spot on
      // Badangpet Road (Shiva Sai Nagar). Move it to where the auto actually stops.
      { name: "Badangpet", isStand: false, lat: 17.3020944, lng: 78.5261354, fare: 15 },
      // CHECK: OpenStreetMap's "Lenin Nagar" point sits north of Badangpet Road;
      // the auto stop may be at a different spot.
      { name: "Lenin Nagar", isStand: false, lat: 17.3178569, lng: 78.5270997, fare: 20 },
      // CHECK: this is Balapur village's centre; the crossroads may be slightly off.
      { name: "Balapur X Road", isStand: true, lat: 17.3096061, lng: 78.4999427, fare: 25 },
    ],
  },
  {
    code: "RDG-WPC",
    name: "Raidurg Metro → Wipro Circle (via Gachibowli)",
    stops: [
      { name: "Raidurg Metro", isStand: true, lat: 17.44218, lng: 78.3771819, fare: 0 },
      // CHECK: centre of Biodiversity Park; the junction stop is on the road beside it.
      { name: "Biodiversity Junction", isStand: false, lat: 17.4291447, lng: 78.3765141, fare: 10 },
      { name: "Telecom Nagar", isStand: false, lat: 17.4351458, lng: 78.367504, fare: 10 },
      { name: "Gachibowli Flyover", isStand: false, lat: 17.4379151, lng: 78.3647976, fare: 15 },
      { name: "ISB Road", isStand: false, lat: 17.435551, lng: 78.3467267, fare: 20 },
      // CHECK: a point on Gopanpally–Wipro Road near the circle.
      { name: "Wipro Circle", isStand: true, lat: 17.426068, lng: 78.3378592, fare: 30 },
    ],
  },
];

async function seed() {
  await connectDB();

  console.log("Clearing old data...");
  await Promise.all([
    Trip.deleteMany({}),
    WaitRequest.deleteMany({}),
    Route.deleteMany({}),
    Stop.deleteMany({}),
  ]);

  // Create each stop once, even if several routes use it (matched by name).
  const uniqueStops = new Map<string, SeedStop>();
  for (const route of routes) for (const s of route.stops) if (!uniqueStops.has(s.name)) uniqueStops.set(s.name, s);

  const created = await Stop.insertMany(
    [...uniqueStops.values()].map((s) => ({
      name: s.name,
      isStand: s.isStand,
      location: { type: "Point", coordinates: [s.lng, s.lat] }, // [lng, lat]!
    }))
  );
  const stopIdByName = new Map(created.map((stop) => [stop.name, stop._id]));

  for (const route of routes) {
    await Route.create({
      code: route.code,
      name: route.name,
      stops: route.stops.map((s, i) => ({ stop: stopIdByName.get(s.name), order: i, fareFromStart: s.fare })),
    });
  }

  console.log(`Seeded ${created.length} stops and ${routes.length} routes (${routes.map((r) => r.code).join(", ")}).`);
  await disconnectDB();
}

seed().catch(async (err) => {
  console.error(err);
  await disconnectDB();
  process.exit(1);
});

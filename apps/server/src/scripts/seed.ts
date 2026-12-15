// Seeds Route Zero: Nadergul Stand -> MVSR -> Gandhi Nagar -> Badangpet ->
// Lenin Nagar -> Balapur X Road.
// Run with: npm run seed  (from the repo root)
//
// WARNING: this DELETES all stops, routes, trips and wait requests first, then reloads them.
//
// Coordinates come from OpenStreetMap (Nominatim) unless marked CHECK.
// Fares are PLACEHOLDERS — replace them with the real per-seat fares.
import { connectDB, disconnectDB } from "../db/connect";
import { Stop } from "../models/Stop";
import { Route } from "../models/Route";
import { Trip } from "../models/Trip";
import { WaitRequest } from "../models/WaitRequest";

const ROUTE_CODE = "NDG-BLP";
const ROUTE_NAME = "Nadergul → Balapur X Road (via MVSR, Badangpet)";

// In route order. `fare` = per-seat fare (INR) from the first stop.
const stops = [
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

  const created = await Stop.insertMany(
    stops.map((s) => ({
      name: s.name,
      isStand: s.isStand,
      location: { type: "Point", coordinates: [s.lng, s.lat] }, // [lng, lat]!
    }))
  );

  await Route.create({
    code: ROUTE_CODE,
    name: ROUTE_NAME,
    stops: created.map((stop, i) => ({ stop: stop._id, order: i, fareFromStart: stops[i].fare })),
  });

  console.log(`Seeded ${created.length} stops and 1 route (${ROUTE_CODE}).`);
  await disconnectDB();
}

seed().catch(async (err) => {
  console.error(err);
  await disconnectDB();
  process.exit(1);
});

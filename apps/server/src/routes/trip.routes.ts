// HTTP layer for trips: validate input -> call the service -> send JSON.
// No business rules here; they all live in services/trip.service.ts.
import { Router } from "express";
import { z } from "zod";
import { TRIP_STATUSES } from "../models";
import * as tripService from "../services/trip.service";

const router = Router();

// ---- Input shapes --------------------------------------------------------
const startTripBody = z.object({
  routeCode: z.string().min(1),
  driverName: z.string().trim().min(2).max(50),
  // Indian format like TS09AB1234 (loosely checked: letters/digits, 6–12 chars)
  vehicleNumber: z
    .string()
    .trim()
    .regex(/^[A-Za-z0-9 ]{6,12}$/, "Vehicle number looks invalid"),
  capacity: z.number().int().min(1).max(10).optional(),
});

const listTripsQuery = z.object({
  route: z.string().optional(),
  status: z.enum(TRIP_STATUSES).optional(),
  vehicle: z.string().optional(),
});

const seatsBody = z.object({
  // +1 = passenger got in, -1 = passenger got out. Allow up to 3 at once.
  delta: z.number().int().min(-3).max(3).refine((n) => n !== 0, "delta can't be 0"),
});

// ---- Endpoints -----------------------------------------------------------

// POST /api/trips  -> driver starts loading at the stand
router.post("/", async (req, res) => {
  const body = startTripBody.parse(req.body);
  const trip = await tripService.startTrip(body);
  res.status(201).json(trip); // 201 = Created
});

// GET /api/trips?route=NDG-BLP&status=LOADING
// GET /api/trips?vehicle=TS09AB1234   -> that auto's active trip (if any)
router.get("/", async (req, res) => {
  const { route, status, vehicle } = listTripsQuery.parse(req.query);
  res.json(await tripService.listTrips({ routeCode: route, status, vehicleNumber: vehicle }));
});

// GET /api/trips/:id
router.get("/:id", async (req, res) => {
  res.json(await tripService.getTrip(req.params.id));
});

// PATCH /api/trips/:id/seats   body: { "delta": 1 }
router.patch("/:id/seats", async (req, res) => {
  const { delta } = seatsBody.parse(req.body);
  res.json(await tripService.changeSeats(req.params.id, delta));
});

// POST /api/trips/:id/depart | advance | complete | cancel
router.post("/:id/depart", async (req, res) => {
  res.json(await tripService.departTrip(req.params.id));
});
router.post("/:id/advance", async (req, res) => {
  res.json(await tripService.advanceTrip(req.params.id));
});
router.post("/:id/complete", async (req, res) => {
  res.json(await tripService.completeTrip(req.params.id));
});
router.post("/:id/cancel", async (req, res) => {
  res.json(await tripService.cancelTrip(req.params.id));
});

export default router;

// HTTP layer for waiting passengers. Rules live in services/waiting.service.ts.
import { Router } from "express";
import { z } from "zod";
import * as waitingService from "../services/waiting.service";

const router = Router();

// The random id the browser made for itself (see apps/web/src/lib/storage.ts).
const deviceId = z
  .string()
  .regex(/^[A-Za-z0-9-]{8,64}$/, "deviceId must be 8-64 letters, digits or dashes");

const startBody = z.object({
  routeCode: z.string().min(1),
  stopIndex: z.number().int().min(0),
  deviceId,
});

const routeQuery = z.object({ route: z.string().min(1) });

// GET /api/waiting?route=NDG-BLP -> [{ stopIndex, expiresAt }, ...]
router.get("/", async (req, res) => {
  const { route } = routeQuery.parse(req.query);
  res.json(await waitingService.listWaiting(route));
});

// POST /api/waiting   body: { routeCode, stopIndex, deviceId }
// "I'm waiting here" (again = restart the 15 minutes, or move to another stop)
router.post("/", async (req, res) => {
  const body = startBody.parse(req.body);
  res.json(await waitingService.startWaiting(body));
});

// DELETE /api/waiting/:deviceId?route=NDG-BLP -> "I got an auto"
router.delete("/:deviceId", async (req, res) => {
  const { route } = routeQuery.parse(req.query);
  await waitingService.stopWaiting({ routeCode: route, deviceId: deviceId.parse(req.params.deviceId) });
  res.status(204).end(); // 204 = done, nothing to send back
});

export default router;

# Rixawala

Real-time coordination for shared autos on fixed routes in Hyderabad. Passengers see which autos are filling up at a stand and when they leave; drivers see how many people are waiting at stops ahead.

A weekend learning project: MERN + TypeScript first, system design later. See [docs/ROADMAP.md](docs/ROADMAP.md).

## Stack

| Layer | Tech |
| --- | --- |
| Frontend | Next.js 15 (App Router), React 19, Tailwind CSS 4 |
| Backend | Node.js, Express 5, TypeScript |
| Database | MongoDB + Mongoose |
| Real-time | Socket.IO |
| Validation | Zod |
| Map | Leaflet + OpenStreetMap tiles |

## Project structure

```
rixawala/
├── apps/
│   ├── server/                 Express API
│   │   └── src/
│   │       ├── config/env.ts   validated environment variables
│   │       ├── db/connect.ts   MongoDB connection
│   │       ├── models/         Stop, Route, Trip, WaitRequest (Mongoose)
│   │       ├── routes/         HTTP endpoints
│   │       ├── services/       business rules (trips, waiting)
│   │       ├── events/bus.ts   in-process events (service → Socket.IO)
│   │       ├── realtime/       Socket.IO rooms and events
│   │       ├── middleware/     error handling
│   │       ├── scripts/seed.ts seeds the routes
│   │       ├── app.ts          builds the Express app
│   │       └── index.ts        starts the HTTP server
│   └── web/                    Next.js app (passenger + driver UI)
│       └── src/
│           ├── app/            pages
│           ├── hooks/          useLiveRoute (live trips + waiting), useNow
│           └── lib/            API client, socket, localStorage helpers
└── docs/ROADMAP.md
```

## Run it locally

Prerequisites: Node 20+, MongoDB running on `127.0.0.1:27017` (local install or `docker run -d -p 27017:27017 mongo:8`).

```bash
npm install                      # installs both apps (npm workspaces)
cp apps/server/.env.example apps/server/.env
cp apps/web/.env.example apps/web/.env.local
npm run seed                     # loads the routes (Nadergul → Balapur, Raidurg → Wipro Circle)
npm run dev                      # API on :4000, web on :3000
```

Pages:
- `http://localhost:3000`: home (routes)
- `http://localhost:3000/driver`: driver screen
- `http://localhost:3000/route/NDG-BLP` and `/route/RDG-WPC`: live passenger view

Watch live events in a terminal: `npm run watch` (or `npm run watch -- <ROUTE_CODE>`).

## Live updates (Socket.IO)

| Direction | Event | Payload |
| --- | --- | --- |
| client → server | `route:join` | route code, e.g. `"NDG-BLP"` |
| client → server | `route:leave` | route code |
| server → client | `route:snapshot` | `{ routeCode, trips, waiting }`, right after joining |
| server → client | `trip:updated` | the full trip, after any change |
| server → client | `waiting:updated` | `{ routeCode, waiting }`, the whole waiting list, after any change |

`waiting` is a list of `{ stopIndex, expiresAt }`. MongoDB deletes expired wait requests by itself (TTL index), but silently and up to a minute late, so screens skip entries whose `expiresAt` has passed.

## Test on your phone

Your phone and laptop must be on the **same Wi-Fi**.

1. Find your laptop's IP: run `ipconfig` and copy the **IPv4 Address** (e.g. `192.168.1.5`).
2. `apps/web/.env.local`:
   ```
   NEXT_PUBLIC_API_URL=http://192.168.1.5:4000
   ```
3. `apps/server/.env` (keep localhost too, comma-separated):
   ```
   CORS_ORIGIN=http://localhost:3000,http://192.168.1.5:3000
   ```
4. Restart `npm run dev`. If Windows asks about the firewall for Node.js, allow **Private networks**.
5. On your phone, open `http://192.168.1.5:3000/driver`.

Put both files back to `localhost` when you're done.

## API

| Method | Path | What it does |
| --- | --- | --- |
| GET | `/api/health` | Server and DB status |
| GET | `/api/routes` | All active routes with stops |
| GET | `/api/routes/:code` | One route, e.g. `NDG-BLP` |
| GET | `/api/stops/nearby?lat=&lng=&radius=` | Stops near a point, closest first |
| POST | `/api/trips` | Start a trip |
| GET | `/api/trips?route=&status=&vehicle=` | List trips (active ones by default) |
| GET | `/api/trips/:id` | One trip |
| PATCH | `/api/trips/:id/seats` | `{ "delta": 1 }` or `{ "delta": -1 }` |
| POST | `/api/trips/:id/depart` · `/advance` · `/complete` · `/cancel` | Move the trip forward |
| POST | `/api/waiting` | `{ routeCode, stopIndex, deviceId }`: "I'm waiting here" for 15 min (again = restart / move) |
| GET | `/api/waiting?route=` | Live wait requests: `[{ stopIndex, expiresAt }]` |
| DELETE | `/api/waiting/:deviceId?route=` | Stop waiting |

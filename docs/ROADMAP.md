# Rixawala Roadmap

> **Tip:** To read this nicely in VS Code, press **Ctrl + Shift + V** (Markdown preview).

## The big picture

We are building Rixawala in two phases:

1. **Phase 1 — Build the app (8 weekends).** One working app: drivers update their auto, passengers see it live.
2. **Phase 2 — Make it scale (later).** Learn system design by making the same app handle lots of users.

Each weekend below answers three questions:
- **Goal** — what the app can do at the end of the weekend
- **Tasks** — the checklist
- **You'll learn** — the concepts, in plain words

## Progress

| Weekend | Topic | Status |
| --- | --- | --- |
| 1 | Foundation + first API | ✅ Done |
| 2 | Trips (start, add seats, depart) | ✅ Done |
| 3 | Driver screen | ✅ Done |
| 4 | Live updates | ✅ Done |
| 5 | Waiting passengers + map | ✅ Done |
| 6 | Simulator (fake autos) | ⬜ Next |
| 7 | Login | ⬜ |
| 8 | Tests + put it online | ⬜ |

---

# Phase 1 — Build the app

## Weekend 1 — Foundation ✅

**Goal:** The website shows the Nadargul → Balapur route, loaded from the database.

**Tasks**
- [x] Set up the project: frontend (Next.js) + backend (Express) + database (MongoDB)
- [x] Create the data shapes: Stop, Route, Trip
- [x] Seed script that loads the route into the database
- [x] API: list routes, get one route
- [x] API: find stops near a location (`/api/stops/nearby`)
- [ ] *(You)* Read the server code in this order: `index.ts → app.ts → routes → models`
- [ ] *(You)* Open the database in MongoDB Compass and look at the data
- [ ] *(You)* Check stop locations on Google Maps and fix them in `seed.ts`

**You'll learn**
- How a request travels: browser → Express → MongoDB → back
- What a collection, document, schema and model are
- How to link data (a Route points to Stops) and load it back (`populate`)
- How to search by location (`$near`) and why it's `[longitude, latitude]`

---

## Weekend 2 — Trips ✅

**Goal:** Using the API, a driver can start a trip, add passengers, and depart.
Try every endpoint from VS Code with [apps/server/requests.http](../apps/server/requests.http).

A trip moves through these steps, and only forward:

```
LOADING  →  DEPARTED  →  COMPLETED
   │            │
   └────────────┴──→  CANCELLED
```

**Tasks**
- [x] Start a trip at a stand
- [x] See all autos currently loading on a route
- [x] Add or remove a passenger (seats never go below 0 or above the limit)
- [x] Depart, move to next stop, complete, cancel
- [x] Block wrong moves (e.g. you can't complete a trip that hasn't departed)
- [x] Make sure two taps at the same moment can't overfill the auto
- [x] One auto can't run two trips at the same time (database rule)
- [ ] *(You)* Read `trip.service.ts` top to bottom, then try every request in `requests.http`
- [ ] *(You)* Exercise: add `GET /api/trips/:id/next-stop` that returns the name of the auto's next stop

**You'll learn**
- Keeping business rules in one place (a "service" file)
- Step-by-step status rules (a "state machine")
- What happens when two requests change the same data at once, and how to make it safe

---

## Weekend 3 — Driver screen ✅

**Goal:** A driver can run a whole trip from their phone.

**Tasks**
- [x] `/driver` page: pick route, enter name and vehicle number, start trip
- [x] Big buttons: **+1 seat**, **−1**, **Depart**, **Next stop**, **Complete**
- [x] Remembers the active trip if the browser is closed (localStorage)
- [x] "Continue that trip" if the auto already has an active trip
- [ ] *(You)* Run a full trip in Chrome's phone view (F12 → phone icon)
- [ ] *(You)* Open it on your real phone (see "Test on your phone" in the README)

**You'll learn**
- Forms and buttons in Next.js that call your API
- Updating the screen instantly before the server answers

---

## Weekend 4 — Live updates ✅

**Goal:** When a driver taps "+1 seat", every passenger looking at that route sees it instantly, without refreshing.

**Tasks**
- [x] Add Socket.IO to the server
- [x] One "channel" (room) per route, so passengers only get updates for their route
- [x] Passenger page `/route/NDG-BLP`: autos loading, seats left, autos on the way
- [x] Snapshot on join + automatic re-join after reconnect
- [x] `npm run watch` prints live events in the terminal
- [ ] *(You)* Open the driver screen and the passenger page side by side, tap +1, watch it change
- [x] Driver screen is live too: changes from another phone show up, remote complete/cancel returns to Start

**You'll learn**
- How live apps push data (WebSockets)
- Designing events like `trip:updated`
- Handling a phone that loses connection and comes back

---

## Weekend 5 — Waiting passengers + map ✅

**Goal:** Passengers can say "I'm waiting at MVSR College", and drivers see how many people wait at each stop. Everything shows on a map.

**Tasks**
- [x] "I'm waiting here" card on the passenger page (+ "Still waiting", "Got an auto", change stop)
- [x] Drivers see the waiting count per stop and "N waiting ahead"
- [x] Waiting requests disappear automatically after 15 minutes (TTL index)
- [x] Counts update live (`waiting:updated`), `npm run watch` prints them too
- [x] Map of the route with stops, waiting badges and autos (Leaflet + OpenStreetMap, free)
- [ ] *(You)* Read `models/WaitRequest.ts`, then `waiting.service.ts`. Why does the query still filter `expiresAt > now` when MongoDB deletes old requests anyway?
- [ ] *(You)* Open the passenger page in two windows and the driver screen in a third. Tap "I'm waiting here" and watch both update
- [ ] *(You)* In Compass, open `waitrequests` → Indexes and find the TTL index. Then wait 15 minutes and watch the document vanish
- [x] Exercise: "📍 Pick my nearest stop" button (`navigator.geolocation` + `/api/stops/nearby`). It's hidden on `http://192.168.x.x` because geolocation needs `https://` or `localhost`. Fake a location in DevTools → More tools → Sensors
- [ ] *(You)* Read `lib/location.ts` (callbacks → Promise) and `selectNearestStop` in `WaitingCard.tsx`. Why can't we just use `nearby[0]`?

**You'll learn**
- Making MongoDB delete old data by itself (TTL index), and its limits: it runs about once a minute and tells nobody
- Upserts ("update or insert") plus a unique index, so one phone = one wait request
- Sending the whole list instead of "+1 / −1" events, so a missed event can't leave a screen wrong
- Showing data on a map: `[lng, lat]` in MongoDB vs `[lat, lng]` in Leaflet, and why Leaflet must load only in the browser (`next/dynamic` with `ssr: false`)

---

## Weekend 6 — Simulator

**Goal:** A script creates fake autos and passengers so the app looks alive, even with no real drivers.

**Tasks**
- [ ] Script that runs fake autos: they fill up, depart, move stop to stop
- [ ] Fake passengers appear at stops
- [ ] Settings for how many autos and how fast
- [ ] Record a demo video for your resume / LinkedIn

**You'll learn**
- Writing a program that uses your own API like a real user
- This becomes your load-testing tool in Phase 2

---

## Weekend 7 — Login

**Goal:** Drivers and passengers log in with their phone number. Only the driver of a trip can change it.

**Tasks**
- [ ] Phone number + OTP login (in development the OTP is always `1234`)
- [ ] Keep users logged in safely (JWT in a cookie)
- [ ] Two roles: driver and passenger
- [ ] Limit how often someone can request an OTP

**You'll learn**
- The difference between "who are you" (authentication) and "what are you allowed to do" (authorization)
- How login tokens and cookies work

---

## Weekend 8 — Tests + put it online

**Goal:** The app is live on the internet with a link you can put on your resume.

**Tasks**
- [ ] Automated tests for trip rules and the API
- [ ] Database on MongoDB Atlas, API on Render or Railway, website on Vercel (all free tiers)
- [ ] GitHub runs the checks automatically on every push

**You'll learn**
- Writing tests that catch bugs before users do
- Deploying a full-stack app
- Automatic checks (CI)

---

# Phase 2 — Make it scale (later)

Each item is a real system design topic you can talk about in interviews, using your own project.

| Topic | What it means in plain words |
| --- | --- |
| Redis | A super-fast memory store for live auto positions; lets you run 2+ servers at once |
| Docker | Package the whole app so it runs the same on any machine |
| Job queue (BullMQ) | Send "your auto leaves in 2 min" alerts in the background |
| Load testing (k6) | Use the simulator to throw thousands of fake users at the app, find what breaks, fix it |
| Logging and monitoring | See what the app is doing and catch errors in production |
| Architecture write-up | A diagram plus the reasons for each choice, e.g. "why MongoDB, and where it hurt" |

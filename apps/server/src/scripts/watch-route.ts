// Watch a route's live events in the terminal — handy for debugging.
//   npm run watch            (watches NDG-BLP)
//   npm run watch -- XYZ     (watches route XYZ)
// Leave it running, then use the driver screen or requests.http and watch
// the events arrive.
import "dotenv/config";
import { io } from "socket.io-client";

const routeCode = (process.argv[2] ?? "NDG-BLP").toUpperCase();
const url = `http://localhost:${process.env.PORT ?? 4000}`;

type TripLike = {
  vehicleNumber: string;
  status: string;
  seatsFilled: number;
  capacity: number;
  currentStopIndex: number;
};

const describe = (t: TripLike) =>
  `${t.vehicleNumber.padEnd(12)} ${t.status.padEnd(9)} seats ${t.seatsFilled}/${t.capacity}  stop #${t.currentStopIndex}`;
const time = () => new Date().toLocaleTimeString();

const socket = io(url);

socket.on("connect", () => {
  console.log(`[${time()}] connected to ${url} - joining route ${routeCode}`);
  socket.emit("route:join", routeCode);
});

socket.on("route:snapshot", ({ trips }: { trips: TripLike[] }) => {
  console.log(`[${time()}] snapshot: ${trips.length} active trip(s)`);
  trips.forEach((t) => console.log("    " + describe(t)));
});

socket.on("trip:updated", (trip: TripLike) => {
  console.log(`[${time()}] trip:updated  ${describe(trip)}`);
});

socket.on("disconnect", (reason) => console.log(`[${time()}] disconnected (${reason}) - will retry`));
socket.on("connect_error", (err) => console.log(`[${time()}] can't connect: ${err.message}`));

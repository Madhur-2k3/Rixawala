import { createServer } from "node:http";
import { env } from "./config/env";
import { connectDB, disconnectDB } from "./db/connect";
import { createApp } from "./app";
import { initRealtime } from "./realtime/socket";

async function main() {
  await connectDB();

  const app = createApp();
  // We create the HTTP server ourselves (instead of app.listen) so that
  // Express (REST) and Socket.IO (live updates) share the same port.
  const server = createServer(app);
  const io = initRealtime(server);

  server.listen(env.PORT, () => {
    console.log(`API running on http://localhost:${env.PORT}`);
  });

  // Close connections cleanly on Ctrl+C / container stop.
  const shutdown = async (signal: string) => {
    console.log(`${signal} received, shutting down...`);
    await io.close(); // disconnects sockets AND closes the HTTP server
    await disconnectDB();
    process.exit(0);
  };
  process.on("SIGINT", () => void shutdown("SIGINT"));
  process.on("SIGTERM", () => void shutdown("SIGTERM"));
}

main().catch((err) => {
  console.error("Failed to start server:", err);
  process.exit(1);
});

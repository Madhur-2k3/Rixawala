import "dotenv/config";
import { z } from "zod";

// Validate environment variables once at startup.
// If something is missing, the server fails fast with a clear message
// instead of crashing later in some random request.
const envSchema = z.object({
  PORT: z.coerce.number().default(4000),
  MONGODB_URI: z.string().min(1, "MONGODB_URI is required"),
  // Comma-separated list of websites allowed to call this API, e.g.
  // "http://localhost:3000,http://192.168.1.5:3000"
  CORS_ORIGIN: z
    .string()
    .default("http://localhost:3000")
    .transform((value) => value.split(",").map((origin) => origin.trim()).filter(Boolean)),
  NODE_ENV: z.enum(["development", "production", "test"]).default("development"),
});

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  console.error("Invalid environment variables:", parsed.error.flatten().fieldErrors);
  process.exit(1);
}

export const env = parsed.data;

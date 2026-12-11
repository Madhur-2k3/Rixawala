import type { Metadata } from "next";
import { api, type Route } from "@/lib/api";
import DriverApp from "./DriverApp";

export const metadata: Metadata = { title: "Driver · Rixawala" };

// SERVER Component: runs on the Next.js server. It loads the routes once
// and hands them to the interactive (client) part as props.
export default async function DriverPage() {
  let routes: Route[] = [];
  let error: string | null = null;

  try {
    routes = await api.getRoutes();
  } catch (e) {
    error = e instanceof Error ? e.message : "Could not load routes";
  }

  if (error) {
    return (
      <main className="mx-auto max-w-md p-4">
        <p className="rounded-xl bg-red-50 p-4 text-red-700">{error}</p>
      </main>
    );
  }

  return <DriverApp routes={routes} />;
}

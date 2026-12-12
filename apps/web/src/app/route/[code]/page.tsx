import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { api, ApiError, type Route } from "@/lib/api";
import LiveRoute from "./LiveRoute";

// [code] in the folder name = a dynamic URL segment: /route/NDG-BLP -> code = "NDG-BLP".
// In Next.js 15, params arrives as a Promise, so we await it.
type Props = { params: Promise<{ code: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { code } = await params;
  return { title: `${code.toUpperCase()} live · Rixawala` };
}

// SERVER Component: loads the route (stop names, fares) once.
// The live part (autos, seats) comes over Socket.IO in the client component.
export default async function RoutePage({ params }: Props) {
  const { code } = await params;

  let route: Route;
  try {
    route = await api.getRoute(code);
  } catch (err) {
    if (err instanceof ApiError && err.status === 404) notFound(); // shows the 404 page
    throw err;
  }

  return <LiveRoute route={route} />;
}

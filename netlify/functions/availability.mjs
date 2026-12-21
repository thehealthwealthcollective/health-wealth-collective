// GET /api/availability?event=slug  ->  spots left per pass, for "Sold out" / "Only 3 left" labels,
// and the ways to pay that are switched on ("card", "zelle")
import { findEvent, json } from "./lib/data.mjs";
import { availability } from "./lib/registrations.mjs";
import { payMethods } from "./lib/zelle.mjs";

export default async (req) => {
  const ev = findEvent(new URL(req.url).searchParams.get("event") || "");
  if (!ev) return json({ error: "Not found" }, 404);
  const a = await availability(ev);
  return new Response(JSON.stringify({ ...a, pay: await payMethods() }), { headers: { "content-type": "application/json", "cache-control": "no-store" } });
};

export const config = { path: "/api/availability" };

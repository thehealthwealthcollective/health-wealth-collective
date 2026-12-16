// POST /api/vendor-hub {passcode}  ->  vendor-only info and group chat links for upcoming events
import { events, settings, todayLA, json } from "./lib/data.mjs";

export default async (req) => {
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);
  const { passcode } = await req.json().catch(() => ({}));
  const real = process.env.VENDOR_PASSCODE || settings().vendor_passcode;
  if (!real || String(passcode || "").trim().toLowerCase() !== String(real).trim().toLowerCase())
    return json({ error: "That passcode doesn't match. Check your vendor confirmation email." }, 401);
  const list = events().filter((e) => !e.draft && e.date >= todayLA()).sort((a, b) => a.date.localeCompare(b.date))
    .map((e) => ({ slug: e.slug, title: e.title, date: e.date, time: e.time, location: e.address || e.location, chat: e.vendor_chat_link, info: e.vendor_info }));
  return json({ events: list });
};

export const config = { path: "/api/vendor-hub" };

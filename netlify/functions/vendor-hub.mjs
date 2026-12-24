// POST /api/vendor-hub {passcode}  ->  vendor-only info and group chat links for upcoming events
import { events, todayLA, json } from "./lib/data.mjs";
import { addressOf, loadExtras } from "./lib/event-emails.mjs";

export default async (req) => {
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);
  const { passcode } = await req.json().catch(() => ({}));
  const real = process.env.VENDOR_PASSCODE; // set in Netlify > Environment variables (kept out of the public code)
  if (!real || String(passcode || "").trim().toLowerCase() !== String(real).trim().toLowerCase())
    return json({ error: "That passcode doesn't match. Check it with us and try again." }, 401);
  const list = await Promise.all(events().filter((e) => !e.draft && e.date >= todayLA()).sort((a, b) => a.date.localeCompare(b.date))
    .map(async (e) => { const x = await loadExtras(e.slug); return { slug: e.slug, title: e.title, date: e.date, time: e.time, location: addressOf(e, x) || e.location, chat: x.vendor_chat, info: x.vendor_message }; }));
  return json({ events: list });
};

export const config = { path: "/api/vendor-hub" };

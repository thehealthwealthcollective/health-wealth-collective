// GET /api/booking?event=slug&id=HWC-...&key=...   ->  what the "You're booked" page shows. Needs the guest's private key.
// GET /api/calendar?(same)                         ->  the event as a calendar file (Apple Calendar, Outlook)
import { findEvent, json, prettyDate, settings, ticketName } from "./lib/data.mjs";
import { loadReg } from "./lib/registrations.mjs";
import { directionsUrl, googleCalendarUrl, icsFile } from "./lib/calendar.mjs";
import { bookingExtras, withAddress } from "./lib/event-emails.mjs";
import { keyOk } from "./lib/links.mjs";

export default async (req) => {
  const u = new URL(req.url), q = u.searchParams, id = q.get("id") || "", found = findEvent(q.get("event") || "");
  const reply = (body, status) => { const r = json(body, status); r.headers.set("cache-control", "no-store"); return r; };
  const reg = found && /^HWC-[A-F0-9]{6}$/.test(id) ? await loadReg(found.slug, id) : null;
  if (!keyOk(reg, q.get("key"))) return reply({ error: "We couldn't find that booking." }, 404);

  // The full address and guest details only show once the booking is confirmed
  const confirmed = reg.status === "confirmed", ev = confirmed ? await withAddress(found) : found;
  if (u.pathname === "/api/calendar") {
    if (!confirmed) return reply({ error: "This booking isn't confirmed yet." }, 409);
    return new Response(icsFile(reg, ev), { headers: { "content-type": "text/calendar; charset=utf-8", "content-disposition": `inline; filename="${ev.slug}.ics"`, "cache-control": "no-store" } });
  }
  if (!confirmed) return reply({ id: reg.id, status: reg.status, method: reg.payment_method });
  const s = settings();
  return reply({
    id: reg.id, status: reg.status, first_name: reg.contact.name.split(" ")[0], email: reg.contact.email, emailed: !!reg.emailed_at,
    total: reg.total, people: reg.attendees.map((a) => ({ name: a.name, pass: ticketName(a) })),
    event: { title: ev.title, url: `/events/${ev.slug}/`, day: prettyDate(ev.date), time: ev.time, location: ev.location, address: ev.address,
      dress_code: ev.dress_code, what_to_bring: ev.what_to_bring, includes: ev.includes },
    note: s.confirmation_note, extras: await bookingExtras(reg, ev), google: googleCalendarUrl(reg, ev), directions: directionsUrl(ev),
  });
};

export const config = { path: ["/api/booking", "/api/calendar"], method: "GET" };

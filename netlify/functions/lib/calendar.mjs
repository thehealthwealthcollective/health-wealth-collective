// "Add to calendar" links and directions for a booking.
// Event times are typed by hand ("6:30 – 8:30 PM"), so the start and end are read from that text.
import { settings } from "./data.mjs";

const TZ = "America/Los_Angeles";

// "11 AM – 3 PM" -> { start: 660, end: 900 } in minutes after midnight, or null if no time can be read.
export function parseTimes(text) {
  const found = [...String(text || "").replace(/noon/gi, "12 PM").replace(/midnight/gi, "12 AM").matchAll(/(\d{1,2})(?::([0-5]\d))?\s*([ap])?\.?(?:m\b\.?)?/gi)]
    .map((m) => ({ h: +m[1], m: +(m[2] || 0), half: (m[3] || "").toLowerCase() })).filter((t) => t.h >= 1 && t.h <= 12).slice(0, 2);
  if (!found.length || !found.some((t) => t.half)) return null;
  const mins = (t, half) => (t.h % 12) * 60 + t.m + (half === "p" ? 720 : 0);
  const [a, b] = found;
  // "6:30 – 8:30 PM": the first time shares the second one's half, unless that would put it after the end ("11 – 2 PM")
  let start = mins(a, a.half || b.half);
  if (!b) return { start, end: start + 120 }; // no end time given: block out two hours
  let end = mins(b, b.half || a.half);
  if (!a.half && start >= end) start = mins(a, b.half === "p" ? "a" : "p");
  if (!b.half && end <= start) end += 720;
  if (end <= start) end += 1440;
  return { start, end };
}

const stamp = (d) => d.toISOString().replace(/[-:]|\.\d{3}/g, "");
// A California wall-clock time (date + minutes) as a real moment, with daylight saving handled
function moment(date, mins) {
  const wall = Date.parse(date + "T00:00:00Z") + mins * 60000;
  const offset = (at) => {
    const p = Object.fromEntries(new Intl.DateTimeFormat("en-US", { timeZone: TZ, hourCycle: "h23", year: "numeric", month: "numeric", day: "numeric", hour: "numeric", minute: "numeric" }).formatToParts(at).map((x) => [x.type, +x.value]));
    return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute) - at;
  };
  return new Date(wall - offset(wall - offset(wall)));
}
function range(ev) {
  const t = parseTimes(ev.time);
  if (t) return { start: stamp(moment(ev.date, t.start)), end: stamp(moment(ev.date, t.end)) };
  const next = new Date(Date.parse(ev.date + "T12:00:00Z") + 864e5).toISOString().slice(0, 10);
  return { allDay: true, start: ev.date.replace(/-/g, ""), end: next.replace(/-/g, "") };
}

const place = (ev) => ev.address || ev.location || "";
const notes = (reg, ev) => [
  `Confirmation number: ${reg.id}`, ev.time && `Time: ${ev.time}`, ev.dress_code && `What to wear: ${ev.dress_code}`,
  ev.what_to_bring && `What to bring: ${ev.what_to_bring}`, settings().confirmation_note, `Questions? ${settings().email}`,
].filter(Boolean).join("\n");

export function googleCalendarUrl(reg, ev) {
  const r = range(ev);
  return "https://calendar.google.com/calendar/render?" + new URLSearchParams({
    action: "TEMPLATE", text: ev.title, dates: r.start + "/" + r.end, location: place(ev), details: notes(reg, ev), ctz: TZ });
}

// Only when there's a full address: directions to just a city would send guests to the wrong place.
export const directionsUrl = (ev) => (ev.address ? "https://www.google.com/maps/search/?" + new URLSearchParams({ api: "1", query: ev.address }) : "");

// The calendar file used by Apple Calendar and Outlook
export function icsFile(reg, ev) {
  const r = range(ev), kind = r.allDay ? ";VALUE=DATE:" : ":";
  const text = (s) => String(s).replace(/\\/g, "\\\\").replace(/([;,])/g, "\\$1").replace(/\r?\n/g, "\\n");
  // Lines may be at most 75 bytes; longer ones continue on the next line after a space
  const fold = (line) => {
    let out = "", size = 0;
    for (const c of line) { const n = Buffer.byteLength(c); if (size + n > 73) { out += "\r\n "; size = 1; } out += c; size += n; }
    return out;
  };
  return ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//The Health & Wealth Collective//Bookings//EN", "CALSCALE:GREGORIAN", "METHOD:PUBLISH",
    "BEGIN:VEVENT", `UID:${reg.id}@thehealthwealthcollective.com`, `DTSTAMP:${stamp(new Date(reg.confirmed_at || reg.created_at))}`,
    `DTSTART${kind}${r.start}`, `DTEND${kind}${r.end}`, `SUMMARY:${text(ev.title)}`, ...(place(ev) ? [`LOCATION:${text(place(ev))}`] : []),
    `DESCRIPTION:${text(notes(reg, ev))}`, "END:VEVENT", "END:VCALENDAR"].map(fold).join("\r\n") + "\r\n";
}

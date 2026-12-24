// GET /api/zelle?event=slug&id=HWC-...  ->  payment instructions for one reservation (no personal details)
import { findEvent, json } from "./lib/data.mjs";
import { loadReg } from "./lib/registrations.mjs";
import { needsApproval } from "./lib/event-emails.mjs";
import { holdUntil, loadZelle, prettyDeadline, zelleReady } from "./lib/zelle.mjs";

export default async (req) => {
  const reply = (body, status) => { const r = json(body, status); r.headers.set("cache-control", "no-store"); return r; };
  const q = new URL(req.url).searchParams, id = q.get("id") || "", ev = findEvent(q.get("event") || "");
  const reg = ev && /^HWC-[A-F0-9]{6}$/.test(id) ? await loadReg(ev.slug, id) : null;
  if (!reg || reg.payment_method !== "zelle") return reply({ error: "We couldn't find that reservation. Please check the link in your email." }, 404);
  const status = reg.status === "pending_zelle" && holdUntil(reg) < new Date() ? "late" : reg.status;
  const out = { id: reg.id, event: ev.title, date: ev.date, total: reg.total, people: reg.attendees.length, status, vendor: needsApproval(reg, ev) };
  if (status === "pending_zelle") {
    const z = await loadZelle();
    if (!zelleReady(z)) return reply({ error: "Zelle payments are paused right now. Please contact us before sending anything." }, 503);
    Object.assign(out, { zelle: { name: z.name, contact: z.contact }, pay_by: prettyDeadline(reg) });
  }
  return reply(out);
};

export const config = { path: "/api/zelle", method: "GET" };

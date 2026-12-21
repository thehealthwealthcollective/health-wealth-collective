// GET  /api/zelle?event=slug&id=HWC-...  ->  payment instructions for one reservation (no personal details)
// POST /api/zelle {key, action, event, id}  ->  Rachelle's list of Zelle reservations, "Payment received" and "Release spot"
import { events, findEvent, todayLA, json } from "./lib/data.mjs";
import { availability, finalize, listRegs, loadReg, saveReg } from "./lib/registrations.mjs";
import { holdUntil, keyOk, prettyDeadline, zelleDetails, zelleOn } from "./lib/zelle.mjs";

const idOk = (id) => /^HWC-[A-F0-9]{6}$/.test(id || "");
const noStore = (body, status = 200) => { const r = json(body, status); r.headers.set("cache-control", "no-store"); return r; };

async function guestView(req) {
  const q = new URL(req.url).searchParams, id = q.get("id"), ev = findEvent(q.get("event") || "");
  const reg = ev && idOk(id) ? await loadReg(ev.slug, id) : null;
  if (!reg || reg.payment_method !== "zelle") return noStore({ error: "We couldn't find that reservation. Please check the link in your email." }, 404);
  const status = reg.status === "pending_zelle" && holdUntil(reg) < new Date() ? "late" : reg.status;
  const out = { id: reg.id, event: ev.title, date: ev.date, total: reg.total, people: reg.attendees.length, status };
  if (status === "pending_zelle") {
    if (!zelleOn()) return noStore({ error: "Zelle payments are paused right now. Please contact us before sending anything." }, 503);
    Object.assign(out, { zelle: zelleDetails(), pay_by: prettyDeadline(reg) });
  }
  return noStore(out);
}

const row = (r) => ({
  id: r.id, event: r.event, event_title: r.event_title, name: r.contact.name, email: r.contact.email, phone: r.contact.phone,
  people: r.attendees.length, total: r.total, pay_by: prettyDeadline(r), late: holdUntil(r) < new Date(), created_at: r.created_at,
});

async function adminAction(req) {
  const b = await req.json().catch(() => ({}));
  if (!keyOk(b.key)) return noStore({ error: "That key doesn't match." }, 401);

  if (b.action === "list") {
    const open = events().filter((e) => !e.draft && e.date >= todayLA());
    const regs = (await Promise.all(open.map((e) => listRegs(e.slug)))).flat();
    return noStore({ pending: regs.filter((r) => r.status === "pending_zelle").sort((a, c) => a.created_at.localeCompare(c.created_at)).map(row) });
  }

  const ev = findEvent(String(b.event || ""));
  const reg = ev && idOk(b.id) ? await loadReg(ev.slug, b.id) : null;
  if (!reg || reg.payment_method !== "zelle") return noStore({ error: "That reservation could not be found." }, 404);
  if (reg.status !== "pending_zelle") return noStore({ error: "That reservation was already handled. Refresh the list." }, 409);

  if (b.action === "paid") {
    // A late reservation no longer holds its spots, so make sure they weren't taken by someone else.
    if (holdUntil(reg) < new Date() && !b.force) {
      const a = await availability(ev), want = {};
      for (const x of reg.attendees) want[x.pass] = (want[x.pass] || 0) + 1;
      const short = (a.event_left !== null && a.event_left < reg.attendees.length) ||
        Object.entries(want).some(([n, c]) => { const p = a.passes.find((x) => x.name === n); return p && p.left !== null && p.left < c; });
      if (short) return noStore({ error: "This payment came in late and the event has filled up since. Confirming it would go over your limit.", full: true }, 409);
    }
    await finalize(ev.slug, reg.id, { amount_paid: reg.total });
    return noStore({ ok: true });
  }
  if (b.action === "release") {
    Object.assign(reg, { status: "expired", released_at: new Date().toISOString() });
    await saveReg(reg);
    return noStore({ ok: true });
  }
  return noStore({ error: "Unknown action" }, 400);
}

export default async (req) =>
  req.method === "GET" ? guestView(req) : req.method === "POST" ? adminAction(req) : json({ error: "Method not allowed" }, 405);

export const config = { path: "/api/zelle" };

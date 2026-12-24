// POST /api/payments {action, ...}  ->  everything behind the dashboard's Payments page. Needs a dashboard login.
//   list: Zelle settings and reservations   settings: save her Zelle details
//   paid / release: finish one reservation  test-email: send the signed-in person a test
import { events, findEvent, todayLA, json } from "./lib/data.mjs";
import { availability, counts, finalize, listRegs, loadReg, saveReg, settled } from "./lib/registrations.mjs";
import { dashboardUser } from "./lib/auth.mjs";
import { needsApproval } from "./lib/event-emails.mjs";
import { emailOn, sendEmail } from "./lib/notify.mjs";
import { holdUntil, loadZelle, prettyDeadline, saveZelle } from "./lib/zelle.mjs";

const reply = (body, status = 200) => { const r = json(body, status); r.headers.set("cache-control", "no-store"); return r; };
const clean = (v, n) => String(v ?? "").trim().slice(0, n);
const contactOk = (c) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(c) || (/^[\d\s().+-]+$/.test(c) && /^1?\d{10}$/.test(c.replace(/\D/g, "")));

const row = (r) => ({
  id: r.id, event: r.event, event_title: r.event_title, name: r.contact.name, email: r.contact.email, phone: r.contact.phone,
  people: r.attendees.length, total: r.total, status: r.status, pay_by: prettyDeadline(r), late: holdUntil(r) < new Date(),
  created_at: r.created_at, confirmed_at: r.paid_at || r.confirmed_at || "", vendor: needsApproval(r, findEvent(r.event)), waiting: r.status === "pending_approval",
});

async function list() {
  const open = events().filter((e) => !e.draft && e.date >= todayLA());
  const regs = (await Promise.all(open.map((e) => listRegs(e.slug)))).flat().filter((r) => r.payment_method === "zelle");
  return reply({
    zelle: await loadZelle(), stripe_key: !!process.env.STRIPE_SECRET_KEY, email_on: emailOn(),
    pending: regs.filter((r) => r.status === "pending_zelle").sort((a, b) => a.created_at.localeCompare(b.created_at)).map(row),
    paid: regs.filter(settled).map(row).sort((a, b) => b.confirmed_at.localeCompare(a.confirmed_at)),
  });
}

async function saveSettings(b, user) {
  const z = { card: b.card === true, on: b.on === true, name: clean(b.name, 80), contact: clean(b.contact, 120), hold_hours: Math.round(Number(b.hold_hours)) };
  if (z.card && !process.env.STRIPE_SECRET_KEY) return reply({ error: "Card payments aren't connected yet. Ask Built by Yoma to finish the Stripe setup." }, 400);
  if (z.on && (!z.name || !z.contact)) return reply({ error: "Add your Zelle name and your email or phone before turning Zelle on." }, 400);
  if (z.contact && !contactOk(z.contact)) return reply({ error: "Enter the full email address or 10-digit phone number linked to your Zelle." }, 400);
  if (!(z.hold_hours >= 1 && z.hold_hours <= 168)) return reply({ error: "Choose between 1 and 168 hours to hold an unpaid spot." }, 400);
  await saveZelle({ ...z, updated_by: user.email, updated_at: new Date().toISOString() });
  return reply({ ok: true });
}

// A late reservation no longer holds its spots, so check they weren't taken by someone else.
async function overLimit(ev, reg) {
  if (holdUntil(reg) >= new Date()) return false;
  const a = await availability(ev), want = counts(reg.attendees);
  const over = (left, n) => Object.entries(n).some(([name, c]) => { const x = left.find((y) => y.name === name); return x && x.left !== null && x.left < c; });
  return (a.event_left !== null && a.event_left < reg.attendees.length) || over(a.passes, want.passes) || over(a.addons, want.addons);
}

async function finish(b, user) {
  const ev = findEvent(String(b.event || ""));
  const reg = ev && /^HWC-[A-F0-9]{6}$/.test(b.id || "") ? await loadReg(ev.slug, b.id) : null;
  if (!reg || reg.payment_method !== "zelle") return reply({ error: "That reservation could not be found." }, 404);
  if (reg.status !== "pending_zelle") return reply({ error: "That reservation was already handled." }, 409);
  if (b.action === "paid") {
    if (!b.force && (await overLimit(ev, reg)))
      return reply({ error: "This payment came in late and the event has filled up since. Confirming it would go over your limit.", full: true }, 409);
    await finalize(ev.slug, reg.id, { amount_paid: reg.total, confirmed_by: user.email });
  } else {
    await saveReg(Object.assign(reg, { status: "expired", released_at: new Date().toISOString(), released_by: user.email }));
  }
  return reply({ ok: true });
}

export default async (req) => {
  if (req.method !== "POST") return reply({ error: "Method not allowed" }, 405);
  const user = await dashboardUser(req);
  if (!user) return reply({ error: "Please log in to the dashboard again." }, 401);
  const b = (await req.json().catch(() => null)) || {};
  if (b.action === "list") return list();
  if (b.action === "settings") return saveSettings(b, user);
  if (b.action === "paid" || b.action === "release") return finish(b, user);
  if (b.action === "test-email") {
    try {
      const sent = await sendEmail({ to: user.email, subject: "Test from your website", html: "<p>Your website can send booking emails. Nothing else to do.</p>", text: "Your website can send booking emails. Nothing else to do." });
      return sent ? reply({ ok: true, to: user.email }) : reply({ error: "Email sending isn't set up yet." }, 503);
    } catch (err) { console.error("[test email failed]", err); return reply({ error: "The email didn't send. The email login in Netlify may be wrong." }, 502); }
  }
  return reply({ error: "Unknown action" }, 400);
};

export const config = { path: "/api/payments" };

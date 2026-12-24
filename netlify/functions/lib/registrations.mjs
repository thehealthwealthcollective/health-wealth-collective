import { getStore } from "@netlify/blobs";
import { findEvent, settings, todayLA } from "./data.mjs";
import { sendEmail, sendSMS, subscribe, confirmationEmail, adminEmail, toSheet } from "./notify.mjs";
import { bookingExtras } from "./event-emails.mjs";
import { holdUntil } from "./zelle.mjs";

// Registrations are stored under "<event-slug>/<confirmation-id>" so one event's list is quick to read.
export const store = () => getStore({ name: "registrations", consistency: "strong" });
const key = (reg) => `${reg.event}/${reg.id}`;

export async function saveReg(reg) { await store().setJSON(key(reg), reg); }
export async function loadReg(event, id) { return store().get(`${event}/${id}`, { type: "json" }); }
export async function listRegs(event) {
  const s = store();
  const { blobs } = await s.list(event ? { prefix: event + "/" } : {});
  return (await Promise.all(blobs.map((b) => s.get(b.key, { type: "json" })))).filter(Boolean);
}

// A pending (unpaid) checkout holds its spots for 65 minutes, the life of a Stripe checkout page.
// A Zelle reservation holds them until its pay-by time.
const HOLD_MS = 65 * 60 * 1000;
export const holds = (r) => r.status === "confirmed" || (r.status === "pending_zelle" && holdUntil(r) > new Date()) || (r.status === "pending_payment" && Date.now() - Date.parse(r.created_at) < HOLD_MS);

// Spots left per pass and for the whole event (null = no limit).
export async function availability(ev, all) {
  const regs = (all ? all.filter((r) => r.event === ev.slug) : await listRegs(ev.slug)).filter(holds);
  const used = {}; let total = 0;
  for (const r of regs) for (const a of r.attendees) { used[a.pass] = (used[a.pass] || 0) + 1; total++; }
  const eventLeft = ev.capacity ? Math.max(0, ev.capacity - total) : null;
  const passes = ev.passes.map((p) => {
    let left = p.capacity ? Math.max(0, p.capacity - (used[p.name] || 0)) : null;
    if (eventLeft !== null) left = left === null ? eventLeft : Math.min(left, eventLeft);
    return { name: p.name, left, sold_out: left === 0 };
  });
  return { event: ev.slug, event_left: eventLeft, sold_out: eventLeft === 0 || passes.every((p) => p.sold_out), passes };
}

// Marks a registration confirmed and sends every notification once.
export async function finalize(event, id, extra = {}) {
  const reg = await loadReg(event, id);
  if (!reg) throw new Error("Registration not found: " + event + "/" + id);
  if (reg.status === "confirmed" || reg.status === "canceled") return reg; // canceled by the team: a repeated Stripe message must not bring it back
  const ev = findEvent(reg.event) || { title: reg.event_title, date: reg.event_date, slug: reg.event };
  Object.assign(reg, extra, { status: "confirmed", confirmed_at: new Date().toISOString() });
  await saveReg(reg);

  const msg = confirmationEmail(reg, ev, await bookingExtras(reg, ev));
  const s = settings();
  const tasks = [
    sendEmail({ to: reg.contact.email, subject: `You're booked: ${ev.title}`, html: msg.html, text: msg.text }),
    sendEmail({ to: process.env.NOTIFY_EMAIL || s.email, subject: `New registration: ${ev.title} (${reg.attendees.length})`, html: adminEmail(reg, ev), replyTo: reg.contact.email }),
    reg.sms_ok ? sendSMS(reg.contact.phone, msg.sms) : Promise.resolve(false),
    reg.newsletter ? subscribe({ email: reg.contact.email, name: reg.contact.name, phone: reg.contact.phone, group: "MAILERLITE_GROUP_ATTENDEES" }) : Promise.resolve(false),
    toSheet("guest", {
      event: ev.title, event_date: ev.date,
      rows: reg.attendees.map((a) => ({
        confirmation: reg.id, name: a.name, type: a.type === "child" ? "Child" : "Adult", dob: a.dob,
        phone: a.phone || "", email: a.email || "", pass: a.pass, price: a.paid ?? a.price,
        booked_by: reg.contact.name, booked_by_phone: reg.contact.phone, booked_by_email: reg.contact.email,
        paid: reg.total > 0 ? "Paid" : "Free", referral: reg.referral || "", booked_at: reg.created_at,
        promo_code: reg.promo?.code || "", vendor_link: reg.vendor?.name || "",
      })),
    }),
  ];
  const results = await Promise.allSettled(tasks);
  // The "You're booked" page only says an email was sent once it really was
  if (results[0].value === true) { reg.emailed_at = new Date().toISOString(); await saveReg(reg); }
  results.forEach((r) => r.status === "rejected" && console.error("[notify error]", r.reason));
  return reg;
}

export const tomorrowLA = () => {
  const d = new Date(todayLA() + "T12:00:00Z"); d.setUTCDate(d.getUTCDate() + 1);
  return d.toISOString().slice(0, 10);
};

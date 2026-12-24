// POST /api/register  ->  validates the booking, holds the spots, then opens Stripe checkout, shows the Zelle details,
// or confirms right away if free
import Stripe from "stripe";
import crypto from "node:crypto";
import { addonsFor, findEvent, settings, todayLA, json } from "./lib/data.mjs";
import { saveReg, finalize, availability, counts } from "./lib/registrations.mjs";
import { sendEmail, zelleEmail, zelleAdminEmail } from "./lib/notify.mjs";
import { loadZelle, payMethods } from "./lib/zelle.mjs";
import { bookingQuery, confirmedPath, newKey } from "./lib/links.mjs";
import { applyDiscount, checkCode, loadVendor } from "./lib/promos.mjs";

const clean = (v, n = 120) => String(v ?? "").trim().slice(0, n);
const emailOk = (e) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e);
const phoneOk = (p) => p.replace(/\D/g, "").length >= 10;
const dobOk = (d) => /^\d{4}-\d{2}-\d{2}$/.test(d) && d > "1900-01-01" && d <= todayLA();
// Age on the day of the event
const ageOn = (dob, day) => {
  const [y, m, d] = dob.split("-").map(Number), [Y, M, D] = day.split("-").map(Number);
  return Y - y - (M < m || (M === m && D < d) ? 1 : 0);
};

export default async (req) => {
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);
  let b;
  try { b = await req.json(); } catch { return json({ error: "Invalid request" }, 400); }
  if (b.company_website) return json({ ok: true, redirect: "/book/confirmed/" }); // bot trap

  const ev = findEvent(clean(b.event));
  if (!ev) return json({ error: "That event could not be found." }, 400);
  if (ev.date < todayLA()) return json({ error: "Registration for this event has closed." }, 400);
  if (!ev.registration_open) return json({ error: "Registration for this event is not open yet." }, 400);

  // The person booking: always full details
  const lead = { name: clean(b.name), dob: clean(b.dob, 10), phone: clean(b.phone, 30), email: clean(b.email, 160).toLowerCase(), pass: clean(b.pass), addons: b.addons };
  if (!lead.name || !dobOk(lead.dob) || !phoneOk(lead.phone) || !emailOk(lead.email))
    return json({ error: "Please enter your full name, date of birth, a 10-digit phone number and a valid email." }, 400);
  const referral = clean(b.referral, 200);
  if (!referral) return json({ error: "Please tell us who referred you, or how you heard about us." }, 400);

  const people = [lead, ...(Array.isArray(b.guests) ? b.guests : []).slice(0, 9).map((g) => ({
    name: clean(g.name), dob: clean(g.dob, 10), phone: clean(g.phone, 30), email: clean(g.email, 160).toLowerCase(), pass: clean(g.pass), addons: g.addons,
  }))];

  const attendees = [];
  for (const [i, p] of people.entries()) {
    const label = i === 0 ? "you" : p.name || `guest ${i}`;
    const pass = ev.passes.find((x) => x.name === p.pass);
    if (!p.name || !dobOk(p.dob) || !pass) return json({ error: `Please enter a full name, date of birth and pass for ${label}.` }, 400);
    const child = ageOn(p.dob, ev.date) < 18;
    if (i > 0 && !child && (!phoneOk(p.phone) || !emailOk(p.email)))
      return json({ error: `${p.name} is an adult guest, so please add their phone number and email.` }, 400);
    const wanted = [...new Set((Array.isArray(p.addons) ? p.addons : []).slice(0, 50).map((n) => clean(n, 200)))], offered = addonsFor(ev, pass);
    const addons = wanted.map((n) => offered.find((x) => x.name === n));
    if (addons.includes(undefined)) return json({ error: `One of the extras for ${label} can't be added to the ${pass.name} anymore. Please refresh the page and choose again.` }, 409);
    attendees.push({ name: p.name, dob: p.dob, type: child ? "child" : "adult",
      phone: child && i > 0 ? "" : p.phone, email: child && i > 0 ? "" : p.email, pass: pass.name, price: pass.price, ...(pass.vendor ? { vendor: true } : {}),
      ...(addons.length ? { addons: addons.map((x) => ({ name: x.name, price: x.price })) } : {}) });
  }

  // Sold-out check (counts confirmed bookings plus checkouts in progress)
  const avail = await availability(ev);
  const want = counts(attendees);
  if (avail.event_left !== null && attendees.length > avail.event_left)
    return json({ error: avail.event_left ? `Only ${avail.event_left} spot${avail.event_left === 1 ? "" : "s"} left for this event.` : "Sorry, this event is sold out." }, 409);
  for (const [name, n] of Object.entries(want.passes)) {
    const p = avail.passes.find((x) => x.name === name);
    if (p && p.left !== null && n > p.left)
      return json({ error: p.left ? `Only ${p.left} ${name} left.` : `Sorry, the ${name} is sold out.` }, 409);
  }

  for (const [name, n] of Object.entries(want.addons)) {
    const x = avail.addons.find((y) => y.name === name);
    if (x && x.left !== null && n > x.left)
      return json({ error: x.left ? `Only ${x.left} ${name} left.` : `Sorry, ${name} is sold out.` }, 409);
  }

  // Everything that has a price: each person's pass, then their add-ons
  const items = attendees.flatMap((a) => [a, ...(a.addons || [])]);
  // Promo code: `price` stays the normal price, `paid` is what this pass or add-on costs after the discount
  const subtotal = items.reduce((s, x) => s + Math.round(x.price * 100), 0) / 100;
  let total = subtotal, promo = null;
  if (clean(b.promo) && subtotal > 0) {
    const found = await checkCode(b.promo, ev);
    if (found.error) return json({ error: found.error, promo: true }, 400);
    const d = applyDiscount(items.map((x) => x.price), found.promo);
    items.forEach((x, i) => (x.paid = d.paid[i]));
    total = d.total;
    promo = { subtotal, discount: d.discount, promo: { code: found.promo.code, kind: found.promo.kind, amount: found.promo.amount } };
  }
  // The vendor whose link brought this guest. An old or unknown link never blocks a booking.
  const vendor = await loadVendor(clean(b.vendor, 40));

  const methods = await payMethods();
  const method = total === 0 ? "free" : methods.includes(b.method) ? b.method : methods[0];
  if (!method) return json({ error: "Online payments aren't switched on yet. Please contact us to reserve." }, 503);
  const zelle = method === "zelle" ? await loadZelle() : null;
  const id = "HWC-" + crypto.randomBytes(3).toString("hex").toUpperCase();
  const reg = { id, key: newKey(), event: ev.slug, event_title: ev.title, event_date: ev.date,
    contact: { name: lead.name, email: lead.email, phone: lead.phone }, attendees, total, ...promo,
    ...(vendor?.on ? { vendor: { slug: vendor.slug, name: vendor.name } } : {}),
    referral, newsletter: b.newsletter !== false, sms_ok: !!b.sms_ok,
    payment_method: method, ...(zelle ? { hold_hours: zelle.hold_hours } : {}),
    status: zelle ? "pending_zelle" : total > 0 ? "pending_payment" : "pending", created_at: new Date().toISOString() };
  await saveReg(reg);

  const site = process.env.URL || "http://localhost:8888";
  if (total === 0) {
    await finalize(ev.slug, id);
    return json({ ok: true, redirect: confirmedPath(reg) });
  }
  if (zelle) {
    const msg = zelleEmail(reg, ev, zelle);
    const sent = await Promise.allSettled([
      sendEmail({ to: lead.email, subject: `Send your Zelle payment: ${ev.title}`, html: msg.html, text: msg.text }),
      sendEmail({ to: process.env.NOTIFY_EMAIL || settings().email, subject: `Zelle payment to watch for: ${lead.name} (${id})`, html: zelleAdminEmail(reg, ev), replyTo: lead.email }),
    ]);
    sent.forEach((r) => r.status === "rejected" && console.error("[notify error]", r.reason));
    return json({ ok: true, redirect: "/book/zelle/?" + bookingQuery(reg) });
  }

  const stripe = new Stripe(process.env.STRIPE_SECRET_KEY);
  const grouped = {};
  for (const x of items) {
    const name = x.pass || x.name, cents = Math.round((x.paid ?? x.price) * 100);
    if (cents > 0) (grouped[`${x.pass ? "pass" : "add-on"}|${name}|${cents}`] ||= { name, cents, qty: 0 }).qty++;
  }
  const session = await stripe.checkout.sessions.create({
    mode: "payment",
    customer_email: lead.email,
    client_reference_id: id,
    metadata: { registration_id: id, event: ev.slug },
    payment_intent_data: { metadata: { registration_id: id, event: ev.slug }, description: `${ev.title} (${id})` },
    line_items: Object.values(grouped).map((g) => ({
      quantity: g.qty,
      price_data: { currency: "usd", unit_amount: g.cents, product_data: { name: `${ev.title}: ${g.name}${promo ? ` (code ${promo.promo.code})` : ""}` } },
    })),
    success_url: site + confirmedPath(reg),
    cancel_url: `${site}/book/?event=${ev.slug}&canceled=1`,
    expires_at: Math.floor(Date.now() / 1000) + 60 * 60,
  });
  return json({ ok: true, url: session.url });
};

export const config = { path: "/api/register" };

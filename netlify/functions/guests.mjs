// POST /api/guests {action, ...}  ->  everything behind the dashboard's Guests page. Needs a dashboard login.
//   list: every booking and vendor        check-in: a guest or vendor arrived (or undo)
//   resend: the confirmation email        cancel: a booking, which frees its spots
//   approve / decline: a paid booking with a vendor ticket
//   save-vendor / delete-vendor
// This page is where changes are made. Each one is copied to the Google Sheet, never the other way around.
import { events, findEvent, personPaid, todayLA, json } from "./lib/data.mjs";
import { availability, finalize, holds, listRegs, loadReg, saveReg } from "./lib/registrations.mjs";
import { dashboardUser } from "./lib/auth.mjs";
import { confirmationEmail, declineEmail, sendEmail, toSheet } from "./lib/notify.mjs";
import { deleteVendor, guestKey, listCheckins, listVendors, loadVendor, newVendor, saveVendor, setCheckin, STATUSES, vendorKey, vendorRow } from "./lib/guests.mjs";
import { bookingExtras, declineText, isVendor, loadExtras, withAddress } from "./lib/event-emails.mjs";
import { refundCard } from "./lib/refunds.mjs";
import { newKey } from "./lib/links.mjs";

const reply = (body, status = 200) => { const r = json(body, status); r.headers.set("cache-control", "no-store"); return r; };
const clean = (v, n) => String(v ?? "").trim().slice(0, n);
const emailOk = (e) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e);

async function list() {
  const [regs, vendors, arrived] = await Promise.all([listRegs(), listVendors(), listCheckins()]);
  const today = todayLA(), evs = events().filter((e) => !e.draft);
  // An event that was deleted or hidden still shows if people booked it
  for (const r of regs) if (!evs.some((e) => e.slug === r.event)) evs.push({ slug: r.event, title: r.event_title, date: r.event_date, passes: [], capacity: 0, gone: true });
  const words = {}; // what a declined vendor would be told, for events with someone waiting
  for (const r of regs) if (r.status === "pending_approval") words[r.event] ||= await loadExtras(r.event);
  const seen = regs.filter((r) => holds(r) || r.status === "canceled").sort((a, b) => a.created_at.localeCompare(b.created_at));
  return reply({
    today, statuses: STATUSES,
    events: await Promise.all(evs.map(async (e) => ({ slug: e.slug, title: e.title, date: e.date, past: e.date < today,
      left: e.gone ? null : (await availability(e, regs)).event_left, passes: e.passes.map((p) => p.name) }))),
    bookings: seen.map((r) => ({
      id: r.id, event: r.event, status: r.status === "confirmed" || r.status === "canceled" ? r.status : r.status === "pending_approval" ? "approval" : "unpaid", method: r.payment_method, total: r.total,
      name: r.contact.name, email: r.contact.email, phone: r.contact.phone, referral: r.referral || "", vendor: r.vendor?.name || "", promo: r.promo?.code || "",
      created_at: r.created_at, not_emailed: r.status === "confirmed" && !!r.key && !r.emailed_at,
      ...(r.status === "pending_approval" ? { decline_text: declineText(r, words[r.event]) } : {}), ...(r.declined ? { declined: true, refunded: !!r.refund } : {}),
      people: r.attendees.map((a, i) => ({ name: a.name, pass: a.pass, addons: (a.addons || []).map((x) => x.name), vendor: isVendor(a, evs.find((e) => e.slug === r.event)), type: a.type || "adult", dob: a.dob, phone: a.phone || "", email: a.email || "", paid: personPaid(a), in: arrived.has(guestKey(r.event, r.id, i)) })),
    })),
    vendors: vendors.sort((a, b) => (a.business || a.name).localeCompare(b.business || b.name)).map((v) => ({ ...v, in: (v.events || []).filter((e) => arrived.has(vendorKey(e, v.id))) })),
  });
}

export default async (req, context) => {
  if (req.method !== "POST") return reply({ error: "Method not allowed" }, 405);
  const user = await dashboardUser(req);
  if (!user) return reply({ error: "Please log in to the dashboard again." }, 401);
  const b = (await req.json().catch(() => null)) || {};
  // The sheet can take a few seconds, so it's updated after answering: nobody waits at the door.
  const sheet = async (kind, payload) => {
    const job = toSheet(kind, payload).catch((err) => console.error("[sheet failed]", err));
    if (context?.waitUntil) context.waitUntil(job); else await job;
  };
  if (b.action === "list") return list();

  if (b.action === "save-vendor" || b.action === "delete-vendor" || (b.action === "check-in" && b.vendor)) {
    const old = b.vendor ? await loadVendor(clean(b.vendor, 16)) : null;
    if (b.vendor && !old) return reply({ error: "That vendor could not be found." }, 404);
    if (b.action === "check-in") {
      if (!(old.events || []).includes(b.event)) return reply({ error: "Add this vendor to the event first." }, 400);
      await setCheckin(vendorKey(b.event, old.id), b.on === true, user.email);
      return reply({ ok: true });
    }
    if (b.action === "delete-vendor") {
      if (!old) return reply({ error: "That vendor could not be found." }, 404);
      await deleteVendor(old.id);
      return reply({ ok: true });
    }
    const d = b.details || {}, fresh = newVendor({ ...d, partner_type: d.type, event: old?.interest, message: old?.message });
    if (!fresh.business && !fresh.name) return reply({ error: "Enter the vendor's name or business name." }, 400);
    if (fresh.email && !emailOk(fresh.email)) return reply({ error: "Check the vendor's email address." }, 400);
    if (!STATUSES.includes(b.status)) return reply({ error: "Choose a status." }, 400);
    const known = new Set([...events().map((e) => e.slug), ...(old?.events || [])]);
    const v = { ...fresh, id: old?.id || fresh.id, created_at: old?.created_at || fresh.created_at, status: b.status, notes: clean(d.notes, 2000),
      events: [...new Set(Array.isArray(b.events) ? b.events.map(String) : [])].filter((e) => known.has(e)), updated_by: user.email };
    await saveVendor(v);
    if (!old) await sheet("vendor", { row: vendorRow(v) });
    else if (old.status !== v.status) await sheet("vendor-update", { email: old.email, business: old.business, name: old.name, status: v.status });
    return reply({ ok: true, id: v.id });
  }

  const event = clean(b.event, 120);
  const reg = /^[a-z0-9][a-z0-9-]*$/i.test(event) && /^HWC-[A-F0-9]{6}$/.test(b.id || "") ? await loadReg(event, b.id) : null;
  if (!reg) return reply({ error: "That booking could not be found." }, 404);
  if (b.action === "approve" || b.action === "decline") {
    if (reg.status !== "pending_approval") return reply({ error: "This booking was already handled. Refresh the page to see it." }, 409);
    if (b.action === "decline") {
      const words = clean(b.message, 6000), card = reg.total > 0 && reg.payment_method === "card";
      if (!words) return reply({ error: "Write the email they'll get first." }, 400);
      // The refund goes first, so nobody is told about one that didn't happen.
      if (card) {
        try { reg.refund = await refundCard(reg); }
        catch (err) { console.error("[refund failed]", reg.id, err); return reply({ error: "The refund didn't go through, so nothing was changed and no email was sent. Try again. If it keeps failing, refund them in Stripe, then decline here." }, 502); }
      }
      await saveReg(Object.assign(reg, { status: "canceled", declined: true, canceled_at: new Date().toISOString(), canceled_by: user.email }));
      const ev = findEvent(reg.event) || { title: reg.event_title, date: reg.event_date }, msg = declineEmail(reg, ev, words);
      const emailed = await sendEmail({ to: reg.contact.email, subject: `About your vendor booking: ${ev.title}`, html: msg.html, text: msg.text })
        .catch((err) => { console.error("[decline email failed]", reg.id, err); return false; });
      return reply({ ok: true, emailed, refunded: card });
    }
    if (!findEvent(reg.event)) return reply({ error: "This event is hidden or was removed from the website, so its confirmation can't be sent." }, 409);
    const done = await finalize(reg.event, reg.id, { approved_by: user.email, approved_at: new Date().toISOString() });
    return reply({ ok: true, emailed: !!done.emailed_at });
  }
  if (reg.status !== "confirmed") return reply({ error: reg.status === "pending_approval" ? "Approve this vendor first." : reg.status === "canceled" ? "This booking was canceled." : "This booking isn't paid yet." }, 409);
  const update = { event: reg.event_title, event_date: reg.event_date, confirmation: reg.id };

  if (b.action === "check-in") {
    const a = Number.isInteger(b.index) ? reg.attendees[b.index] : null;
    if (!a) return reply({ error: "That guest could not be found." }, 404);
    await setCheckin(guestKey(reg.event, reg.id, b.index), b.on === true, user.email);
    await sheet("guest-update", { ...update, name: a.name, checked_in: b.on === true });
    return reply({ ok: true });
  }
  if (b.action === "resend") {
    const to = clean(b.email, 160).toLowerCase(), ev = findEvent(reg.event);
    if (!emailOk(to)) return reply({ error: "Enter a full email address." }, 400);
    if (!ev) return reply({ error: "This event isn't on the website anymore, so its details can't be sent." }, 409);
    reg.contact.email = to; if (reg.attendees[0]) reg.attendees[0].email = to; reg.key ||= newKey();
    const msg = confirmationEmail(reg, await withAddress(ev), await bookingExtras(reg, ev));
    let sent = false;
    try { sent = await sendEmail({ to, subject: `You're booked: ${ev.title}`, html: msg.html, text: msg.text }); }
    catch (err) { console.error("[resend failed]", reg.id, err); return reply({ error: "The email didn't send. Check the address and try again." }, 502); }
    if (!sent) return reply({ error: "Your website can't send emails yet. Ask Built by Yoma to finish the email setup." }, 503);
    reg.emailed_at = new Date().toISOString(); await saveReg(reg);
    return reply({ ok: true });
  }
  if (b.action === "cancel") {
    await saveReg(Object.assign(reg, { status: "canceled", canceled_at: new Date().toISOString(), canceled_by: user.email }));
    await sheet("guest-update", { ...update, canceled: true });
    return reply({ ok: true });
  }
  return reply({ error: "Unknown action" }, 400);
};

export const config = { path: "/api/guests" };

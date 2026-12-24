// POST /api/event-emails {action, ...}  ->  everything behind the dashboard's Ticket emails page. Needs a dashboard login.
//   list: upcoming events, their tickets and what's saved for each   save: one event   preview: the email as a guest would get it
import { events, todayLA, json } from "./lib/data.mjs";
import { dashboardUser } from "./lib/auth.mjs";
import { DECLINE, addressOf, declineText, extrasFor, keepAddress, loadExtras, saveExtras } from "./lib/event-emails.mjs";
import { confirmationEmail, declineEmail } from "./lib/notify.mjs";

const reply = (body, status = 200) => { const r = json(body, status); r.headers.set("cache-control", "no-store"); return r; };
const clean = (v, n) => String(v ?? "").trim().slice(0, n);
// Hidden events are included, so the emails can be ready before tickets go on sale.
const upcoming = () => events().filter((e) => e.date >= todayLA()).sort((a, b) => a.date.localeCompare(b.date));

async function list() {
  return reply({ events: await Promise.all(upcoming().map(async (e) => {
    await keepAddress(e);
    const x = await loadExtras(e.slug), { attendee_message, vendor_message, vendor_chat, decline_message, decline_refund } = x;
    return { slug: e.slug, title: e.title, date: e.date, draft: e.draft, location: e.location, address: addressOf(e, x), attendee_message, vendor_message, vendor_chat, decline_message, decline_refund,
      passes: e.passes.map((p) => ({ name: p.name, vendor: p.vendor === true })) };
  })) });
}

export default async (req) => {
  if (req.method !== "POST") return reply({ error: "Method not allowed" }, 405);
  const user = await dashboardUser(req);
  if (!user) return reply({ error: "Please log in to the dashboard again." }, 401);
  const b = (await req.json().catch(() => null)) || {};
  if (b.action === "list") return list();

  const ev = upcoming().find((e) => e.slug === b.event);
  if (!ev) return reply({ error: "That event could not be found." }, 404);
  // A page left open from before addresses were kept here doesn't send one, so the saved one stays.
  const address = b.address === undefined ? addressOf(ev, await loadExtras(ev.slug)) : clean(b.address, 300);
  const x = { address, attendee_message: clean(b.attendee_message, 3000), vendor_message: clean(b.vendor_message, 3000), vendor_chat: clean(b.vendor_chat, 500),
    decline_message: clean(b.decline_message, 3000) || DECLINE.decline_message, decline_refund: clean(b.decline_refund, 3000) || DECLINE.decline_refund };
  if (x.vendor_chat && !/^https:\/\/[^\s/]+\.[^\s]+$/i.test(x.vendor_chat)) return reply({ error: "Paste the full group chat invite link, starting with https://" }, 400);

  if (b.action === "save") {
    await saveExtras(ev.slug, { ...x, updated_by: user.email, updated_at: new Date().toISOString() });
    return reply({ ok: true });
  }
  if (b.action === "preview") {
    const vendor = b.kind !== "attendee", pass = ev.passes.find((p) => p.vendor === vendor) || { name: vendor ? "Vendor ticket" : "Attendee ticket", price: 0 };
    const reg = { id: "HWC-SAMPLE", event: ev.slug, contact: { name: "Sample Guest" }, total: pass.price, attendees: [{ name: "Sample Guest", pass: pass.name, price: pass.price, vendor }] };
    if (b.kind === "decline") { reg.total ||= 35; return reply({ html: declineEmail(reg, ev, declineText(reg, x)).html }); }
    return reply({ html: confirmationEmail(reg, { ...ev, address }, extrasFor(reg, ev, x)).html });
  }
  return reply({ error: "Unknown action" }, 400);
};

export const config = { path: "/api/event-emails" };

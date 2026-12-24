// POST /api/promos {action, ...}  ->  everything behind the dashboard's Promos page. Needs a dashboard login.
//   list: codes, vendors and the bookings each one brought in
//   save-code / delete-code / save-vendor / delete-vendor
import { events, findEvent, settings, todayLA, json } from "./lib/data.mjs";
import { holds, listRegs, settled } from "./lib/registrations.mjs";
import { dashboardUser } from "./lib/auth.mjs";
import { cleanCode, codeOk, deleteCode, deleteVendor, listCodes, listVendors, loadCode, loadVendor, saveCode, saveVendor } from "./lib/promos.mjs";

const reply = (body, status = 200) => { const r = json(body, status); r.headers.set("cache-control", "no-store"); return r; };
const clean = (v, n) => String(v ?? "").trim().slice(0, n);
const newest = (a, b) => b.created_at.localeCompare(a.created_at);
const sum = (regs, f) => Math.round(regs.reduce((s, r) => s + f(r), 0) * 100) / 100;

// Paid and free bookings are the ones that count, vendors waiting for approval included; unpaid holds are shown apart.
function results(regs) {
  const live = regs.filter(holds), done = live.filter(settled);
  return { bookings: done.length, people: sum(done, (r) => r.attendees.length), sales: sum(done, (r) => r.total), discount: sum(done, (r) => r.discount || 0), waiting: live.length - done.length };
}

async function list() {
  const [codes, vendors, regs] = await Promise.all([listCodes(), listVendors(), listRegs()]);
  const today = todayLA();
  return reply({
    site: settings().url,
    events: events().filter((e) => !e.draft && e.date >= today).sort((a, b) => a.date.localeCompare(b.date)).map((e) => ({ slug: e.slug, title: e.title, date: e.date })),
    codes: codes.sort(newest).map((c) => {
      const mine = regs.filter((r) => r.promo?.code === c.code);
      return { ...c, event_title: c.event ? events().find((e) => e.slug === c.event)?.title || c.event : "", expired: !!c.expires && c.expires < today,
        full: !!c.max_uses && mine.filter(holds).length >= c.max_uses, ...results(mine) };
    }),
    vendors: vendors.sort((a, b) => a.name.localeCompare(b.name)).map((v) => {
      const mine = regs.filter((r) => r.vendor?.slug === v.slug);
      return { ...v, ...results(mine), list: mine.filter(holds).sort(newest).map((r) => ({
        id: r.id, name: r.contact.name, event: r.event, event_date: r.event_date, event_title: r.event_title, people: r.attendees.length, total: r.total, paid: settled(r) })) };
    }),
  });
}

async function putCode(b, user) {
  const code = cleanCode(b.code), old = await loadCode(code);
  const c = { code, kind: b.kind === "dollar" ? "dollar" : "percent", amount: Math.round(Number(b.amount) * 100) / 100, event: clean(b.event, 120),
    expires: clean(b.expires, 10), max_uses: b.max_uses ? Number(b.max_uses) : 0, on: b.on !== false };
  if (!codeOk(code)) return reply({ error: "Use 3 to 20 letters and numbers for the code, like SPRING20." }, 400);
  if (old && !b.edit) return reply({ error: `${code} already exists. Edit it in the list, or choose another code.` }, 409);
  if (!old && b.edit) return reply({ error: "That code could not be found." }, 404);
  if (!(c.amount > 0) || (c.kind === "percent" && c.amount > 100)) return reply({ error: c.kind === "percent" ? "Enter a percentage from 1 to 100." : "Enter how many dollars to take off." }, 400);
  if (c.event && !findEvent(c.event)) return reply({ error: "That event could not be found." }, 400);
  if (c.expires && !/^\d{4}-\d{2}-\d{2}$/.test(c.expires)) return reply({ error: "Enter the last day as a full date." }, 400);
  if (!Number.isInteger(c.max_uses) || c.max_uses < 0) return reply({ error: "Enter a whole number of bookings, or leave the limit empty." }, 400);
  await saveCode({ ...c, created_at: old?.created_at || new Date().toISOString(), updated_by: user.email });
  return reply({ ok: true });
}

async function putVendor(b, user) {
  const name = clean(b.name, 80), code = cleanCode(b.code), old = b.slug ? await loadVendor(clean(b.slug, 40)) : null;
  if (!name) return reply({ error: "Enter the vendor's business name." }, 400);
  if (b.slug && !old) return reply({ error: "That vendor could not be found." }, 404);
  if (code && !(await loadCode(code))) return reply({ error: "That promo code could not be found." }, 400);
  let slug = old?.slug;
  if (!slug) {
    const base = name.normalize("NFKD").replace(/[\u0300-\u036f'’]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").slice(0, 34).replace(/^-+|-+$/g, "") || "vendor";
    // Old bookings keep their vendor, so a removed vendor's link is never handed to someone else.
    const taken = new Set([...(await listVendors()).map((v) => v.slug), ...(await listRegs()).map((r) => r.vendor?.slug)]);
    for (let n = 1; !slug; n++) { const s = n === 1 ? base : `${base}-${n}`; if (!taken.has(s)) slug = s; }
  }
  await saveVendor({ slug, name, code, on: b.on !== false, created_at: old?.created_at || new Date().toISOString(), updated_by: user.email });
  return reply({ ok: true, slug });
}

// Anything that already has bookings can be turned off but not deleted, so the results stay.
async function remove(b) {
  const isCode = b.action === "delete-code", item = isCode ? await loadCode(cleanCode(b.code)) : await loadVendor(clean(b.slug, 40));
  if (!item) return reply({ error: "That was already deleted." }, 404);
  if ((await listRegs()).some((r) => (isCode ? r.promo?.code === item.code : r.vendor?.slug === item.slug)))
    return reply({ error: "This one has bookings, so it can't be deleted. Turn it off instead." }, 409);
  const user = isCode && (await listVendors()).find((v) => v.code === item.code);
  if (user) return reply({ error: `${user.name}'s link uses this code. Change that link first.` }, 409);
  await (isCode ? deleteCode(item.code) : deleteVendor(item.slug));
  return reply({ ok: true });
}

export default async (req) => {
  if (req.method !== "POST") return reply({ error: "Method not allowed" }, 405);
  const user = await dashboardUser(req);
  if (!user) return reply({ error: "Please log in to the dashboard again." }, 401);
  const b = (await req.json().catch(() => null)) || {};
  if (b.action === "list") return list();
  if (b.action === "save-code") return putCode(b, user);
  if (b.action === "save-vendor") return putVendor(b, user);
  if (b.action === "delete-code" || b.action === "delete-vendor") return remove(b);
  return reply({ error: "Unknown action" }, 400);
};

export const config = { path: "/api/promos" };

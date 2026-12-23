// Promo codes and vendor links. Rachelle runs both from the dashboard's Promos page (/admin/promos/).
// They're kept in Netlify Blobs, not in the code, because the repository is public.
import { getStore } from "@netlify/blobs";
import { todayLA } from "./data.mjs";
import { holds, listRegs } from "./registrations.mjs";

const store = () => getStore({ name: "promos", consistency: "strong" });
const all = async (prefix) => {
  const s = store(), { blobs } = await s.list({ prefix });
  return (await Promise.all(blobs.map((b) => s.get(b.key, { type: "json" })))).filter(Boolean);
};

export const cleanCode = (v) => String(v ?? "").toUpperCase().replace(/\s+/g, "").slice(0, 30);
export const codeOk = (c) => /^[A-Z0-9][A-Z0-9-]{2,19}$/.test(c);
export const slugOk = (s) => /^[a-z0-9][a-z0-9-]{0,39}$/.test(s);

export const listCodes = () => all("code/");
export const loadCode = async (code) => (codeOk(code) ? store().get("code/" + code, { type: "json" }) : null);
export const saveCode = (c) => store().setJSON("code/" + c.code, c);
export const deleteCode = (code) => store().delete("code/" + code);

export const listVendors = () => all("vendor/");
export const loadVendor = async (slug) => (slugOk(slug) ? store().get("vendor/" + slug, { type: "json" }) : null);
export const saveVendor = (v) => store().setJSON("vendor/" + v.slug, v);
export const deleteVendor = (slug) => store().delete("vendor/" + slug);

// Whether a guest can use this code for this event right now: { promo } or { error }.
export async function checkCode(raw, ev) {
  const promo = await loadCode(cleanCode(raw));
  if (!promo || !promo.on) return { error: "That promo code isn't valid. Check the spelling and try again." };
  if (promo.expires && promo.expires < todayLA()) return { error: "That promo code has expired." };
  if (promo.event && promo.event !== ev.slug) return { error: "That promo code is for a different event." };
  if (promo.max_uses) {
    const used = (await listRegs()).filter((r) => r.promo?.code === promo.code && holds(r)).length;
    if (used >= promo.max_uses) return { error: "That promo code has been fully used." };
  }
  return { promo };
}

// Works in cents. Returns what each person pays; the discount is spread across the passes so the parts always add up.
// The booking form (src/book/index.njk) uses the same rule to show the total.
export function applyDiscount(prices, promo) {
  const cents = prices.map((p) => Math.round(p * 100)), subtotal = cents.reduce((s, c) => s + c, 0);
  let off = promo.kind === "percent" ? Math.round((subtotal * promo.amount) / 100) : Math.min(subtotal, Math.round(promo.amount * 100));
  if (subtotal - off < 50) off = subtotal; // cards can't be charged under 50 cents
  let done = 0, seen = 0;
  const paid = cents.map((c) => {
    seen += c;
    const share = subtotal ? Math.round((off * seen) / subtotal) - done : 0;
    done += share;
    return (c - share) / 100;
  });
  return { paid, subtotal: subtotal / 100, discount: off / 100, total: (subtotal - off) / 100 };
}

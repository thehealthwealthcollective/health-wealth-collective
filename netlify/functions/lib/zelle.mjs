// Zelle: a manual way to pay until (or alongside) card payments.
// Rachelle turns it on and enters her details on the dashboard's Payments page (/admin/payments/).
// They're kept in Netlify Blobs, not in the code, because the repository is public.
import { getStore } from "@netlify/blobs";
import { settings } from "./data.mjs";
import { bookingQuery } from "./links.mjs";

const store = () => getStore({ name: "payment-settings", consistency: "strong" });
// card: she switches this on once her Stripe account is activated, because the key alone doesn't mean it can take payments.
const DEFAULTS = { card: false, on: false, name: "", contact: "", hold_hours: 24 };

export const loadZelle = async () => ({ ...DEFAULTS, ...(await store().get("zelle", { type: "json" })) });
export const saveZelle = (z) => store().setJSON("zelle", z);
export const zelleReady = (z) => !!(z.name && z.contact);

// Ways to pay offered on the booking form right now.
export async function payMethods() {
  const z = await loadZelle();
  return [z.card && process.env.STRIPE_SECRET_KEY && "card", z.on && zelleReady(z) && "zelle"].filter(Boolean);
}

export const holdUntil = (reg) => new Date(Date.parse(reg.created_at) + (reg.hold_hours || DEFAULTS.hold_hours) * 3600e3);
export const prettyDeadline = (reg) =>
  holdUntil(reg).toLocaleString("en-US", { timeZone: "America/Los_Angeles", weekday: "long", month: "long", day: "numeric", hour: "numeric", minute: "2-digit" }) + " Pacific";

export const payPageUrl = (reg) => settings().url + "/book/zelle/?" + bookingQuery(reg);

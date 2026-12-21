// Zelle: a manual way to pay until (or alongside) card payments.
// Switched on only when ZELLE_NAME, ZELLE_CONTACT and ADMIN_KEY are all set in Netlify.
import crypto from "node:crypto";
import { settings } from "./data.mjs";

const env = (k) => (process.env[k] || "").trim();

export const zelleHours = () => { const n = Number(env("ZELLE_HOLD_HOURS")); return n > 0 ? n : 24; };
export const zelleOn = () => !!(env("ZELLE_NAME") && env("ZELLE_CONTACT") && env("ADMIN_KEY"));
export const zelleDetails = () => ({ name: env("ZELLE_NAME"), contact: env("ZELLE_CONTACT") });
export const cardOn = () => !!env("STRIPE_SECRET_KEY");

// Ways to pay offered on the booking form right now.
export const payMethods = () => [cardOn() && "card", zelleOn() && "zelle"].filter(Boolean);

export const holdUntil = (reg) => new Date(Date.parse(reg.created_at) + (reg.hold_hours || zelleHours()) * 3600e3);
export const prettyDeadline = (reg) =>
  holdUntil(reg).toLocaleString("en-US", { timeZone: "America/Los_Angeles", weekday: "long", month: "long", day: "numeric", hour: "numeric", minute: "2-digit" }) + " Pacific";

export const payPageUrl = (reg) => `${settings().url}/book/zelle/?event=${encodeURIComponent(reg.event)}&id=${reg.id}`;

// Compares hashes so neither the length nor the content of the key leaks through timing.
export function keyOk(given) {
  const real = env("ADMIN_KEY");
  if (!real) return false;
  const h = (s) => crypto.createHash("sha256").update(String(s ?? "")).digest();
  return crypto.timingSafeEqual(h(given), h(real));
}

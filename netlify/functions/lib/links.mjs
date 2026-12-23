// Private links to one booking. The key is random and only the guest gets it (after booking and by email),
// so the page can safely show their name and the full address.
import crypto from "node:crypto";
import { settings } from "./data.mjs";

export const newKey = () => crypto.randomBytes(16).toString("hex");
export const keyOk = (reg, key) => {
  const a = Buffer.from(String(reg?.key || "")), b = Buffer.from(String(key || ""));
  return a.length === 32 && a.length === b.length && crypto.timingSafeEqual(a, b);
};
export const bookingQuery = (reg) => new URLSearchParams({ event: reg.event, id: reg.id, ...(reg.key ? { key: reg.key } : {}) }).toString();
export const confirmedPath = (reg) => "/book/confirmed/?" + bookingQuery(reg);
// Bookings made before keys existed have no page of their own, so these are empty for them.
export const bookingUrl = (reg) => (reg.key ? settings().url + confirmedPath(reg) : "");
export const icsUrl = (reg) => (reg.key ? settings().url + "/api/calendar?" + bookingQuery(reg) : "");

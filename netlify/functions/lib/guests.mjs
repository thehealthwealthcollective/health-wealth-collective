// Who has arrived, and the vendor list, for the dashboard's Guests page (/admin/guests/).
// Each check-in is its own small entry, so two people checking guests in at once can't undo each other's.
import crypto from "node:crypto";
import { getStore } from "@netlify/blobs";

const checkins = () => getStore({ name: "checkins", consistency: "strong" });
const vendors = () => getStore({ name: "vendor-list", consistency: "strong" });

export const guestKey = (event, id, index) => `${event}/${id}/${index}`;
export const vendorKey = (event, id) => `${event}/vendor/${id}`;
export const setCheckin = (key, on, by) => (on ? checkins().setJSON(key, { at: new Date().toISOString(), by }) : checkins().delete(key));
export const listCheckins = async () => new Set((await checkins().list()).blobs.map((b) => b.key));

export const STATUSES = ["New", "Contacted", "Confirmed", "Declined"];
export const saveVendor = (v) => vendors().setJSON(v.id, v);
export const loadVendor = async (id) => (/^[a-f0-9]{16}$/.test(id) ? vendors().get(id, { type: "json" }) : null);
export const deleteVendor = (id) => vendors().delete(id);
export async function listVendors() {
  const s = vendors(), { blobs } = await s.list();
  return (await Promise.all(blobs.map((b) => s.get(b.key, { type: "json" })))).filter(Boolean);
}

// `from` is the website form's own id for an application, so the same one is never added twice.
export function newVendor(d, from) {
  const t = (v, n = 200) => String(v ?? "").trim().slice(0, n);
  return { id: from ? crypto.createHash("sha256").update(String(from)).digest("hex").slice(0, 16) : crypto.randomBytes(8).toString("hex"),
    name: t(d.name, 120), business: t(d.business, 120), phone: t(d.phone, 40), email: t(d.email, 160), type: t(d.partner_type, 40) || "Vendor",
    category: t(d.category), link: t(d.link), interest: t(d.event), message: t(d.message, 2000), status: "New", events: [], created_at: new Date().toISOString() };
}

// One vendor as a row for the Google Sheet's Vendors tab
export const vendorRow = (v) => ({ submitted_at: v.created_at, name: v.name, business: v.business, phone: v.phone, email: v.email,
  type: v.type, category: v.category, link: v.link, event: v.interest, message: v.message, status: v.status });

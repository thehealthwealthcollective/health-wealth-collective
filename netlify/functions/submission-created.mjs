// Runs automatically whenever a Netlify form is submitted:
// adds the person to the right newsletter group, and vendor applications to the vendor list (Guests page and Google Sheet).
import { subscribe, toSheet } from "./lib/notify.mjs";
import { loadVendor, newVendor, saveVendor, vendorRow } from "./lib/guests.mjs";

const GROUPS = { join: "MAILERLITE_GROUP_SUBSCRIBERS", newsletter: "MAILERLITE_GROUP_SUBSCRIBERS", vendor: "MAILERLITE_GROUP_VENDORS" };

export default async (req) => {
  const { payload } = await req.json().catch(() => ({}));
  const form = payload?.form_name, d = payload?.data || {};
  const name = d.name || [d.first_name, d.last_name].filter(Boolean).join(" ");
  const jobs = [];
  if (GROUPS[form] && d.email) jobs.push(subscribe({ email: d.email, name, phone: d.phone, group: GROUPS[form] }));
  if (form === "vendor") {
    const v = newVendor(d, payload.id);
    // Kept for the dashboard's Guests page, and copied to the sheet. A repeat of the same message is ignored.
    if (!(await loadVendor(v.id))) jobs.push(saveVendor(v), toSheet("vendor", { row: vendorRow(v) }));
  }
  const r = await Promise.allSettled(jobs);
  r.forEach((x) => x.status === "rejected" && console.error(x.reason));
  return new Response("ok");
};

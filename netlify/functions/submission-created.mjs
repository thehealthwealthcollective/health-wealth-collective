// Runs automatically whenever a Netlify form is submitted:
// adds the person to the right newsletter group, and vendor applications to the Vendors sheet.
import { subscribe, toSheet } from "./lib/notify.mjs";

const GROUPS = { join: "MAILERLITE_GROUP_SUBSCRIBERS", newsletter: "MAILERLITE_GROUP_SUBSCRIBERS", vendor: "MAILERLITE_GROUP_VENDORS" };

export const handler = async (event) => {
  const { payload } = JSON.parse(event.body || "{}");
  const form = payload?.form_name, d = payload?.data || {};
  const name = d.name || [d.first_name, d.last_name].filter(Boolean).join(" ");
  const jobs = [];
  if (GROUPS[form] && d.email) jobs.push(subscribe({ email: d.email, name, phone: d.phone, group: GROUPS[form] }));
  if (form === "vendor") jobs.push(toSheet("vendor", { row: {
    submitted_at: payload.created_at || new Date().toISOString(), name, business: d.business || "", phone: d.phone || "", email: d.email || "",
    type: d.partner_type || "", category: d.category || "", link: d.link || "", event: d.event || "", message: d.message || "",
  } }));
  const r = await Promise.allSettled(jobs);
  r.forEach((x) => x.status === "rejected" && console.error(x.reason));
  return { statusCode: 200, body: "ok" };
};

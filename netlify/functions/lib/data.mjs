import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const read = (name) => {
  for (const p of [path.join(here, "../_data", name), path.join(process.cwd(), "netlify/functions/_data", name)]) {
    if (fs.existsSync(p)) return JSON.parse(fs.readFileSync(p, "utf8"));
  }
  throw new Error("Missing data file " + name);
};
export const events = () => read("events.json").events;
export const landingPages = () => read("landing.json").pages;
export const settings = () => read("settings.json");
export const findEvent = (slug) => events().find((e) => e.slug === slug && !e.draft);

export const todayLA = () => new Date().toLocaleDateString("en-CA", { timeZone: "America/Los_Angeles" });
export const prettyDate = (iso) =>
  new Date(iso + "T12:00:00Z").toLocaleDateString("en-US", { timeZone: "UTC", weekday: "long", month: "long", day: "numeric", year: "numeric" });
export const money = (n) => (Number(n) > 0 ? "$" + Number(n).toFixed(2).replace(/\.00$/, "") : "Free");
// Add-ons that can go on this pass (the booking form has the same rule)
export const addonsFor = (ev, pass) => (pass.all_included ? [] : (ev.addons || []).filter((x) => !x.for || x.for === (pass.vendor ? "Vendor" : "Attendee")));
// One person's ticket in words, "Vendor Pass + Canvas painting", and what they paid for all of it
export const ticketName = (a) => [a.pass, ...(a.addons || []).map((x) => x.name)].join(" + ");
export const personPaid = (a) => [a, ...(a.addons || [])].reduce((s, x) => s + Math.round((x.paid ?? x.price) * 100), 0) / 100;
export const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
export const json = (body, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

// POST /api/lead  ->  saves a sign-up from a landing page (/go/...), then adds it to the newsletter list and emails a notice
import { esc, json, landingPages, settings } from "./lib/data.mjs";
import { leadId, loadLead, saveLead } from "./lib/leads.mjs";
import { sendEmail, subscribe } from "./lib/notify.mjs";

const clean = (v, n = 120) => String(v ?? "").replace(/\s+/g, " ").trim().slice(0, n);
const emailOk = (e) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e);
const phoneOk = (p) => p.replace(/\D/g, "").length >= 10;

export default async (req) => {
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);
  const b = await req.json().catch(() => null);
  if (!b) return json({ error: "Invalid request" }, 400);
  if (b.company_website) return json({ ok: true }); // bot trap

  const page = landingPages().find((p) => p.slug === b.page);
  if (!page) return json({ error: "This page is no longer taking sign-ups." }, 404);
  const name = clean(b.first_name, 80), email = clean(b.email, 160).toLowerCase(), phone = clean(b.phone, 30);
  if (!name || !emailOk(email)) return json({ error: "Please enter your first name and a valid email." }, 400);
  if ((phone || page.phone === "Required") && !phoneOk(phone)) return json({ error: "Please enter a 10-digit phone number." }, 400);

  const id = leadId(email), before = await loadLead(page.slug, id);
  const answers = (Array.isArray(b.answers) ? b.answers : []).slice(0, 12).map((a) => clean(a, 80)).filter(Boolean);
  const lead = {
    id, page: page.slug, name, email, phone: phone || before?.phone || "", answers: answers.length ? answers : before?.answers || [],
    // The first ad that brought them in keeps the credit
    ...Object.fromEntries(["source", "medium", "campaign", "content"].map((k) => [k, before ? before[k] : clean(b["utm_" + k])])),
    created_at: before?.created_at || new Date().toISOString(),
  };
  await saveLead(lead);
  if (before) return json({ ok: true });

  const s = settings(), rows = [["Name", name], ["Email", email], ["Phone", lead.phone], ["Interested in", answers.join(", ")], ["Came from", [lead.source, lead.campaign, lead.content].filter(Boolean).join(" · ")]].filter((r) => r[1]);
  const link = s.url + "/admin/leads/";
  const done = await Promise.allSettled([
    subscribe({ email, name, phone: lead.phone, group: "MAILERLITE_GROUP_SUBSCRIBERS" }),
    sendEmail({
      to: process.env.NOTIFY_EMAIL || s.email, replyTo: email, subject: `New ad lead: ${name} (${page.name})`,
      html: `<p><b>New sign-up on ${esc(page.name)}</b></p><p>${rows.map(([k, v]) => `${k}: ${esc(v)}`).join("<br>")}</p><p><a href="${esc(link)}">See all your ad leads</a></p>`,
      text: `New sign-up on ${page.name}\n\n${rows.map(([k, v]) => `${k}: ${v}`).join("\n")}\n\nAll your ad leads: ${link}`,
    }),
  ]);
  done.forEach((r) => r.status === "rejected" && console.error("[notify error]", r.reason));
  return json({ ok: true });
};

export const config = { path: "/api/lead" };

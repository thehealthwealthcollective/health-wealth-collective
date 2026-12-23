// POST /api/leads {action}  ->  the dashboard's Ad leads page. Needs a dashboard login.
//   list: landing pages and everyone who signed up   remove: delete one person
import { json, landingPages, settings } from "./lib/data.mjs";
import { dashboardUser } from "./lib/auth.mjs";
import { listLeads, removeLead } from "./lib/leads.mjs";

const reply = (body, status = 200) => { const r = json(body, status); r.headers.set("cache-control", "no-store"); return r; };

export default async (req) => {
  if (req.method !== "POST") return reply({ error: "Method not allowed" }, 405);
  if (!(await dashboardUser(req))) return reply({ error: "Please log in to the dashboard again." }, 401);
  const b = (await req.json().catch(() => null)) || {};
  if (b.action === "list") {
    return reply({ url: settings().url, pages: landingPages().map(({ slug, name }) => ({ slug, name })), leads: await listLeads() });
  }
  if (b.action === "remove") {
    if (!/^[\w-]+$/.test(b.page || "") || !/^[a-f0-9]{24}$/.test(b.id || "")) return reply({ error: "That person could not be found." }, 400);
    await removeLead(b.page, b.id);
    return reply({ ok: true });
  }
  return reply({ error: "Unknown action" }, 400);
};

export const config = { path: "/api/leads" };

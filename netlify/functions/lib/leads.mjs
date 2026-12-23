import crypto from "node:crypto";
import { getStore } from "@netlify/blobs";

// People who sign up on a landing page, stored under "<page>/<id>". The id comes from the email,
// so signing up twice on the same page updates one entry instead of adding another.
const store = () => getStore({ name: "leads", consistency: "strong" });
export const leadId = (email) => crypto.createHash("sha256").update(email).digest("hex").slice(0, 24);

export const loadLead = (page, id) => store().get(`${page}/${id}`, { type: "json" });
export const saveLead = (lead) => store().setJSON(`${lead.page}/${lead.id}`, lead);
export const removeLead = (page, id) => store().delete(`${page}/${id}`);

export async function listLeads() {
  const s = store(), out = [];
  const { blobs } = await s.list();
  for (let i = 0; i < blobs.length; i += 50)
    out.push(...(await Promise.all(blobs.slice(i, i + 50).map((b) => s.get(b.key, { type: "json" })))));
  return out.filter(Boolean).sort((a, b) => b.created_at.localeCompare(a.created_at));
}

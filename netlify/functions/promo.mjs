// GET /api/promo?event=slug&code=CODE    ->  the discount, or why the code can't be used
// GET /api/promo?event=slug&vendor=slug  ->  the discount that comes with a vendor's link, if there is one
import { findEvent, json } from "./lib/data.mjs";
import { checkCode, loadVendor } from "./lib/promos.mjs";

export default async (req) => {
  const reply = (body, status) => { const r = json(body, status); r.headers.set("cache-control", "no-store"); return r; };
  const q = new URL(req.url).searchParams, ev = findEvent(q.get("event") || "");
  if (!ev) return reply({ error: "That event could not be found." }, 404);
  let code = q.get("code");
  if (!code && q.get("vendor")) {
    const v = await loadVendor(q.get("vendor"));
    if (!v?.on || !v.code) return reply({ promo: null });
    code = v.code;
  }
  const { promo, error } = await checkCode(code, ev);
  if (error) return reply({ error }, 400);
  return reply({ promo: { code: promo.code, kind: promo.kind, amount: promo.amount } });
};

export const config = { path: "/api/promo", method: "GET" };

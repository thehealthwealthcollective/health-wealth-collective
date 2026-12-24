// GET /api/registrations?key=ADMIN_KEY&event=slug  ->  CSV guest list for check-in
import { personPaid, ticketName } from "./lib/data.mjs";
import { listRegs } from "./lib/registrations.mjs";

export default async (req) => {
  const u = new URL(req.url);
  if (!process.env.ADMIN_KEY || u.searchParams.get("key") !== process.env.ADMIN_KEY) return new Response("Not allowed", { status: 401 });
  const only = u.searchParams.get("event");
  const regs = await listRegs(only);
  const rows = [["Confirmation", "Status", "Event", "Attendee", "Adult/Child", "Date of birth", "Phone", "Email", "Pass", "Price", "Booked by", "Booker phone", "Booker email", "Heard about us", "Registered", "Promo code", "Price paid", "Vendor link"]];
  for (const r of regs) {
    if (r.status === "expired" || r.status === "canceled") continue;
    for (const a of r.attendees) rows.push([r.id, r.status, r.event_title, a.name, a.type || "adult", a.dob, a.phone || "", a.email || "", ticketName(a), Math.round([a, ...(a.addons || [])].reduce((s, x) => s + x.price * 100, 0)) / 100, r.contact.name, r.contact.phone, r.contact.email, r.referral, r.created_at, r.promo?.code || "", personPaid(a), r.vendor?.name || ""]);
  }
  const cell = (c) => { let v = String(c ?? ""); if (/^[=+\-@]/.test(v)) v = "'" + v; return `"${v.replace(/"/g, '""')}"`; };
  const csv = rows.map((r) => r.map(cell).join(",")).join("\n");
  return new Response(csv, { headers: { "content-type": "text/csv", "content-disposition": `attachment; filename="registrations${only ? "-" + only : ""}.csv"` } });
};

export const config = { path: "/api/registrations" };

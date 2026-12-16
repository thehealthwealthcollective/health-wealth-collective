// Stripe calls this after checkout. Paid: confirm and send everything. Expired: release the held spots.
import Stripe from "stripe";
import { finalize, loadReg, saveReg } from "./lib/registrations.mjs";

export default async (req) => {
  const stripe = new Stripe(process.env.STRIPE_SECRET_KEY);
  const body = await req.text();
  let event;
  try {
    event = stripe.webhooks.constructEvent(body, req.headers.get("stripe-signature"), process.env.STRIPE_WEBHOOK_SECRET);
  } catch {
    return new Response("Bad signature", { status: 400 });
  }
  const s = event.data.object;
  const id = s.metadata?.registration_id, ev = s.metadata?.event;
  if (id && ev) {
    if (["checkout.session.completed", "checkout.session.async_payment_succeeded"].includes(event.type) && s.payment_status === "paid") {
      await finalize(ev, id, { amount_paid: s.amount_total / 100, stripe_session: s.id, payment_intent: s.payment_intent });
    } else if (event.type === "checkout.session.expired") {
      const reg = await loadReg(ev, id);
      if (reg && reg.status === "pending_payment") { reg.status = "expired"; await saveReg(reg); }
    }
  }
  return new Response("ok");
};

export const config = { path: "/api/stripe-webhook" };

// Sends a card payment back in full through Stripe. Zelle can't be refunded from here: the team sends it from their bank app.
import Stripe from "stripe";

// Safe to repeat: the same booking is never refunded twice.
export async function refundCard(reg) {
  if (!process.env.STRIPE_SECRET_KEY || !reg.payment_intent) throw new Error("No card payment to refund for " + reg.id);
  const stripe = new Stripe(process.env.STRIPE_SECRET_KEY);
  try {
    const r = await stripe.refunds.create({ payment_intent: reg.payment_intent, metadata: { registration_id: reg.id } }, { idempotencyKey: "decline-" + reg.id });
    if (r.status === "failed" || r.status === "canceled") throw new Error("Stripe refund " + r.status);
    return r.id;
  } catch (err) {
    if (err.code === "charge_already_refunded") return "refunded-in-stripe"; // someone already did it in Stripe
    throw err;
  }
}

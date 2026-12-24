// What Rachelle adds to each event's emails: the full address, a message for attendees, a message for vendors, the vendor
// group chat link, and what a vendor hears if she declines them. She writes them on the dashboard's Ticket emails page (/admin/emails/).
// They're kept in Netlify Blobs, not in the code, because the repository is public.
import { getStore } from "@netlify/blobs";

const store = () => getStore({ name: "event-emails", consistency: "strong" });
const EMPTY = { attendee_message: "", vendor_message: "", vendor_chat: "" };
// Used until she writes her own. The refund part is only for vendors who paid.
export const DECLINE = {
  decline_message: "Thank you so much for wanting to be part of this event. We aren't able to offer you a vendor spot this time, but we'd love to stay in touch about future events.",
  decline_refund: "You're getting a full refund. Card refunds go back to the card you used and usually show up within 5 to 10 business days. If you paid with Zelle, we'll send it back by Zelle.",
};

export async function loadExtras(slug) {
  const x = { ...EMPTY, ...(await store().get(slug, { type: "json" })) };
  for (const k in DECLINE) x[k] ||= DECLINE[k];
  return x;
}
export const saveExtras = (slug, x) => store().setJSON(slug, x);

// The full address used to be saved in the event's own file, which is public. Until it's copied over, that one still counts.
// An address she cleared on purpose is saved as "" and stays empty.
export const addressOf = (ev, x) => x.address ?? (ev.address || "");
// Copies an address from the event's file to here, once. After that the file no longer needs it.
export async function keepAddress(ev) {
  if (!ev.address) return;
  const saved = await store().get(ev.slug, { type: "json" });
  if (saved?.address === undefined) { await saveExtras(ev.slug, { ...saved, address: ev.address }); console.log("[address moved to private storage]", ev.slug); }
}
// The event with its full address, for booked guests only. If it can't be read, they still get everything else, with the city.
export async function withAddress(ev) {
  try { return { ...ev, address: addressOf(ev, await loadExtras(ev.slug)) }; }
  catch (err) { console.error("[event address failed]", ev.slug, err); return ev; }
}

// A ticket is for a vendor when its pass is set to Vendor on the event. The booking remembers it too, in case the pass is renamed later.
export const isVendor = (a, ev) => (ev?.passes?.find((p) => p.name === a.pass) || a).vendor === true;

// Rachelle approves vendors by hand, so a booking with a vendor ticket waits for her after it's paid.
export const needsApproval = (reg, ev) => reg.attendees.some((a) => isVendor(a, ev));

// The parts that belong to this booking. One booking can hold both kinds of ticket.
export function extrasFor(reg, ev, x) {
  const vendor = reg.attendees.some((a) => isVendor(a, ev)), attendee = reg.attendees.some((a) => !isVendor(a, ev));
  return { attendee_message: attendee ? x.attendee_message : "", vendor_message: vendor ? x.vendor_message : "", vendor_chat: vendor ? x.vendor_chat : "" };
}

// The text of a decline email for this booking. She can still change it before it's sent.
export const declineText = (reg, x) => [x.decline_message, reg.total > 0 && x.decline_refund].filter(Boolean).join("\n\n");

// Same as extrasFor, read from storage. If it can't be read, the guest still gets their confirmation without the extras.
export async function bookingExtras(reg, ev) {
  try { return extrasFor(reg, ev, await loadExtras(reg.event)); }
  catch (err) { console.error("[ticket email extras failed]", reg.id, err); return EMPTY; }
}

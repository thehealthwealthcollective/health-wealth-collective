// What Rachelle adds to each event's confirmation email: a message for attendees, a message for vendors, and the vendor
// group chat link. She writes them on the dashboard's Ticket emails page (/admin/emails/).
// They're kept in Netlify Blobs, not in the code, because the repository is public.
import { getStore } from "@netlify/blobs";

const store = () => getStore({ name: "event-emails", consistency: "strong" });
const EMPTY = { attendee_message: "", vendor_message: "", vendor_chat: "" };

export const loadExtras = async (slug) => ({ ...EMPTY, ...(await store().get(slug, { type: "json" })) });
export const saveExtras = (slug, x) => store().setJSON(slug, x);

// A ticket is for a vendor when its pass is set to Vendor on the event. The booking remembers it too, in case the pass is renamed later.
export const isVendor = (a, ev) => (ev?.passes?.find((p) => p.name === a.pass) || a).vendor === true;

// The parts that belong to this booking. One booking can hold both kinds of ticket.
export function extrasFor(reg, ev, x) {
  const vendor = reg.attendees.some((a) => isVendor(a, ev)), attendee = reg.attendees.some((a) => !isVendor(a, ev));
  return { attendee_message: attendee ? x.attendee_message : "", vendor_message: vendor ? x.vendor_message : "", vendor_chat: vendor ? x.vendor_chat : "" };
}

// Same, read from storage. If it can't be read, the guest still gets their confirmation without the extras.
export async function bookingExtras(reg, ev) {
  try { return extrasFor(reg, ev, await loadExtras(reg.event)); }
  catch (err) { console.error("[ticket email extras failed]", reg.id, err); return EMPTY; }
}

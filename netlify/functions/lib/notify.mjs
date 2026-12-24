// Email (Gmail), text messages (Twilio) and newsletter list (MailerLite).
// Each service switches on only when its environment variables are set in Netlify.
import nodemailer from "nodemailer";
import { esc, money, personPaid, prettyDate, settings, ticketName } from "./data.mjs";
import { needsApproval } from "./event-emails.mjs";
import { payPageUrl, prettyDeadline } from "./zelle.mjs";
import { directionsUrl, googleCalendarUrl } from "./calendar.mjs";
import { bookingUrl, icsUrl } from "./links.mjs";

const env = (k) => process.env[k] || "";

// Outgoing email: works with Google Workspace (default) or any SMTP provider via SMTP_HOST/SMTP_PORT.
const smtpUser = () => env("SMTP_USER") || env("GMAIL_USER");
const smtpPass = () => env("SMTP_PASS") || env("GMAIL_APP_PASSWORD");
export const emailOn = () => !!(smtpUser() && smtpPass());
let transporter;
function mailer() {
  if (!emailOn()) return null;
  const port = Number(env("SMTP_PORT") || 465);
  transporter ||= nodemailer.createTransport({
    host: env("SMTP_HOST") || "smtp.gmail.com", port, secure: port === 465,
    auth: { user: smtpUser(), pass: smtpPass() },
  });
  return transporter;
}

export async function sendEmail({ to, subject, html, text, replyTo }) {
  const t = mailer();
  if (!t) { console.log("[email skipped: email sending not configured]", subject, to); return false; }
  const s = settings();
  const from = env("FROM_EMAIL") || s.email || smtpUser();
  await t.sendMail({ from: `"${s.name}" <${from}>`, to, subject, html, text, replyTo: replyTo || from });
  return true;
}

export async function sendSMS(to, body) {
  if (env("SMS_ENABLED") !== "true" || !env("TWILIO_ACCOUNT_SID") || !env("TWILIO_AUTH_TOKEN") || !env("TWILIO_FROM")) {
    console.log("[sms skipped: texting not switched on]");
    return false;
  }
  const digits = String(to).replace(/\D/g, "");
  const e164 = digits.length === 10 ? "+1" + digits : digits.length === 11 && digits[0] === "1" ? "+" + digits : null;
  if (!e164) return false;
  const res = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${env("TWILIO_ACCOUNT_SID")}/Messages.json`, {
    method: "POST",
    headers: {
      Authorization: "Basic " + Buffer.from(env("TWILIO_ACCOUNT_SID") + ":" + env("TWILIO_AUTH_TOKEN")).toString("base64"),
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: new URLSearchParams({ To: e164, From: env("TWILIO_FROM"), Body: body }),
  });
  if (!res.ok) console.error("[sms failed]", res.status, await res.text());
  return res.ok;
}

// Adds or updates a contact on a MailerLite group (newsletter list).
export async function subscribe({ email, name, phone, group }) {
  const key = env("MAILERLITE_API_KEY");
  const groupId = env(group);
  if (!key || !email) { console.log("[newsletter skipped: MailerLite not configured]"); return false; }
  const res = await fetch("https://connect.mailerlite.com/api/subscribers", {
    method: "POST",
    headers: { Authorization: "Bearer " + key, "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify({ email, fields: { name: name || "", phone: phone || "" }, ...(groupId ? { groups: [groupId] } : {}) }),
  });
  if (!res.ok) console.error("[mailerlite failed]", res.status, await res.text());
  return res.ok;
}

// ---------- Confirmation message ----------
// `x` holds what Rachelle added for these tickets (see lib/event-emails.mjs).
export function confirmationEmail(reg, ev, x = {}) {
  const s = settings(), first = reg.contact.name.split(" ")[0], page = bookingUrl(reg), ics = icsUrl(reg), map = directionsUrl(ev), google = googleCalendarUrl(reg, ev);
  const eventPage = `${s.url}/events/${ev.slug}/`;
  const f = "Helvetica,Arial,sans-serif", line = "border-bottom:1px solid #e6d9c3";
  const link = (href, label) => `<a href="${esc(href)}" style="color:#8A6A3C">${label}</a>`;
  const head = (t) => `<div style="font:600 22px Georgia,serif;padding:26px 0 8px">${t}</div>`;
  const cell = `padding:10px 0;${line}`;
  const rows = reg.attendees.map((a) => `<tr><td style="${cell}">${esc(a.name)}<br><span style="color:#6F604F;font-size:14px">${esc(a.pass)}</span></td><td style="${cell};text-align:right;vertical-align:top">${money(a.price)}</td></tr>` +
    (a.addons || []).map((x) => `<tr><td style="${cell}">+ ${esc(x.name)}<br><span style="color:#6F604F;font-size:14px">Add-on for ${esc(a.name)}</span></td><td style="${cell};text-align:right;vertical-align:top">${money(x.price)}</td></tr>`).join("")).join("");
  const know = [["What to wear", ev.dress_code], ["What to bring", ev.what_to_bring], ["When you arrive", s.confirmation_note]].filter(([, v]) => v);
  const button = (href, label) => `<a href="${esc(href)}" style="display:inline-block;background:#8A6A3C;color:#FBF6EE;text-decoration:none;padding:13px 28px;border-radius:999px;font:15px ${f}">${label}</a>`;
  const note = (t) => `<div style="font:15px/1.6 ${f}">${esc(t).replace(/\r?\n/g, "<br>")}</div>`;
  const html = `<!doctype html><html><body style="margin:0;background:#F4ECDF;font-family:${f};color:#3D3227">
<div style="display:none;max-height:0;overflow:hidden">Your spot is saved. Here's everything you need for the day.</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#F4ECDF;padding:28px 12px"><tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;background:#FBF6EE;border:1px solid #DFD0B8;border-radius:18px;padding:32px 28px">
<tr><td align="center" style="padding-bottom:18px"><img src="${esc(s.url)}/assets/img/logo-email.png" width="120" height="120" alt="${esc(s.name)}" style="display:block"></td></tr>
<tr><td align="center" style="font:600 34px/1.15 Georgia,serif;padding:4px 0 10px">You're booked, ${esc(first)}!</td></tr>
<tr><td align="center" style="font:16px/1.6 ${f};color:#6F604F;padding-bottom:24px">Thank you for showing up for yourself. We can't wait to see you. 🤍</td></tr>
<tr><td align="center" style="background:#F4ECDF;border:1px solid #DFD0B8;border-radius:14px;padding:24px 18px">
<div style="font:600 25px/1.2 Georgia,serif">${esc(ev.title)}</div>
<div style="font:16px/1.6 ${f};padding-top:10px">${esc(prettyDate(ev.date))}${ev.time ? "<br>" + esc(ev.time) : ""}${ev.address || ev.location ? "<br>" + esc(ev.address || ev.location) : ""}</div>
${map ? `<div style="font:15px ${f};padding-top:8px">${link(map, "Get directions")}</div>` : ""}
<div style="padding-top:18px">${button(page || eventPage, page ? "View your booking" : "View event details")}</div>
<div style="font:14px/1.6 ${f};color:#6F604F;padding-top:16px">Add to calendar: ${link(google, "Google")}${ics ? " or " + link(ics, "Apple and Outlook") : ""}</div>
</td></tr>
${x.attendee_message ? `<tr><td>${head("A note for you")}${note(x.attendee_message)}</td></tr>` : ""}
${x.vendor_message || x.vendor_chat ? `<tr><td>${head("For our vendors")}${x.vendor_message ? note(x.vendor_message) : ""}${x.vendor_chat ? `<div style="padding-top:14px">${button(x.vendor_chat, "Join the vendor group chat")}</div>` : ""}</td></tr>` : ""}
<tr><td>${head("Your passes")}<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="font:15px/1.5 ${f}">${rows}
${reg.promo ? `<tr><td style="padding:10px 0 0">Promo code ${esc(reg.promo.code)}</td><td style="padding:10px 0 0;text-align:right">-${money(reg.discount)}</td></tr>` : ""}
<tr><td style="padding:10px 0 0;font-weight:bold">Total paid</td><td style="padding:10px 0 0;text-align:right;font-weight:bold">${money(reg.total)}</td></tr></table>
<div style="font:14px/1.6 ${f};color:#6F604F;padding-top:10px">Confirmation number: <b>${esc(reg.id)}</b></div></td></tr>
${know.length ? `<tr><td>${head("Good to know")}${know.map(([k, v]) => `<div style="font:15px/1.6 ${f};padding-bottom:10px"><b>${k}</b><br>${esc(v)}</div>`).join("")}</td></tr>` : ""}
${ev.includes?.length ? `<tr><td>${head("What's included")}<ul style="font:15px/1.6 ${f};padding-left:18px;margin:0">${ev.includes.map((i) => `<li style="margin:4px 0">${esc(i)}</li>`).join("")}</ul></td></tr>` : ""}
<tr><td align="center" style="padding-top:28px"><div style="border-top:1px solid #DFD0B8;padding-top:22px;font:15px/1.6 ${f}"><b>Better with your person</b><br>Know someone who'd love this? ${link(eventPage, "Send them the event")}.</div></td></tr>
<tr><td align="center" style="font:13px/1.6 ${f};color:#6F604F;padding-top:22px">Questions? Just reply to this email.<br>${esc(s.name)} · Move · Learn · Connect · Grow</td></tr>
</table></td></tr></table></body></html>`;
  const text = `You're booked, ${first}!

${ev.title}
${prettyDate(ev.date)}${ev.time ? " · " + ev.time : ""}
${ev.address || ev.location || ""}${map ? "\nDirections: " + map : ""}
${x.attendee_message ? "\n" + x.attendee_message + "\n" : ""}${x.vendor_message || x.vendor_chat ? "\nFor our vendors\n" + [x.vendor_message, x.vendor_chat && "Join the vendor group chat: " + x.vendor_chat].filter(Boolean).join("\n") + "\n" : ""}
Confirmation number: ${reg.id}
${reg.attendees.map((a) => `- ${a.name}: ${a.pass} (${money(a.price)})` + (a.addons || []).map((x) => `\n  + ${x.name} (${money(x.price)})`).join("")).join("\n")}${reg.promo ? `\nPromo code ${reg.promo.code}: -${money(reg.discount)}` : ""}
Total paid: ${money(reg.total)}
${know.map(([k, v]) => `\n${k}: ${v}`).join("")}
${ev.includes?.length ? "\nWhat's included:\n" + ev.includes.map((i) => "- " + i).join("\n") + "\n" : ""}
${page ? "Your booking: " + page + "\n" : ""}Add to Google Calendar: ${google}${ics ? "\nApple or Outlook calendar: " + ics : ""}
Know someone who'd love this? Send them the event: ${eventPage}

Questions? Reply to this email.`;
  const sms = `${s.name}: You're booked for ${ev.title} on ${prettyDate(ev.date)}${ev.time ? ", " + ev.time : ""}${ev.location ? " in " + ev.location : ""}. Confirmation #${reg.id}. Details were emailed to you. Reply STOP to opt out.`;
  return { html, text, sms };
}

// ---------- Vendor bookings: waiting for approval, and declined ----------
function vendorEmail(reg, ev, title, words, rows) {
  const s = settings(), f = "Helvetica,Arial,sans-serif", cell = "padding:8px 0;border-bottom:1px solid #e6d9c3";
  const html = `<!doctype html><html><body style="margin:0;background:#F4ECDF;font-family:${f};color:#3D3227">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#F4ECDF;padding:28px 12px"><tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;background:#FBF6EE;border:1px solid #DFD0B8;border-radius:18px;padding:32px">
<tr><td align="center" style="padding-bottom:18px"><img src="${esc(s.url)}/assets/img/logo-email.png" width="120" height="120" alt="${esc(s.name)}" style="display:block"></td></tr>
<tr><td align="center" style="font:600 30px/1.2 Georgia,serif;padding:8px 0 6px">${esc(title)}</td></tr>
<tr><td align="center" style="font:16px/1.6 ${f};color:#6F604F;padding-bottom:22px">${esc(ev.title)}<br>${esc(prettyDate(ev.date))}${ev.time ? " · " + esc(ev.time) : ""}</td></tr>
<tr><td style="font:15px/1.6 ${f}">${esc(words).replace(/\r?\n/g, "<br>")}</td></tr>
<tr><td style="padding:16px 0 0"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="font:15px ${f}">${rows.map(([k, v]) => `<tr><td style="${cell}">${esc(k)}</td><td style="${cell};text-align:right"><b>${esc(v)}</b></td></tr>`).join("")}</table></td></tr>
<tr><td align="center" style="font:13px/1.6 ${f};color:#6F604F;padding-top:22px">Questions? Just reply to this email.<br>${esc(s.name)} · Move · Learn · Connect · Grow</td></tr>
</table></td></tr></table></body></html>`;
  const text = `${title}\n\n${ev.title}\n${prettyDate(ev.date)}${ev.time ? " · " + ev.time : ""}\n\n${words}\n\n${rows.map(([k, v]) => k + ": " + v).join("\n")}\n\nQuestions? Reply to this email.`;
  return { html, text };
}

export function approvalEmail(reg, ev) {
  const words = (reg.total > 0 ? "We received your booking and payment." : "We received your booking.") +
    " Our team approves each vendor personally. Be on the lookout for your confirmation email, which we'll send as soon as you're approved.";
  return vendorEmail(reg, ev, `Thank you, ${reg.contact.name.split(" ")[0]}!`, words, [...reg.attendees.map((a) => [a.name, ticketName(a)]), ["Total paid", money(reg.total)], ["Booking number", reg.id]]);
}

export const declineEmail = (reg, ev, words) =>
  vendorEmail(reg, ev, `Hi ${reg.contact.name.split(" ")[0]}`, words, [...(reg.total > 0 ? [["Refund", money(reg.total)]] : []), ["Booking number", reg.id]]);

export function approvalAdminEmail(reg, ev) {
  const url = settings().url + "/admin/guests/";
  return `<p><b>A vendor is waiting for your approval</b></p>
<p>${esc(ev.title)} (${esc(prettyDate(ev.date))})<br>${esc(reg.contact.name)} · ${esc(reg.contact.email)} · ${esc(reg.contact.phone)}<br>${reg.attendees.map((a) => esc(a.name) + ": " + esc(ticketName(a))).join("<br>")}<br>${reg.total > 0 ? "Paid: " + money(reg.total) + (reg.payment_method === "zelle" ? " by Zelle" : " by card") : "Free booking"} · ${esc(reg.id)}</p>
<p>Approve or decline them at <a href="${esc(url)}">${esc(url)}</a>. When you approve, their confirmation email goes out right away.</p>`;
}

export function adminEmail(reg, ev) {
  const lines = reg.attendees.map((a) => `<li>${esc(a.name)} (${a.type === "child" ? "child" : "adult"}, DOB ${esc(a.dob)}${a.phone ? ", " + esc(a.phone) : ""}${a.email ? ", " + esc(a.email) : ""}): ${esc(ticketName(a))}, ${money(personPaid(a))}</li>`).join("");
  return `<p><b>New registration for ${esc(ev.title)}</b> (${esc(prettyDate(ev.date))})</p>
<p>Confirmation #${esc(reg.id)}<br>Contact: ${esc(reg.contact.name)} · ${esc(reg.contact.email)} · ${esc(reg.contact.phone)}<br>Heard about us: ${esc(reg.referral || "-")}${reg.vendor ? `<br>Vendor link: ${esc(reg.vendor.name)}` : ""}${reg.promo ? `<br>Promo code: ${esc(reg.promo.code)} (${money(reg.discount)} off ${money(reg.subtotal)})` : ""}</p>
<ul>${lines}</ul><p>Total: <b>${money(reg.total)}</b> · ${reg.total > 0 ? (reg.payment_method === "zelle" ? "Paid by Zelle" : "Paid through Stripe") : "Free registration"}</p>`;
}

// ---------- Zelle: "send your payment" (guest) and "watch for this payment" (Rachelle) ----------
export function zelleEmail(reg, ev, z) {
  const after = needsApproval(reg, ev) ? "Once it arrives, our team approves each vendor personally. Be on the lookout for your confirmation email as soon as you're approved." : "We'll email your confirmation once it arrives.";
  const s = settings(), by = prettyDeadline(reg), link = payPageUrl(reg);
  const rows = [["Amount", money(reg.total)], ["Send to", z.contact], ["Name on Zelle", z.name], ["Memo", reg.id]];
  const html = `<!doctype html><html><body style="margin:0;background:#F4ECDF;font-family:Helvetica,Arial,sans-serif;color:#3D3227">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#F4ECDF;padding:28px 12px"><tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;background:#FBF6EE;border:1px solid #DFD0B8;border-radius:18px;padding:32px">
<tr><td align="center" style="padding-bottom:18px"><img src="${esc(s.url)}/assets/img/logo-email.png" width="120" height="120" alt="${esc(s.name)}" style="display:block"></td></tr>
<tr><td align="center" style="font:600 28px Georgia,serif;padding:8px 0 6px">Send your Zelle payment</td></tr>
<tr><td align="center" style="font:16px Helvetica,Arial;color:#6F604F;padding-bottom:22px">${esc(ev.title)}<br>${esc(prettyDate(ev.date))}${ev.time ? " · " + esc(ev.time) : ""}</td></tr>
<tr><td style="font:15px/1.6 Helvetica,Arial">Hi ${esc(reg.contact.name.split(" ")[0])}, your spot is on hold but not confirmed yet. Please send your payment by <b>${esc(by)}</b>.</td></tr>
<tr><td style="padding:16px 0"><table role="presentation" width="100%" style="font:15px Helvetica,Arial">${rows.map(([k, v]) => `<tr><td style="padding:8px 0;border-bottom:1px solid #e6d9c3">${k}</td><td style="padding:8px 0;border-bottom:1px solid #e6d9c3;text-align:right"><b>${esc(v)}</b></td></tr>`).join("")}</table></td></tr>
<tr><td style="font:15px/1.6 Helvetica,Arial">Check that the name matches before you send, and include the memo so we can find your payment. ${after}</td></tr>
<tr><td align="center" style="padding-top:18px"><a href="${esc(link)}" style="display:inline-block;background:#8A6A3C;color:#FBF6EE;text-decoration:none;padding:12px 26px;border-radius:999px;font:15px Helvetica,Arial">View payment details</a></td></tr>
<tr><td align="center" style="font:13px/1.6 Helvetica,Arial;color:#6F604F;padding-top:22px">Questions? Just reply to this email.<br>${esc(s.name)} · Move · Learn · Connect · Grow</td></tr>
</table></td></tr></table></body></html>`;
  const text = `Your spot for ${ev.title} is on hold but not confirmed yet.\nPlease send your Zelle payment by ${by}.\n\n${rows.map(([k, v]) => k + ": " + v).join("\n")}\n\nCheck that the name matches before you send, and include the memo. ${after}\nPayment details: ${link}\nQuestions? Reply to this email.`;
  return { html, text };
}

export function zelleAdminEmail(reg, ev) {
  const url = settings().url + "/admin/payments/";
  return `<p><b>Zelle reservation for ${esc(ev.title)}</b>: not paid yet</p>
<p>Look for <b>${money(reg.total)}</b> with memo <b>${esc(reg.id)}</b> in your bank app.<br>From: ${esc(reg.contact.name)} · ${esc(reg.contact.email)} · ${esc(reg.contact.phone)}<br>Spots: ${reg.attendees.length}, held until ${esc(prettyDeadline(reg))}</p>
<p>Once the payment shows in your account, mark it received at <a href="${esc(url)}">${esc(url)}</a>. Only trust your bank app, not an email or screenshot saying the payment was sent.</p>`;
}

// ---------- Google Sheets (guest list + vendor list) ----------
// Posts rows to the Apps Script web app attached to her Google Sheet (see google-sheets/Code.gs).
export async function toSheet(kind, payload) {
  const url = env("SHEETS_WEBHOOK_URL");
  if (!url) { console.log("[sheet skipped: SHEETS_WEBHOOK_URL not set]", kind); return false; }
  const res = await fetch(url, {
    method: "POST", redirect: "follow",
    headers: { "Content-Type": "text/plain;charset=utf-8" },
    body: JSON.stringify({ secret: env("SHEETS_SECRET"), kind, ...payload }),
  });
  const text = await res.text();
  if (!res.ok || !/"ok":true/.test(text)) console.error("[sheet failed]", res.status, text.slice(0, 300));
  return res.ok;
}

// ---------- Day-before reminder ----------
export function reminderEmail(reg, ev) {
  const s = settings();
  const names = reg.attendees.map((a) => `<li style="margin:4px 0">${esc(a.name)}: ${esc(ticketName(a))}</li>`).join("");
  const html = `<!doctype html><html><body style="margin:0;background:#F4ECDF;font-family:Helvetica,Arial,sans-serif;color:#3D3227">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#F4ECDF;padding:28px 12px"><tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;background:#FBF6EE;border:1px solid #DFD0B8;border-radius:18px;padding:32px">
<tr><td align="center" style="padding-bottom:18px"><img src="${esc(s.url)}/assets/img/logo-email.png" width="120" height="120" alt="${esc(s.name)}" style="display:block"></td></tr>
<tr><td align="center" style="font:13px Helvetica,Arial;letter-spacing:3px;color:#8A6A3C;text-transform:uppercase">See you tomorrow</td></tr>
<tr><td align="center" style="font:600 30px Georgia,serif;padding:8px 0 6px">${esc(ev.title)}</td></tr>
<tr><td align="center" style="font:16px Helvetica,Arial;color:#6F604F;padding-bottom:22px">${esc(prettyDate(ev.date))}${ev.time ? " · " + esc(ev.time) : ""}<br>${esc(ev.address || ev.location)}</td></tr>
<tr><td style="font:15px/1.6 Helvetica,Arial">Hi ${esc(reg.contact.name.split(" ")[0])}, we're so excited to see you tomorrow! Here's a quick reminder of your booking (confirmation <b>${esc(reg.id)}</b>):<ul style="padding-left:18px">${names}</ul></td></tr>
${ev.dress_code ? `<tr><td style="font:15px/1.6 Helvetica,Arial;padding-bottom:12px"><b>Dress code:</b> ${esc(ev.dress_code)}</td></tr>` : ""}
${ev.what_to_bring ? `<tr><td style="font:15px/1.6 Helvetica,Arial;padding-bottom:12px"><b>What to bring:</b> ${esc(ev.what_to_bring)}</td></tr>` : ""}
${s.confirmation_note ? `<tr><td style="font:15px/1.6 Helvetica,Arial;padding-bottom:12px">${esc(s.confirmation_note)}</td></tr>` : ""}
<tr><td align="center" style="padding-top:14px"><a href="${esc(s.url)}/events/${esc(ev.slug)}/" style="display:inline-block;background:#8A6A3C;color:#FBF6EE;text-decoration:none;padding:12px 26px;border-radius:999px;font:15px Helvetica,Arial">Event details</a></td></tr>
<tr><td align="center" style="font:13px/1.6 Helvetica,Arial;color:#6F604F;padding-top:22px">Can't make it? Just reply to this email and let us know.<br>${esc(s.name)} · Move · Learn · Connect · Grow</td></tr>
</table></td></tr></table></body></html>`;
  const text = `See you tomorrow: ${ev.title}\n${prettyDate(ev.date)}${ev.time ? " · " + ev.time : ""}\n${ev.address || ev.location}\nConfirmation #${reg.id}\n${reg.attendees.map((a) => "- " + a.name + ": " + ticketName(a)).join("\n")}${ev.dress_code ? "\nDress code: " + ev.dress_code : ""}\nCan't make it? Reply to this email.`;
  const sms = `${s.name}: Reminder, ${ev.title} is tomorrow${ev.time ? ", " + ev.time : ""}${ev.location ? " in " + ev.location : ""}. Confirmation #${reg.id}. See you there! Reply STOP to opt out.`;
  return { html, text, sms };
}

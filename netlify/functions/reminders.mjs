// Runs every morning: emails (and texts, if switched on) everyone booked for an event happening tomorrow.
import { events, todayLA } from "./lib/data.mjs";
import { listRegs, saveReg, tomorrowLA } from "./lib/registrations.mjs";
import { sendEmail, sendSMS, reminderEmail } from "./lib/notify.mjs";
import { keepAddress, withAddress } from "./lib/event-emails.mjs";

export default async () => {
  const day = tomorrowLA();
  // Any address still in an event's public file is copied to private storage. A problem here must not stop the reminders.
  for (const e of events()) if (e.date >= todayLA()) await keepAddress(e).catch((err) => console.error("[address copy failed]", e.slug, err));
  const due = events().filter((e) => !e.draft && e.date === day);
  let sent = 0;
  for (const found of due) {
    const ev = await withAddress(found);
    for (const reg of await listRegs(ev.slug)) {
      if (reg.status !== "confirmed" || reg.reminded_at) continue;
      const msg = reminderEmail(reg, ev);
      try {
        const ok = await sendEmail({ to: reg.contact.email, subject: `See you tomorrow: ${ev.title}`, html: msg.html, text: msg.text });
        if (!ok) continue; // email not set up yet: try again on the next run
        if (reg.sms_ok) await sendSMS(reg.contact.phone, msg.sms);
        reg.reminded_at = new Date().toISOString(); await saveReg(reg); sent++;
      } catch (err) { console.error("[reminder failed]", reg.id, err); }
    }
  }
  console.log(`[reminders] ${day}: ${sent} sent`);
};

// 17:00 UTC = 9 AM Pacific in winter, 10 AM in summer
export const config = { schedule: "0 17 * * *" };

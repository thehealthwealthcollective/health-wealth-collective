// Runs every morning: emails (and texts, if switched on) everyone booked for an event happening tomorrow.
import { events } from "./lib/data.mjs";
import { listRegs, saveReg, tomorrowLA } from "./lib/registrations.mjs";
import { sendEmail, sendSMS, reminderEmail } from "./lib/notify.mjs";

export default async () => {
  const day = tomorrowLA();
  const due = events().filter((e) => !e.draft && e.date === day);
  let sent = 0;
  for (const ev of due) {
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

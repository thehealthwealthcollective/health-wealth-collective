# The Health & Wealth Collective website

Built by Yoma. A fast static site (Eleventy) with a no-code dashboard (Decap CMS) for Rachelle, plus Netlify Functions for booking, payments, confirmations, the newsletter list and the vendor hub. Hosted on Netlify.

## Tabs

| Tab | URL | What it does |
| --- | --- | --- |
| Home | `/` | Hero, pillars, upcoming events, vendors pitch, gallery strip, updates, join form |
| Events | `/events/` | Month calendar of events plus the upcoming and past lists; each event has its own page |
| Book | `/book/` | Booking form: event, name, date of birth, phone, email, pass, and extra guests. Paid passes go to Stripe checkout; free passes confirm instantly |
| Gallery | `/gallery/` | Photo albums from past events, with a lightbox |
| Updates | `/updates/` | News, recaps and blog posts |
| Vendors | `/vendors/` | Vendor list sign-up (vendors, sponsors, instructors) |
| Vendor hub | `/vendors/hub/` | Confirmed vendors enter a passcode to see load-in notes and each event's group chat link |
| About, Contact | `/about/`, `/contact/` | Founders and the general lead form |
| Discovery call | `/call/` | Embeds Calendly or Cal.com |
| Ad pages | `/go/<name>/` | Landing pages for ads, with a short sign-up form and no menu. Not linked from the site or listed in search |
| Dashboard | `/admin/` | Where Rachelle edits everything |
| Guests & vendors | `/admin/guests/` | Everyone coming to each event, their ticket, check-in, and the vendor list |
| Ticket emails | `/admin/emails/` | Each event's full address, her own message in its confirmation email, for attendees and for vendors, and the vendor group chat link |
| Promos & vendor links | `/admin/promos/` | Promo codes, vendor links and the bookings each one brought in |

## How booking works

1. A guest fills out `/book/`. The form posts to `/api/register` (`netlify/functions/register.mjs`).
2. The function checks the event and pass prices against the site's own content (prices can't be changed in the browser). It saves the registration in Netlify Blobs and opens a Stripe Checkout page.
3. After payment, Stripe calls `/api/stripe-webhook`, which confirms the registration and then:
   - emails the guest a branded confirmation with their passes, date, time, address, dress code and what to bring, sent from team@thehealthwealthcollective.com;
   - emails Rachelle a "new registration" notice;
   - texts the guest a confirmation if they opted in and texting is switched on;
   - adds the guest to the newsletter list (Attendees group) if they opted in.
4. **Live guest list (Google Sheet):** each confirmed guest is added to Rachelle's Google Sheet, on a tab per event, with a "Checked in" checkbox for the door. Adults have name, date of birth, phone and email; kids have name and date of birth. Every row also shows the pass, price and who booked. The same guests are listed together on the "All guests" tab, across every event, with birthdays and a follow-up notes column.
5. A backup CSV of everything is at `https://YOUR-SITE/api/registrations?key=ADMIN_KEY`. Add `&event=event-slug` for one event.

**Guests:** the person booking always gives full name, date of birth, phone and email. Adult guests (18+ on the event day) need the same. Children only need full name and date of birth. Everyone booking also answers "Who referred you, or how did you hear about us?"; the newsletter and text checkboxes stay optional. The form switches automatically from the date of birth, and the server enforces the same rule.

**Sold-out limits:** in the dashboard, each event has an optional "Total spots" and each pass an optional "Spots for this pass". The booking page and event page show "Only N left" and "Sold out" live. An unpaid checkout holds its spots for about an hour, then releases them.

**Day-before reminders:** every morning at 9 AM Pacific (10 AM in summer), everyone booked for an event happening tomorrow gets a "See you tomorrow" email, plus a text if texting is on and they opted in. Each booking is reminded once.

**Vendor list (Google Sheet):** each vendor form submission is added to the "Vendors" tab: name, business name, phone, email, type, what they sell, links, event interest and message, with a Status dropdown (New, Contacted, Confirmed, Declined).

## "You're booked" page and email

After booking, guests land on `/book/confirmed/` with their event, passes, full address, directions, what to wear and bring, "add to calendar" (Google, or a file for Apple and Outlook) and "invite a friend". The confirmation email has the same and links back to it.

- The link holds a private random key (`key` on the booking, `lib/links.mjs`). `/api/booking` and `/api/calendar` need it, so nobody else can look up a guest or the address. Bookings from before this have no key and get a general page.
- After a card payment the page waits for Stripe's message, checking a few times. It says an email was sent only when one really was.
- Calendar times are read from the event's Time text (`lib/calendar.mjs`). With no readable time, it's an all-day entry; with only a start time, it blocks out two hours.
- **Discovery call length** is set in the dashboard under Contact, social media & announcement. Calendly sets the real length, so change it there too.

## Attendee and vendor tickets

- **On the event:** each pass has "This ticket is for" (`ticket_for`): Attendee or Vendor. A pass without it counts as Attendee.
- **Approval:** once a booking with a vendor ticket is paid (or free), it's saved as `pending_approval` and keeps its spots. The vendor gets a "be on the lookout for your confirmation email" message and Rachelle gets a "Vendor to approve" email. She approves or declines at the top of `/admin/guests/`. Approving confirms the booking and sends everything a normal booking sends. Declining frees the spots, refunds a card payment in full through Stripe (`lib/refunds.mjs`; if the refund fails, nothing changes) and emails the vendor. The email's starting text is set per event on Ticket emails and can be changed for each person before it's sent. Zelle refunds are sent by hand. A booking that mixes vendor and attendee tickets waits as a whole. Bookings confirmed before this went live aren't affected.
- **Ticket emails** (`/admin/emails/`, dashboard login): per event, the full address, a message for attendees, a message for vendors and the vendor group chat link, with a preview of each email. They go in the confirmation email and on the "You're booked" page once a booking is confirmed (paid, or free). A booking with both kinds of ticket gets both.
- **Full address:** only confirmed bookings get it (confirmation, reminder, "You're booked" page, calendar), plus the Vendor hub. It used to be `address` in the event's file. If a file still has one, it's copied to private storage when Ticket emails is opened or the morning reminders run (`keepAddress`), and is used until then. After that the line can be deleted from the file; the saved one always wins.
- Stored in Netlify Blobs (`event-emails`), not in the event's file, because the repository is public. Changes apply right away, with no rebuild. The Vendor hub shows the same link and vendor message.
- Someone who booked before a change can be sent the new version with "Send the confirmation again" on the Guests page.

## Add-ons

Extras a guest can put on their own ticket while booking, such as a vendor who also wants to join the painting. Rachelle lists them on the event under **Add-ons** (`addons`): name, price, who they're offered to (all, vendor or attendee tickets), a description and an optional limit.

- A pass with "Everything is already included" (`all_included`) never shows add-ons. `addonsFor` in `lib/data.mjs` is the rule; the booking form has the same one, and `/api/register` enforces it and the prices.
- Each person can add one of each. They're saved on that person in the booking (`addons`), and paid for, approved, declined and refunded with it. Promo codes take their discount off passes and add-ons together.
- Unpaid holds count toward an add-on's limit, as they do for passes. Add-ons don't use up the event's total spots.
- Emails, the "You're booked" page, Guests & vendors and the Google Sheet show the ticket as "Vendor Pass + Canvas painting". The sheet needs no new script. The Ticket filter on Guests & vendors also lists each add-on with its count, for planning supplies.

## Guests & vendors page

`/admin/guests/` (dashboard login, made for phones) is where the team checks people in, resends a confirmation (to a corrected address if needed), cancels a booking and runs the vendor list.

- **This page is where changes are made.** Check-ins, cancellations and vendor statuses are copied to the Google Sheet. Changing them in the sheet does not change the website. The sheet needs the current `google-sheets/Code.gs` for this.
- Canceling frees the spots. It doesn't email the guest or send a refund.
- Vendor form submissions are saved here from the day this went live; earlier ones are in Netlify Forms and can be added by hand. A vendor added to an event becomes Confirmed and can be checked in there.
- Stored in Netlify Blobs: `registrations`, `checkins` (one entry per arrival) and `vendor-list`.

## Zelle payments

A manual way to pay while card payments aren't ready. Rachelle runs it from **Payments** in the dashboard (`/admin/payments/`), with her normal dashboard login.

1. **Zelle details:** she enters the name and email or phone on her Zelle, how long to hold unpaid spots, and turns it on. Changes apply right away, with no rebuild. They're stored in Netlify Blobs (`payment-settings`), not in this public repository. Ticket prices and spots stay on the event itself.
2. **Booking:** the guest books on `/book/` as usual. The reservation is saved as `pending_zelle` and holds its spots. They see the amount, where to send it and a memo (their confirmation number) on `/book/zelle/`, and get the same by email. Rachelle gets an email to watch for the payment.
3. **Payment received:** when the money shows in the bank app, she taps this on the Payments page. The guest then gets the normal confirmation email, and the guest list, newsletter and reminders work as usual.
4. **Release spot** frees an unpaid hold early. Holds that run out free their spots on their own, but stay on the list in case a payment comes in late.

**Card payments** have their own switch on the same page, off by default. Turn it on once `STRIPE_SECRET_KEY` is set and the Stripe account is activated. With both on, guests choose. To go card-only, turn Zelle off. Refunds for Zelle payments are sent by hand.

`/api/payments` checks the login with Netlify Identity on every request and stays locked unless registration is **invite only**. Anyone invited to the dashboard can see it.

## Promo codes and vendor links

Rachelle runs both from **Promos & vendor links** in the dashboard (`/admin/promos/`), with her normal dashboard login. They're stored in Netlify Blobs (`promos`), so changes apply right away with no rebuild and codes stay out of this public repository.

- **Promo codes:** a percentage or dollar amount off the whole booking, with an optional event, last day and limit on bookings. Guests type the code on `/book/`, or arrive with it filled in from `/book/?promo=CODE`. `/api/register` checks the code and works out the price itself. Unpaid holds count toward a code's limit until they run out. If less than 50 cents would be left to pay, the booking is free, because cards can't be charged less.
- **Vendor links:** any page with `?vendor=their-name` on the end. `site.js` remembers the vendor in the guest's browser for 30 days (the latest link wins), and the booking is saved with that vendor. A link can come with a promo code, which fills in on the booking form.
- **Results:** the page counts confirmed bookings, people and ticket sales per code and per vendor. A table ranks vendors by ticket sales, bookings or people, for all events or one. Vendors don't earn a commission, so none is calculated. The "new registration" email shows the vendor and code too, and both are sent with each guest to the Google Sheet (`promo_code`, `vendor_link`).
- A code or link that has bookings can be turned off but not deleted, so its results stay.

## Landing pages for ads

1. **Pages:** Rachelle creates them under **Ad pages** in the dashboard (`src/landing/*.md`, layout `landing.njk`). Each lives at `/go/<name>/`, uses `bare: true` in `base.njk` to drop the menu, newsletter and footer, and is `noindex`.
2. **Sign-ups:** the form posts to `/api/lead`, which saves the person in Netlify Blobs (`leads`), adds them to the MailerLite Subscribers group and emails a notice, if those are set up. Signing up twice on one page keeps one entry.
3. **Which ad worked:** the page passes along `utm_source`, `utm_medium`, `utm_campaign` and `utm_content` from its link. No cookies or tracking pixels are used.
4. **Ad leads** (`/admin/leads/`, dashboard login) lists sign-ups by page and ad, downloads them as a CSV, and has each page's link plus the tracking text for Meta's "URL parameters" box.

## Environment variables (Netlify > Project configuration > Environment variables)

| Variable | What it is |
| --- | --- |
| `STRIPE_SECRET_KEY` | Rachelle's Stripe secret key (sk_live_..., or sk_test_... while testing) |
| `STRIPE_WEBHOOK_SECRET` | From Stripe > Developers > Webhooks. Endpoint `https://YOUR-SITE/api/stripe-webhook`, events `checkout.session.completed`, `checkout.session.async_payment_succeeded` and `checkout.session.expired` |
| `SMTP_USER` | team@thehealthwealthcollective.com (the mailbox that sends confirmations and reminders) |
| `SMTP_PASS` | That mailbox's App Password. On Google Workspace: Google Account > Security > turn on 2-Step Verification > App passwords |
| `SMTP_HOST` / `SMTP_PORT` | Only if the email is NOT on Google Workspace. Defaults are smtp.gmail.com and 465 (e.g. Microsoft 365: smtp.office365.com, 587) |
| `FROM_EMAIL` | Optional. The "from" address, if different from the site email |
| `NOTIFY_EMAIL` | Optional. Where "new registration" notices go (defaults to the site email) |
| `ADMIN_KEY` | Any long random phrase; used to download the backup CSV |
| `SHEETS_WEBHOOK_URL` | The Google Apps Script web app URL (see Google Sheet setup) |
| `SHEETS_SECRET` | The same phrase you put in `SECRET` at the top of `google-sheets/Code.gs` |
| `VENDOR_PASSCODE` | The Vendor hub passcode you give confirmed vendors. Set it here only, because the code repository is public |
| `MAILERLITE_API_KEY` | MailerLite > Integrations > API |
| `MAILERLITE_GROUP_SUBSCRIBERS` / `MAILERLITE_GROUP_ATTENDEES` / `MAILERLITE_GROUP_VENDORS` | Group IDs in MailerLite |
| `SMS_ENABLED` | Set to `true` only after the Twilio number is approved |
| `TWILIO_ACCOUNT_SID` / `TWILIO_AUTH_TOKEN` / `TWILIO_FROM` | Twilio credentials and the approved sending number (+1...) |

Every service is optional. If its variables aren't set, that step is skipped and logged, and the rest still works.

## Launch checklist

1. **GitHub:** create a private repo and push this folder.
2. **Netlify:** import the repo. Build settings come from `netlify.toml`.
3. **Dashboard login:** turn on Identity (invite only) and Git Gateway, then invite Rachelle and her partner. Fallback: the `github` backend in `src/admin/config.yml`.
4. **Forms:** set up email notifications for the `join`, `newsletter` and `vendor` forms, sent to team@thehealthwealthcollective.com.
5. **Email sending:** on the team@thehealthwealthcollective.com account, turn on 2-Step Verification, create an App Password, and set `SMTP_USER` and `SMTP_PASS`. If the email isn't Google Workspace, also set `SMTP_HOST` and `SMTP_PORT`. In the domain's DNS, make sure the SPF and DKIM records from the email provider are added so confirmations don't land in spam.
6. **Stripe:** set `STRIPE_SECRET_KEY`, create the webhook and set `STRIPE_WEBHOOK_SECRET`. Test with test keys and card 4242 4242 4242 4242 before going live.
7. **Google Sheet (guest list + vendors):**
   - Signed in as team@thehealthwealthcollective.com (or the Gmail account, whichever she prefers to own the sheet), create a Google Sheet named "H&W Collective: Guest List & Vendors".
   - Open Extensions > Apps Script, delete the starter code, and paste `google-sheets/Code.gs`. Change `SECRET` to a long random phrase.
   - Run `testSetup` once and approve the permissions. This adds a test tab and a test vendor row; delete them afterwards.
   - Go to Deploy > New deployment > Web app, with Execute as: Me and Who has access: Anyone. Copy the URL.
   - In Netlify, set `SHEETS_WEBHOOK_URL` to that URL and `SHEETS_SECRET` to the same phrase.
   - To update an older copy of the script later: keep the existing `SECRET`, paste the new code, run `setUpLists` once, then Deploy > Manage deployments > Edit > Version: New version. The URL stays the same, so Netlify needs no change.
   - Share the Sheet with her partner or door staff for check-in. It works great in the Google Sheets phone app.
8. **Newsletter:** create a MailerLite account and three groups (Subscribers, Attendees, Vendors), then set the API key and group IDs. Newsletters are written and sent from MailerLite.
9. **Texts (later):** create a Twilio account and register the number for US texting (A2P 10DLC or toll-free verification). When it's approved, set the Twilio variables and `SMS_ENABLED=true`.
10. **Vendor hub:** set `VENDOR_PASSCODE` in Netlify environment variables (not in the dashboard: the repository is public). Add each event's WhatsApp or GroupMe link under Ticket emails in the dashboard.
11. **Daily rebuild:** create a Netlify build hook and add it as the `NETLIFY_BUILD_HOOK` secret in GitHub. The site rebuilds the morning after an event, so it moves from "upcoming" to "past". Other mornings do nothing, because each Netlify deploy uses credits.
12. **Domain (thehealthwealthcollective.com, purchased):** in Netlify, go to Domain management, add the domain, then either point the registrar's nameservers to Netlify DNS or add the A/CNAME records Netlify shows. Keep the existing MX/email records so team@ keeps working. Netlify issues the HTTPS certificate automatically. The site URL and dashboard are already set to this domain.

## Editing locally

```bash
npm install
npm start               # site only, http://localhost:8080
npx netlify dev         # site + functions
HWC_PREVIEW=1 npm start # also shows the sample event used in previews
```

Content: `src/events`, `src/gallery`, `src/updates`, `src/courses` (Markdown) and `src/_data/*.json` (settings). Uploads go to `src/uploads`. The sample event (`sample: true`, `draft: true`) never appears on the live site.

## Public repository note

The GitHub repository is public (Netlify's free plan allows only one contributor on private repositories). Nothing secret is stored in the code: all keys, passwords and the vendor passcode live in Netlify's environment variables, and the Google Sheets secret lives only in the Apps Script copy inside her Google account. Never put a password or key in a file in this repository or in a dashboard field.

## Dashboard look and previews

- `src/admin/admin.css` restyles the dashboard in the brand colors. It targets Decap's named parts (`[class*="-Name"]`), so after a major Decap update, glance at /admin and touch up any part that has gone back to Decap's default gray and blue.
- `src/admin/preview.js` draws the live previews with the site's own stylesheet and markup (events, updates, albums, courses, home, About, and Contact & links). Private event fields show in a dashed "Only you see this" box.
- Text typed in the dashboard keeps its line breaks and blank lines on the site and in the previews. Plain text boxes use the `.typed` style (add it to any new text field, in the template and in `preview.js`). Longer Markdown boxes go through `typedMarkdown`, which is in both `eleventy.config.js` and `preview.js`; change them together.
- `social-icons.js` is generated at build time from Simple Icons (CC0) for the Contact & links preview.

- Each event has a "Photo layout" (`image_layout`): `fit` (default) and `top` show the whole picture in its own shape; `wide`, `square` and `tall` crop it. The event page and its preview share the `.evpic` styles.

## Cropping and adjusting photos

- Every photo field opens the crop window in `src/admin/crop.js`: move, zoom, straighten, rotate, flip, set shapes or a free crop, or the whole photo with a color behind it. `src/admin/photos.js` replaces Decap's own `image` field, so this covers every `widget: image` and photos inside written text. Gallery albums and photo grids have an Adjust button on each photo.
- `crop:` on a field in `config.yml` (e.g. `crop: founder`) starts it in the frame the website uses. The frames are listed in `SPOTS` in `crop.js`; change them there if the matching shape in `site.css` changes.
- The crop is saved as a new picture, up to 1800 pixels. The uncropped photo can be adjusted again until the page is closed; after that, adjusting starts from the saved picture.
- For a one-photo field, the uncropped photo is never uploaded. In Gallery albums and photo grids it is, because photos are added first and adjusted after. Any version added before Publish goes into the public repository, even if it was replaced, so crop out anything private before uploading it there.
- Moving pictures (GIF) are saved as they are, up to 2 MB.

## Adding many photos at once

- Gallery albums and the photo grid on Pages use the `photos` field in `src/admin/photos.js`: pick or drop up to 100 photos at a time, drag or use the arrows to reorder, add captions, then Publish once.
- Photos are redrawn in the browser at up to 1800 pixels before upload. That keeps the site quick and removes hidden details such as where a photo was taken.
- iPhone HEIC photos work where the browser can open them (Safari). Elsewhere the field names the ones it couldn't add.
- On Publish, new files go to GitHub a few at a time and under its limit of 80 a minute, so 100 photos take about a minute and a half. A bar at the bottom shows progress. GitHub also has a limit of 500 an hour.
- Removing a photo takes it off the page. The file itself stays in `src/uploads`, including one that was added and removed before publishing.
- The saved data is unchanged: a `photos` list of `image` and `caption`.

## Social media and announcement bar

- Social accounts live in `site.json` → `socials` (platform + url). They show as icons in the footer and on the Contact page. LinkedIn and "Website" use a plain globe icon (Simple Icons doesn't include LinkedIn).
- `site.json` → `announcement` shows an olive bar across the top of every page when `show` is on.

## Policies, FAQ, testimonials, sharing and search

- `src/policies/` holds Terms, Refunds & cancellations and Privacy (editable in the dashboard under Policies). They're linked in the footer, on the booking form and on event pages. These are plain-language drafts; the owners should review them, ideally with a lawyer.
- `src/_data/faq.json` powers /faq/, the Book page and upcoming event pages (the first four questions). Answers allow `[links](/page/)`.
- `src/_data/testimonials.json` shows a testimonials band on the home and Book pages once at least one is added (up to six).
- `src/assets/img/share.jpg` (1200×630) is the default link preview image. Event pages use their own photo or flyer when one is set.
- `/sitemap.xml` and `/robots.txt` are generated at build time. The sitemap is submitted in Google Search Console.

## Vendor spotlights and custom pages

- `src/vendor-spotlights/*.md` (dashboard: Vendor spotlights) are cards only, with no page of their own. They show on /vendors/meet/ (all), the Vendors page (first 3), the home page (featured, up to 4) and event pages (vendors linked to that event). Order by `order`, then by name.
- `src/pages/*.md` (dashboard: Pages) are her own pages with layout `custom.njk`. The URL is `/<slug>/`, except slugs that match a built-in page (about, events, book…), which go to `/pages/<slug>/`, so a page can never break the site. `show_in_menu` and `show_in_footer` add a page to the navigation.

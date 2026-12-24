// Ticket emails page: each event's full address, the messages in its emails, and the vendor group chat link.
{
  const $ = (id) => document.getElementById(id), identity = window.netlifyIdentity;
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  const say = (m) => { $("alert").textContent = m; $("alert").hidden = !m; if (m) $("alert").scrollIntoView({ block: "center" }); };
  const day = (iso) => new Date(iso + "T12:00:00").toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });

  async function api(body) {
    const user = identity.currentUser();
    const token = user && (await user.jwt().catch(() => null)); // refreshes the login when it's about to run out
    if (!token) { showLogin(); throw new Error("Please log in again."); }
    const r = await fetch("/api/event-emails", { method: "POST", headers: { "Content-Type": "application/json", Authorization: "Bearer " + token }, body: JSON.stringify(body) });
    const d = await r.json().catch(() => ({}));
    if (r.status === 401) showLogin();
    if (!r.ok) throw new Error(d.error || "Something went wrong. Please try again.");
    return d;
  }

  function showLogin() { $("app").hidden = true; $("login").hidden = false; $("who").textContent = ""; }

  function card(e) {
    const names = (vendor) => e.passes.filter((p) => p.vendor === vendor).map((p) => esc(p.name)).join(", ");
    return '<form class="card em" data-event="' + esc(e.slug) + '"><div><h2>' + esc(e.title) + '</h2><p class="em-sub">' + esc(day(e.date)) + (e.draft ? " · Hidden from the website" : "") + "</p></div>" +
      '<h3>Where it is</h3><p class="em-sub">Booked guests get this in their emails and on their “You\'re booked” page, with directions. The website only shows ' + (e.location ? "“" + esc(e.location) + "”" : "the city") + ".</p>" +
      '<p class="warn" data-no-address' + (e.address ? " hidden" : "") + '>No address yet. Until you add one, booked guests only see ' + (e.location ? "“" + esc(e.location) + "”" : "the date and time") + ' and get no directions.</p>' +
      '<label>Full address<input name="address" maxlength="300" autocomplete="off" placeholder="Street, city, state and ZIP" value="' + esc(e.address) + '"></label>' +
      '<h3>Attendees</h3><p class="em-sub">' + (names(false) ? "Goes to: " + names(false) : "No attendee tickets on this event yet.") + "</p>" +
      '<label>Your message (optional)<textarea name="attendee_message" maxlength="3000">' + esc(e.attendee_message) + "</textarea></label>" +
      '<div class="btns"><button class="btn ghost sm" type="button" data-preview="attendee">See the attendee email</button></div>' +
      "<h3>Vendors</h3>" + (names(true) ? '<p class="em-sub">Goes to: ' + names(true) + "</p>" : '<p class="warn">No ticket is set to Vendor yet, so nobody gets this part. Open the event in your dashboard and set “This ticket is for” to Vendor on the right pass.</p>') +
      '<label>Vendor group chat link<input name="vendor_chat" type="url" maxlength="500" placeholder="https://groupme.com/join_group/…" value="' + esc(e.vendor_chat) + '"></label>' +
      '<label>Your message (optional)<textarea name="vendor_message" maxlength="3000" placeholder="Load-in time, setup, parking…">' + esc(e.vendor_message) + "</textarea></label>" +
      '<p class="note">The link and vendor message also show in the Vendor hub, to anyone with the vendor passcode.</p>' +
      '<div class="btns"><button class="btn ghost sm" type="button" data-preview="vendor">See the vendor email</button></div>' +
      '<h3>If you decline a vendor</h3><p class="em-sub">You approve or decline each vendor in <a href="/admin/guests/">Guests &amp; vendors</a>. You can still change this email for each person before it goes out.</p>' +
      '<label>Your message<textarea name="decline_message" maxlength="3000">' + esc(e.decline_message) + "</textarea></label>" +
      '<label>About the refund (only sent if they paid)<textarea name="decline_refund" maxlength="3000">' + esc(e.decline_refund) + "</textarea></label>" +
      '<div class="btns"><button class="btn ghost sm" type="button" data-preview="decline">See the declined email</button></div>' +
      '<button class="btn" type="submit">Save</button><p class="note" role="status"></p></form>';
  }

  async function open(user) {
    say("");
    try {
      const d = await api({ action: "list" });
      $("events").innerHTML = d.events.length ? d.events.map(card).join("") : '<div class="empty"><h3>No upcoming events</h3><p style="margin-bottom:0">Add an event in your dashboard first. It shows up here a minute or two after you publish it.</p></div>';
      $("login").hidden = true; $("app").hidden = false; $("who").textContent = user.email;
    } catch (err) { say(err.message); }
  }

  const values = (f) => ({ event: f.dataset.event, address: f.address.value, attendee_message: f.attendee_message.value, vendor_message: f.vendor_message.value, vendor_chat: f.vendor_chat.value, decline_message: f.decline_message.value, decline_refund: f.decline_refund.value });
  const dirty = new Set();
  $("events").addEventListener("input", (e) => { const f = e.target.form; dirty.add(f); f.querySelector('[role="status"]').textContent = "Not saved yet."; });
  window.addEventListener("beforeunload", (e) => { if (dirty.size) e.preventDefault(); });

  $("events").addEventListener("submit", async (e) => {
    e.preventDefault(); say("");
    const f = e.target, btn = f.querySelector('[type="submit"]'), note = f.querySelector('[role="status"]'), sent = values(f);
    btn.disabled = true;
    try {
      await api({ action: "save", ...sent });
      f.querySelector("[data-no-address]").hidden = !!sent.address.trim();
      // Anything typed while it was saving still needs a save
      if (JSON.stringify(values(f)) === JSON.stringify(sent)) { dirty.delete(f); note.textContent = "Saved. New confirmations use this right away. For someone already booked, send theirs again from Guests & vendors."; }
    } catch (err) { say(err.message); }
    btn.disabled = false;
  });

  // Shows what's typed now, even before it's saved
  let back = null;
  $("events").addEventListener("click", async (e) => {
    const b = e.target.closest("[data-preview]"); if (!b) return;
    say(""); b.disabled = true;
    try { const d = await api({ action: "preview", kind: b.dataset.preview, ...values(b.form) }); $("mail").srcdoc = d.html; $("shade").hidden = false; back = b; $("close").focus(); }
    catch (err) { say(err.message); }
    b.disabled = false;
  });
  const close = () => { if ($("shade").hidden) return; $("shade").hidden = true; $("mail").srcdoc = ""; back?.focus(); };
  $("close").addEventListener("click", close);
  document.addEventListener("keydown", (e) => e.key === "Escape" && close());

  if (!identity) say("The login didn't load. Check your connection and refresh the page.");
  else {
    $("login-btn").addEventListener("click", () => identity.open("login"));
    identity.on("init", (user) => (user ? open(user) : showLogin()));
    identity.on("login", (user) => { identity.close(); if ($("app").hidden && dirty.size) { $("login").hidden = true; $("app").hidden = false; $("who").textContent = user.email; } else open(user); });
    identity.on("logout", showLogin);
    identity.init();
  }
}

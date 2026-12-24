// Guests page: who's coming, their ticket, check-in at the door, and the vendor list.
{
  const $ = (id) => document.getElementById(id), identity = window.netlifyIdentity;
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  const money = (n) => (Number(n) > 0 ? "$" + Number(n).toFixed(2).replace(/\.00$/, "") : "Free");
  const say = (m) => { $("alert").textContent = m; $("alert").hidden = !m; if (m) $("alert").scrollIntoView({ block: "center" }); };
  const day = (iso, extra) => new Date(iso + "T12:00:00").toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", ...extra });
  const when = (iso) => new Date(iso).toLocaleString("en-US", { timeZone: "America/Los_Angeles", month: "short", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit" });
  const opt = (value, text) => '<option value="' + esc(value) + '">' + esc(text) + "</option>";
  const tel = (p) => '<a href="tel:' + esc(p.replace(/[^\d+]/g, "")) + '">' + esc(p) + "</a>";
  const mail = (m) => '<a href="mailto:' + esc(m) + '">' + esc(m) + "</a>";
  const facts = (list) => '<dl class="g-facts">' + list.filter(([, v]) => v).map(([k, v]) => "<dt>" + k + "</dt><dd>" + v + "</dd>").join("") + "</dl>";
  let data = null, editing = null, busy = 0;

  async function api(body) {
    const user = identity.currentUser();
    const token = user && (await user.jwt().catch(() => null)); // refreshes the login when it's about to run out
    if (!token) { showLogin(); throw new Error("Please log in again."); }
    const r = await fetch("/api/guests", { method: "POST", headers: { "Content-Type": "application/json", Authorization: "Bearer " + token }, body: JSON.stringify(body) });
    const d = await r.json().catch(() => ({}));
    if (r.status === 401) showLogin();
    if (!r.ok) throw new Error(d.error || "Something went wrong. Please try again.");
    return d;
  }
  function showLogin() { $("app").hidden = true; $("login").hidden = false; $("who").textContent = ""; }

  const ADDON = "add-on: ", ticket = (p) => [p.pass, ...p.addons].join(" + ");
  const slug = () => $("event").value;
  const eventName = (s) => { const e = data.events.find((x) => x.slug === s); return e ? e.title + " (" + day(e.date) + ")" : s; };
  // One line per person, not per booking
  const people = () => data.bookings.filter((b) => b.status !== "canceled" && (!slug() || b.event === slug())).flatMap((b) => b.people.map((p, index) => ({ ...p, index, b })));

  function shown() {
    const q = $("q").value.trim().toLowerCase(), digits = q.replace(/\D/g, ""), show = $("show").value;
    return people().filter(({ b, ...p }) =>
      (!q || [p.name, p.email, b.name, b.email, b.id].some((x) => x.toLowerCase().includes(q)) || (digits.length > 3 && [p.phone, b.phone].some((x) => x.replace(/\D/g, "").includes(digits)))) &&
      (!$("tier").value || p.pass === $("tier").value || p.addons.some((x) => ADDON + x === $("tier").value)) &&
      (!show || (show === "unpaid" || show === "approval" ? b.status === show : b.status === "confirmed" && p.in === (show === "in"))))
      .sort((a, z) => a.name.localeCompare(z.name));
  }

  function guestRow(p) {
    const b = p.b, paid = b.status === "confirmed", n = b.people.length;
    return '<article class="g-row' + (p.in ? " in" : "") + '" data-id="' + esc(b.id) + '" data-event="' + esc(b.event) + '" data-index="' + p.index + '"><div class="g-main"><div><b>' + esc(p.name) + '</b><div class="g-sub"><span class="tier">' + esc(ticket(p)) + "</span>" +
      (p.vendor ? "<span>Vendor</span>" : "") + (p.type === "child" ? "<span>Child</span>" : "") + (p.index ? "<span>With " + esc(b.name) + "</span>" : n > 1 ? "<span>Booked for " + n + "</span>" : "") + (slug() ? "" : "<span>" + esc(eventName(b.event)) + "</span>") +
      (b.not_emailed && !p.index ? '<span class="g-warn">Confirmation email not sent</span>' : "") + "</div></div>" +
      (paid ? '<button class="btn g-in' + (p.in ? "" : " ghost") + '" data-act="in" aria-pressed="' + p.in + '">' + (p.in ? "✓ Here" : "Check in") + "</button>" : '<span class="g-warn">' + (b.status === "approval" ? "Waiting for approval" : "Not paid yet") + "</span>") + "</div>" +
      "<details><summary>Details</summary>" + facts([["Ticket", esc(ticket(p)) + " · " + money(p.paid)], ["Birthday", p.dob ? esc(day(p.dob)) : ""], ["Phone", p.phone && tel(p.phone)], ["Email", p.email && mail(p.email)],
        ["Booked by", p.index ? esc(b.name) + "<br>" + tel(b.phone) + "<br>" + mail(b.email) : ""], ["Confirmation", esc(b.id)], ["Booked", esc(when(b.created_at))], ["Paid", b.total > 0 ? money(b.total) + (n > 1 ? " for " + n + " people" : "") + (b.method === "zelle" ? " by Zelle" : b.method === "card" ? " by card" : "") : ""],
        ["Heard from", esc(b.referral)], ["Promo code", esc(b.promo)], ["Vendor link", esc(b.vendor)]].map(([k, v]) => (k === "Paid" && b.status === "unpaid" && v ? ["Owes", v] : [k, v]))) +
      (paid ? '<div class="g-mail"><label>Send the confirmation again to<input type="email" value="' + esc(b.email) + '" autocomplete="off"></label><button class="btn ghost" data-act="resend">Send</button></div>' +
        '<div class="btns"><button class="btn ghost sm" data-act="cancel">Cancel booking' + (n > 1 ? " (" + n + " people)" : "") + "</button></div>" + '<p class="note" style="margin-top:8px">Canceling frees the spot' + (n > 1 ? "s" : "") + ". It doesn't email the guest" + (b.total > 0 ? " or send a refund, so do both yourself" : "") + ".</p>"
        : '<p class="note">' + (b.status === "approval" ? "Approve or decline them at the top of this page." : b.method === "zelle" ? 'Mark the payment received on the <a href="/admin/payments/">Payments page</a>.' : "They're at the card checkout now. This clears by itself if they don't finish.") + "</p>") +
      "</details></article>";
  }

  function drawGuests() {
    const all = people(), ok = all.filter((p) => p.b.status === "confirmed"), ev = data.events.find((e) => e.slug === slug()), tiers = [...new Set([...(ev ? ev.passes : []), ...all.map((p) => p.pass)])], extras = [...new Set(all.flatMap((p) => p.addons))];
    const picked = $("tier").value;
    $("tier").innerHTML = opt("", "All tickets") + tiers.map((t) => opt(t, t + " (" + ok.filter((p) => p.pass === t).length + ")")).join("") +
      (extras.length ? '<optgroup label="Add-ons">' + extras.map((x) => opt(ADDON + x, x + " (" + ok.filter((p) => p.addons.includes(x)).length + ")")).join("") + "</optgroup>" : "");
    $("tier").value = picked; if ($("tier").selectedIndex < 0) $("tier").value = "";
    const count = (s) => all.filter((p) => p.b.status === s).length, unpaid = count("unpaid"), waiting = count("approval");
    $("stats").innerHTML = [["Guests", ok.length], ["Checked in", ok.filter((p) => p.in).length], ...(ev && ev.left !== null && !ev.past ? [["Spots left", ev.left]] : []), ...(unpaid ? [["Not paid yet", unpaid]] : []), ...(waiting ? [["To approve", waiting]] : [])]
      .map(([k, v]) => "<div><dt>" + k + "</dt><dd>" + v + "</dd></div>").join("");
    const list = shown();
    $("guests").innerHTML = list.length ? list.map(guestRow).join("") : '<div class="empty"><h3>' + (all.length ? "No one matches" : "No guests yet") + '</h3><p style="margin-bottom:0">' + (all.length ? "Try another name, or change Ticket and Show." : "People show up here as soon as they book.") + "</p></div>";
    $("csv").disabled = !list.length;
    const gone = data.bookings.filter((b) => b.status === "canceled" && (!slug() || b.event === slug()));
    $("canceled-box").hidden = !gone.length; $("canceled-box").querySelector("summary").textContent = "Canceled bookings (" + gone.length + ")";
    $("canceled").innerHTML = gone.map((b) => "<li><b>" + esc(b.name) + " · " + money(b.total) + "</b><span>" + b.people.length + (b.people.length === 1 ? " person" : " people") + (b.declined ? " · declined" + (b.total > 0 ? (b.refunded ? ", refunded to card" : ", refund by Zelle") : "") : "") + " · " + esc(b.id) + "</span></li>").join("");
  }

  // Every event's waiting vendors, whichever event is picked, so none are missed
  function drawApprovals() {
    const list = data.bookings.filter((b) => b.status === "approval");
    $("approve-box").hidden = !list.length;
    $("approve").innerHTML = list.map((b) => '<article class="g-row" data-id="' + esc(b.id) + '" data-event="' + esc(b.event) + '"><div class="g-main"><div><b>' + esc(b.name) + '</b><div class="g-sub"><span class="tier">' + esc(eventName(b.event)) + "</span></div></div></div>" +
      facts([["Tickets", b.people.map((p) => esc(p.name) + ": " + esc(ticket(p))).join("<br>")], ["Paid", money(b.total) + (b.total > 0 ? (b.method === "zelle" ? " by Zelle" : " by card") : "")], ["Phone", tel(b.phone)], ["Email", mail(b.email)], ["Heard from", esc(b.referral)], ["Booked", esc(when(b.created_at))], ["Confirmation", esc(b.id)]]) +
      '<div class="btns"><button class="btn" data-act="approve">Approve</button><button class="btn ghost" data-act="ask">Decline</button></div>' +
      '<form hidden><label>Email to ' + esc(b.name) + '<textarea maxlength="6000" required>' + esc(b.decline_text) + '</textarea></label><p class="note">' + (b.total > 0 ? (b.method === "zelle" ? "You'll need to send " + money(b.total) + " back by Zelle yourself." : money(b.total) + " goes back to their card as soon as you tap this.") : "They didn't pay anything, so there's no refund.") +
      '</p><div class="btns"><button class="btn" data-act="decline" type="button">' + (b.total > 0 && b.method !== "zelle" ? "Decline, refund and email" : "Decline and email") + '</button><button class="btn ghost" data-act="back" type="button">Go back</button></div></form></article>').join("");
  }

  function vendorRow(v, here) {
    const isIn = here && v.in.includes(slug()), link = /^https?:\/\//i.test(v.link) ? '<a href="' + esc(v.link) + '" target="_blank" rel="noopener">' + esc(v.link) + "</a>" : esc(v.link);
    return '<article class="g-row' + (isIn ? " in" : "") + '" data-vendor="' + esc(v.id) + '"><div class="g-main"><div><b>' + esc(v.business || v.name) + '</b><div class="g-sub"><span class="tier">' + esc(v.type) + "</span>" + (v.category ? "<span>" + esc(v.category) + "</span>" : "") + (here ? "" : "<span>" + esc(v.status) + "</span>") + "</div></div>" +
      (here ? '<button class="btn g-in' + (isIn ? "" : " ghost") + '" data-act="v-in" aria-pressed="' + isIn + '">' + (isIn ? "✓ Here" : "Check in") + "</button>" : slug() ? '<button class="btn ghost sm" data-act="v-add">Add to event</button>' : "") + "</div>" +
      "<details><summary>Details</summary>" + facts([["Contact", esc(v.name)], ["Phone", v.phone && tel(v.phone)], ["Email", v.email && mail(v.email)], ["Link", link], ["Coming to", v.events.map((e) => esc(eventName(e))).join("<br>")], ["Asked about", esc(v.interest)], ["Message", esc(v.message)], ["Your notes", esc(v.notes)], ["Added", esc(when(v.created_at))]]) +
      '<div class="btns"><button class="btn ghost sm" data-act="v-edit">Edit</button>' + (here ? '<button class="btn ghost sm" data-act="v-drop">Remove from event</button>' : '<button class="btn ghost sm" data-act="v-delete">Delete</button>') + "</div></details></article>";
  }
  function drawVendors() {
    const here = slug() ? data.vendors.filter((v) => v.events.includes(slug())) : [], rest = data.vendors.filter((v) => !here.includes(v)), f = $("v-filter").value;
    const count = (s) => rest.filter((v) => v.status === s).length;
    $("v-filter").innerHTML = opt("", "Every status (" + rest.length + ")") + data.statuses.map((s) => opt(s, s + " (" + count(s) + ")")).join(""); $("v-filter").value = f;
    $("vendors-here").innerHTML = slug() ? "<h2>At this event" + (here.length ? " · " + here.filter((v) => v.in.includes(slug())).length + " of " + here.length + " here" : "") + "</h2>" + (here.length ? here.map((v) => vendorRow(v, true)).join("") : '<div class="empty"><p style="margin:0 auto">No vendors yet. Tap "Add to event" on anyone in your list below.</p></div>') : "";
    $("all-title").textContent = here.length ? "Everyone else" : "Vendor list";
    const list = rest.filter((v) => !f || v.status === f);
    $("vendors").innerHTML = list.map((v) => vendorRow(v, false)).join("") || '<div class="empty"><p style="margin:0 auto">' + (rest.length ? "No vendors with this status." : here.length ? "Everyone on your list is at this event." : "No vendors yet.") + "</p></div>";
  }

  function draw() {
    const picked = slug(), upcoming = data.events.filter((e) => !e.past).sort((a, b) => a.date.localeCompare(b.date)), past = data.events.filter((e) => e.past).sort((a, b) => b.date.localeCompare(a.date));
    const first = !$("event").options.length, group = (label, list) => (list.length ? '<optgroup label="' + label + '">' + list.map((e) => opt(e.slug, e.title + " (" + day(e.date) + ")")).join("") + "</optgroup>" : "");
    $("event").innerHTML = group("Upcoming", upcoming) + group("Past", past) + opt("", "All events");
    $("event").value = first ? (upcoming[0] || past[0] || { slug: "" }).slug : picked; if ($("event").selectedIndex < 0) $("event").value = "";
    drawApprovals(); drawGuests(); drawVendors();
  }
  const load = async () => { data = await api({ action: "list" }); draw(); };

  async function open(user) {
    say("");
    try { await load(); $("login").hidden = true; $("app").hidden = false; $("who").textContent = user.email; }
    catch (err) { say(err.message); }
  }
  // Picks up check-ins made on another phone, unless someone is in the middle of something here.
  async function quietly() {
    if (!data || busy || document.hidden || $("app").hidden || !$("v-form").hidden || document.querySelector(".g-row details[open], #approve form:not([hidden])") || document.activeElement === $("q")) return;
    try { const d = await api({ action: "list" }); if (!busy) { data = d; draw(); } } catch {}
  }
  document.addEventListener("visibilitychange", quietly);
  setInterval(() => { if (data && data.events.some((e) => e.date === data.today)) quietly(); }, 60000); // only on the day of an event

  function tab(vendors) {
    $("tab-guests").setAttribute("aria-selected", !vendors); $("tab-vendors").setAttribute("aria-selected", vendors);
    $("guests-panel").hidden = vendors; $("vendors-panel").hidden = !vendors;
  }
  $("tab-guests").addEventListener("click", () => tab(false));
  $("tab-vendors").addEventListener("click", () => tab(true));
  $("event").addEventListener("change", () => { $("q").value = $("tier").value = $("show").value = ""; draw(); });
  $("q").addEventListener("input", drawGuests);
  for (const id of ["tier", "show"]) $(id).addEventListener("change", drawGuests);
  $("v-filter").addEventListener("change", drawVendors);
  $("refresh").addEventListener("click", async () => { say(""); $("refresh").disabled = true; try { await load(); } catch (err) { say(err.message); } $("refresh").disabled = false; });

  // Shows the change right away and puts it back if it couldn't be saved.
  async function checkIn(set, body, redraw) {
    say(""); busy++; set(body.on); redraw();
    try { await api({ action: "check-in", ...body }); } catch (err) { set(!body.on); redraw(); say(err.message); }
    busy--;
  }

  $("guests").addEventListener("click", async (e) => {
    const b = e.target.closest("[data-act]"); if (!b) return;
    const box = b.closest("article"), { id, event } = box.dataset, index = Number(box.dataset.index), act = b.dataset.act;
    if (act === "in") {
      const find = () => data.bookings.find((x) => x.id === id && x.event === event).people[index], on = !find().in;
      if (!on && !b.dataset.sure) { b.dataset.sure = "1"; b.textContent = "Undo?"; setTimeout(() => { if (b.isConnected) { delete b.dataset.sure; b.textContent = "✓ Here"; } }, 3000); return; }
      return checkIn((v) => (find().in = v), { event, id, index, on }, drawGuests);
    }
    if (act === "cancel" && !b.dataset.sure) { b.dataset.sure = "1"; b.textContent = "Tap again to cancel this booking"; return; }
    say(""); b.disabled = true;
    try {
      if (act === "resend") { const to = box.querySelector('[type="email"]').value.trim(); b.textContent = "Sending…"; await api({ action: "resend", event, id, email: to }); b.textContent = "Sent"; const x = data.bookings.find((y) => y.id === id && y.event === event); x.email = x.people[0].email = to; x.not_emailed = false; }
      else { await api({ action: "cancel", event, id }); await load(); }
    } catch (err) { say(err.message); b.disabled = false; b.textContent = act === "resend" ? "Send" : "Cancel booking"; delete b.dataset.sure; }
  });

  $("approve").addEventListener("click", async (e) => {
    const b = e.target.closest("[data-act]"); if (!b) return;
    const box = b.closest("article"), act = b.dataset.act, all = box.querySelectorAll("button"), who = box.querySelector("b").textContent;
    if (act === "ask" || act === "back") { const f = box.querySelector("form"); f.hidden = act === "back"; f.previousElementSibling.hidden = !f.hidden; return; }
    if (act === "approve" && !b.dataset.sure) { b.dataset.sure = "1"; b.textContent = "Tap again to approve and email them"; return; }
    const booking = data.bookings.find((x) => x.id === box.dataset.id);
    say(""); $("approved").textContent = ""; busy++; all.forEach((x) => (x.disabled = true));
    try {
      const d = await api({ action: act, event: box.dataset.event, id: box.dataset.id, message: box.querySelector("textarea").value });
      $("approved").textContent = act === "decline" ? who + " was declined" + (d.refunded ? ", " + money(booking.total) + " is on its way back to their card" : "") + (d.emailed ? " and the email was sent." : ". The email didn't send, so write to them at " + booking.email + ".") + (booking.total > 0 && !d.refunded ? " Now send " + money(booking.total) + " back by Zelle." : "") : d.emailed ? who + " is approved and their confirmation email was sent." : who + " is approved, but the confirmation email didn't send. Open their details below to send it again.";
      await load();
    } catch (err) { say(err.message); all.forEach((x) => (x.disabled = false)); }
    busy--;
  });

  const save = (v, change) => api({ action: "save-vendor", vendor: v.id, details: v, status: v.status, events: v.events, ...change });
  $("vendors-panel").addEventListener("click", async (e) => {
    const b = e.target.closest("[data-act]"); if (!b) return;
    const id = b.closest("article").dataset.vendor, v = data.vendors.find((x) => x.id === id), act = b.dataset.act, ev = slug();
    if (act === "v-edit") return form(v);
    if (act === "v-in") {
      const find = () => data.vendors.find((x) => x.id === id);
      return checkIn((on) => { const x = find(); x.in = x.in.filter((s) => s !== ev).concat(on ? ev : []); }, { vendor: id, event: ev, on: !v.in.includes(ev) }, drawVendors);
    }
    if (act === "v-delete" && !b.dataset.sure) { b.dataset.sure = "1"; b.textContent = "Tap again to delete"; return; }
    say(""); b.disabled = true;
    try {
      if (act === "v-delete") await api({ action: "delete-vendor", vendor: id });
      else if (act === "v-add") await save(v, { events: [...v.events, ev], status: "Confirmed" }); // coming to an event means confirmed
      else await save(v, { events: v.events.filter((s) => s !== ev) });
      await load();
    } catch (err) { say(err.message); b.disabled = false; }
  });

  const FIELDS = ["business", "name", "phone", "email", "type", "category", "link", "notes"];
  function form(v) {
    editing = v; $("v-form").reset(); $("v-form").hidden = false; $("v-title").textContent = v ? "Edit " + (v.business || v.name) : "New vendor";
    $("v-status").innerHTML = data.statuses.map((s) => opt(s, s)).join(""); $("v-status").value = v ? v.status : slug() ? "Confirmed" : "New";
    const mine = v ? v.events : slug() ? [slug()] : [], list = data.events.filter((e) => !e.past || mine.includes(e.slug)).sort((a, b) => a.date.localeCompare(b.date));
    $("v-events-box").hidden = !list.length;
    $("v-events").innerHTML = list.map((e) => '<label><input type="checkbox" value="' + esc(e.slug) + '"' + (mine.includes(e.slug) ? " checked" : "") + ">" + esc(e.title) + "</label>").join("");
    if (v) for (const f of FIELDS) $("v-" + f).value = v[f] || (f === "type" ? "Vendor" : "");
    $("v-form").scrollIntoView({ block: "start" }); $("v-business").focus();
  }
  $("v-new").addEventListener("click", () => form(null));
  $("v-cancel").addEventListener("click", () => { $("v-form").hidden = true; });
  $("v-form").addEventListener("submit", async (e) => {
    e.preventDefault(); say(""); $("v-save").disabled = true;
    const shownEvents = [...$("v-events").querySelectorAll("input")], details = Object.fromEntries(FIELDS.map((f) => [f, $("v-" + f).value]));
    try {
      await api({ action: "save-vendor", vendor: editing ? editing.id : "", details, status: $("v-status").value,
        events: [...shownEvents.filter((x) => x.checked).map((x) => x.value), ...(editing ? editing.events.filter((s) => !shownEvents.some((x) => x.value === s)) : [])] });
      $("v-form").hidden = true; await load();
    } catch (err) { say(err.message); }
    $("v-save").disabled = false;
  });

  $("csv").addEventListener("click", () => {
    // A leading = + - @ would run as a formula in a spreadsheet, except in a plain phone number
    const cell = (v) => { v = String(v ?? ""); if (/^[=+\-@\t]/.test(v) && !/^\+[\d\s().-]+$/.test(v)) v = "'" + v; return '"' + v.replace(/"/g, '""') + '"'; };
    const rows = [["Event", "Name", "Ticket", "Add-ons", "Adult/Child", "Checked in", "Payment", "Price paid", "Birthday", "Phone", "Email", "Booked by", "Booker phone", "Booker email", "Confirmation", "Booked", "Heard from", "Promo code", "Vendor link"],
      ...shown().map((p) => [eventName(p.b.event), p.name, p.pass, p.addons.join(", "), p.type === "child" ? "Child" : "Adult", p.in ? "Yes" : "", p.b.status === "unpaid" ? "Not paid yet" : p.b.status === "approval" ? "Waiting for approval" : p.b.total > 0 ? "Paid" : "Free", p.paid, p.dob, p.phone, p.email, p.b.name, p.b.phone, p.b.email, p.b.id, when(p.b.created_at), p.b.referral, p.b.promo, p.b.vendor])];
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob(["\ufeff" + rows.map((r) => r.map(cell).join(",")).join("\r\n")], { type: "text/csv" }));
    a.download = "guests" + (slug() ? "-" + slug() : "") + ".csv"; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  });

  if (!identity) say("The login didn't load. Check your connection and refresh the page.");
  else {
    $("login-btn").addEventListener("click", () => identity.open("login"));
    identity.on("init", (user) => (user ? open(user) : showLogin()));
    identity.on("login", (user) => { identity.close(); open(user); });
    identity.on("logout", showLogin);
    identity.init();
  }
}

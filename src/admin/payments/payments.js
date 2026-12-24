// Payments page: Rachelle's Zelle details, and marking Zelle payments received.
{
  const $ = (id) => document.getElementById(id), identity = window.netlifyIdentity;
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  const money = (n) => "$" + Number(n).toFixed(2).replace(/\.00$/, "");
  const say = (m) => { $("alert").textContent = m; $("alert").hidden = !m; if (m) $("alert").scrollIntoView({ block: "center" }); };

  async function api(body) {
    const user = identity.currentUser();
    const token = user && (await user.jwt().catch(() => null)); // refreshes the login when it's about to run out
    if (!token) { showLogin(); throw new Error("Please log in again."); }
    const r = await fetch("/api/payments", { method: "POST", headers: { "Content-Type": "application/json", Authorization: "Bearer " + token }, body: JSON.stringify(body) });
    const d = await r.json().catch(() => ({}));
    if (r.status === 401) showLogin();
    if (!r.ok) throw Object.assign(new Error(d.error || "Something went wrong. Please try again."), { full: d.full });
    return d;
  }

  function showLogin() { $("app").hidden = true; $("login").hidden = false; $("who").textContent = ""; }

  const card = (r) =>
    '<article class="hub-ev" data-id="' + esc(r.id) + '" data-event="' + esc(r.event) + '"' + (r.vendor ? ' data-vendor="1"' : "") + '><div class="tag">' + esc(r.event_title) + "</div>" +
    '<div class="res-row"><h3>' + esc(r.name) + "</h3><b>" + money(r.total) + "</b></div>" +
    '<p class="memo">Memo to look for: <b>' + esc(r.id) + "</b></p>" +
    '<p class="meta"><span>' + r.people + (r.people === 1 ? " person" : " people") + "</span><span>" + esc(r.phone) + "</span><span>" + esc(r.email) + "</span></p>" +
    '<p class="note">' + (r.late ? "Hold ended " : "Holding until ") + esc(r.pay_by) + "</p>" +
    (r.vendor ? '<p class="note">This is a vendor. After you mark the payment received, approve them in <a href="/admin/guests/">Guests &amp; vendors</a> to send their confirmation.</p>' : "") +
    '<div class="btns"><button class="btn" data-act="paid">Payment received</button><button class="btn ghost" data-act="release">Release spot</button></div></article>';

  function drawLists(d) {
    $("pending").innerHTML = d.pending.length ? d.pending.map(card).join("") : '<div class="empty"><h3>No payments to check</h3><p style="margin-bottom:0">New Zelle reservations show up here.</p></div>';
    $("paid-box").hidden = !d.paid.length;
    $("paid").innerHTML = d.paid.map((r) => "<li><b>" + esc(r.name) + " · " + money(r.total) + "</b><span>" + esc(r.event_title) + " · " + esc(r.id) + (r.waiting ? " · waiting for approval" : "") + "</span></li>").join("");
    $("email-off").hidden = d.email_on;
  }

  async function open(user) {
    say("");
    try {
      const d = await api({ action: "list" });
      $("login").hidden = true; $("app").hidden = false; $("who").textContent = user.email;
      $("z-on").checked = d.zelle.on; $("z-card").checked = d.zelle.card; $("z-card").disabled = !d.stripe_key;
      if (!d.stripe_key) $("card-note").textContent = "Card payments aren't connected yet.";
      $("z-name").value = d.zelle.name; $("z-contact").value = d.zelle.contact; $("z-hours").value = d.zelle.hold_hours;
      drawLists(d);
    } catch (err) { say(err.message); }
  }

  $("settings").addEventListener("submit", async (e) => {
    e.preventDefault(); say(""); $("saved").textContent = ""; $("save").disabled = true;
    try {
      await api({ action: "settings", on: $("z-on").checked, card: $("z-card").checked, name: $("z-name").value, contact: $("z-contact").value, hold_hours: $("z-hours").value });
      $("saved").textContent = { "": "Saved. Paid tickets can't be booked until you turn on a way to pay.", zelle: "Saved. Guests can pay with Zelle.", card: "Saved. Guests can pay by card.", "zelle card": "Saved. Guests can pay with Zelle or by card." }[[$("z-on").checked && "zelle", $("z-card").checked && "card"].filter(Boolean).join(" ")];
    } catch (err) { say(err.message); }
    $("save").disabled = false;
  });

  $("test").addEventListener("click", async () => {
    say(""); $("test").disabled = true; $("saved").textContent = "Sending…";
    try { const d = await api({ action: "test-email" }); $("saved").textContent = "Sent to " + d.to + ". Check your spam folder if you don't see it."; }
    catch (err) { $("saved").textContent = ""; say(err.message); }
    $("test").disabled = false;
  });

  // Both actions are final, so each button asks for a second tap.
  $("pending").addEventListener("click", async (e) => {
    const b = e.target.closest("[data-act]"); if (!b) return;
    const box = b.closest("article"), act = b.dataset.act, all = box.querySelectorAll("button");
    if (!b.dataset.sure) { b.dataset.sure = "1"; b.textContent = act === "paid" ? (box.dataset.vendor ? "Tap again to confirm" : "Tap again to confirm and email guest") : "Tap again to release"; return; }
    say(""); all.forEach((x) => (x.disabled = true));
    try { await api({ action: act, event: box.dataset.event, id: box.dataset.id, force: !!b.dataset.force }); drawLists(await api({ action: "list" })); }
    catch (err) {
      say(err.message); all.forEach((x) => (x.disabled = false));
      if (err.full) { b.dataset.force = "1"; b.textContent = "Confirm anyway"; }
    }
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

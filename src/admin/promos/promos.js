// Promos page: promo codes, vendor links and the bookings each one brought in.
{
  const $ = (id) => document.getElementById(id), identity = window.netlifyIdentity;
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  const money = (n) => "$" + Number(n).toFixed(2).replace(/\.00$/, "");
  const say = (m) => { $("alert").textContent = m; $("alert").hidden = !m; if (m) $("alert").scrollIntoView({ block: "center" }); };
  const day = (iso) => new Date(iso + "T12:00:00").toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
  const off = (c) => (c.kind === "percent" ? c.amount + "% off" : money(c.amount) + " off");
  const opt = (value, text) => '<option value="' + esc(value) + '">' + esc(text) + "</option>";
  let data = null, editCode = null, editVendor = null;

  async function api(body) {
    const user = identity.currentUser();
    const token = user && (await user.jwt().catch(() => null)); // refreshes the login when it's about to run out
    if (!token) { showLogin(); throw new Error("Please log in again."); }
    const r = await fetch("/api/promos", { method: "POST", headers: { "Content-Type": "application/json", Authorization: "Bearer " + token }, body: JSON.stringify(body) });
    const d = await r.json().catch(() => ({}));
    if (r.status === 401) showLogin();
    if (!r.ok) throw new Error(d.error || "Something went wrong. Please try again.");
    return d;
  }

  function showLogin() { $("app").hidden = true; $("login").hidden = false; $("who").textContent = ""; }

  const stats = (x, extra) => '<dl class="stats">' + [["Bookings", x.bookings], ["People", x.people], ["Ticket sales", money(x.sales)], ...extra, ...(x.waiting ? [["Not paid yet", x.waiting]] : [])]
    .map(([k, v]) => "<div><dt>" + k + "</dt><dd>" + v + "</dd></div>").join("") + "</dl>";
  const buttons = (x) => '<div class="btns"><button class="btn ghost sm" data-act="edit">Edit</button><button class="btn ghost sm" data-act="toggle">' + (x.on ? "Turn off" : "Turn on") + "</button>" +
    (x.bookings || x.waiting ? "" : '<button class="btn ghost sm" data-act="delete">Delete</button>') + "</div>";
  const head = (title, state) => '<div class="res-row"><h3>' + esc(title) + '</h3><span class="state">' + state + "</span></div>";

  function codeCard(c) {
    const state = !c.on ? "Off" : c.expired ? "Expired" : c.full ? "Fully used" : "On";
    return '<article class="hub-ev' + (state === "On" ? "" : " off") + '" data-key="' + esc(c.code) + '">' + head(c.code, state) +
      '<p class="meta"><span>' + esc(off(c)) + "</span><span>" + esc(c.event_title || "Any event") + "</span>" + (c.expires ? "<span>Until " + esc(day(c.expires)) + "</span>" : "") +
      (c.max_uses ? "<span>Limit " + c.max_uses + (c.max_uses === 1 ? " booking" : " bookings") + "</span>" : "") + "</p>" + stats(c, [["Discounts given", money(c.discount)]]) + buttons(c) + "</article>";
  }

  const linkFor = (v) => data.site + $("v-page").value + "?vendor=" + v.slug;
  function vendorCard(v) {
    const code = data.codes.find((c) => c.code === v.code);
    return '<article class="hub-ev' + (v.on ? "" : " off") + '" data-key="' + esc(v.slug) + '">' + head(v.name, v.on ? "On" : "Off") +
      '<p class="meta"><span>' + (code ? "Guests get " + esc(off(code)) + " with " + esc(code.code) : "No discount for guests") + "</span></p>" +
      '<div class="vlink"><input readonly aria-label="Link for ' + esc(v.name) + '" value="' + esc(linkFor(v)) + '"><button class="btn sm" data-act="copy">Copy</button></div>' + stats(v, []) +
      (v.list.length ? '<details class="who"><summary>See who booked</summary><ul class="paid">' + v.list.map((r) => "<li><b>" + esc(r.name) + " · " + money(r.total) + "</b><span>" + esc(r.event_title) + " · " +
        r.people + (r.people === 1 ? " person" : " people") + " · " + esc(r.id) + (r.paid ? "" : " · not paid yet") + "</span></li>").join("") + "</ul></details>" : "") + buttons(v) + "</article>";
  }

  // Vendors from most to least, for every event or just one. Vendors with nothing yet are listed too.
  function drawRank() {
    const ev = $("r-event").value, by = $("r-by").value;
    const rows = data.vendors.map((v) => {
      const mine = v.list.filter((r) => r.paid && (!ev || r.event === ev));
      return { name: v.name, bookings: mine.length, people: mine.reduce((s, r) => s + r.people, 0), sales: Math.round(mine.reduce((s, r) => s + r.total, 0) * 100) / 100 };
    }).sort((a, b) => b[by] - a[by] || b.sales - a.sales || b.people - a.people || a.name.localeCompare(b.name));
    // Vendors with the same number share a place
    $("rank").innerHTML = rows.map((r) => '<tr><th scope="row"><span class="place">' + (r[by] ? rows.findIndex((x) => x[by] === r[by]) + 1 : "–") + "</span>" + esc(r.name) + "</th><td>" + r.bookings + "</td><td>" + r.people + "</td><td>" + money(r.sales) + "</td></tr>").join("");
  }

  function draw() {
    const keep = (id, html) => { const v = $(id).value; $(id).innerHTML = html; if ([...$(id).options].some((o) => o.value === v)) $(id).value = v; };
    keep("c-event", opt("", "Any event") + data.events.map((e) => opt(e.slug, e.title + " (" + day(e.date) + ")")).join(""));
    keep("v-code", opt("", "No discount") + data.codes.map((c) => opt(c.code, c.code + " (" + off(c) + ")")).join(""));
    keep("v-page", opt("/events/", "All events") + data.events.map((e) => opt("/events/" + e.slug + "/", e.title + " (" + day(e.date) + ")")).join("") + opt("/", "Home page"));
    const booked = new Map(data.vendors.flatMap((v) => v.list).filter((r) => r.paid).sort((a, b) => b.event_date.localeCompare(a.event_date)).map((r) => [r.event, r.event_title + " (" + day(r.event_date) + ")"]));
    keep("r-event", opt("", "All events") + [...booked].map(([slug, title]) => opt(slug, title)).join(""));
    $("open-box").hidden = $("rank-box").hidden = !data.vendors.length;
    drawRank();
    $("codes").innerHTML = data.codes.map(codeCard).join("");
    $("vendors").innerHTML = data.vendors.map(vendorCard).join("");
  }
  const load = async () => { data = await api({ action: "list" }); draw(); };

  async function open(user) {
    say("");
    try { await load(); $("login").hidden = true; $("app").hidden = false; $("who").textContent = user.email; }
    catch (err) { say(err.message); }
  }

  function setCode(c) {
    editCode = c; $("code-form").reset(); $("code-saved").textContent = "";
    $("code-title").textContent = c ? "Edit " + c.code : "New promo code"; $("code-save").textContent = c ? "Save changes" : "Create code"; $("code-cancel").hidden = !c;
    $("c-code").readOnly = !!c;
    if (!c) return;
    // A code for a past event keeps that event while it's being edited.
    if (c.event && ![...$("c-event").options].some((o) => o.value === c.event)) $("c-event").insertAdjacentHTML("beforeend", opt(c.event, c.event_title));
    $("c-code").value = c.code; $("c-kind").value = c.kind; $("c-amount").value = c.amount; $("c-event").value = c.event; $("c-expires").value = c.expires; $("c-max").value = c.max_uses || "";
    $("code-form").scrollIntoView({ block: "start" }); $("c-amount").focus();
  }
  function setVendor(v) {
    editVendor = v; $("vendor-form").reset(); $("vendor-saved").textContent = "";
    $("vendor-title").textContent = v ? "Edit " + v.name : "New vendor link"; $("vendor-save").textContent = v ? "Save changes" : "Create link"; $("vendor-cancel").hidden = !v;
    if (!v) return;
    $("v-name").value = v.name; $("v-code").value = v.code; $("vendor-form").scrollIntoView({ block: "start" }); $("v-name").focus();
  }
  $("code-cancel").addEventListener("click", () => setCode(null));
  $("vendor-cancel").addEventListener("click", () => setVendor(null));
  $("v-page").addEventListener("change", draw);
  $("r-event").addEventListener("change", drawRank);
  $("r-by").addEventListener("change", drawRank);

  $("code-form").addEventListener("submit", async (e) => {
    e.preventDefault(); say(""); $("code-save").disabled = true;
    const code = $("c-code").value.toUpperCase().replace(/\s+/g, "");
    try {
      await api({ action: "save-code", edit: !!editCode, on: editCode ? editCode.on : true, code, kind: $("c-kind").value, amount: $("c-amount").value, event: $("c-event").value, expires: $("c-expires").value, max_uses: $("c-max").value });
      await load(); setCode(null); $("code-saved").textContent = code + " is saved.";
    } catch (err) { say(err.message); }
    $("code-save").disabled = false;
  });
  $("vendor-form").addEventListener("submit", async (e) => {
    e.preventDefault(); say(""); $("vendor-save").disabled = true;
    const name = $("v-name").value.trim();
    try {
      await api({ action: "save-vendor", slug: editVendor ? editVendor.slug : "", on: editVendor ? editVendor.on : true, name, code: $("v-code").value });
      await load(); setVendor(null); $("vendor-saved").textContent = name + "'s link is ready to copy below.";
    } catch (err) { say(err.message); }
    $("vendor-save").disabled = false;
  });

  async function act(e, isCode) {
    const b = e.target.closest("[data-act]"); if (!b) return;
    const box = b.closest("article"), key = box.dataset.key;
    const x = isCode ? data.codes.find((c) => c.code === key) : data.vendors.find((v) => v.slug === key);
    if (b.dataset.act === "copy") {
      try { await navigator.clipboard.writeText(linkFor(x)); b.textContent = "Copied"; } catch { box.querySelector(".vlink input").select(); b.textContent = "Press and hold to copy"; }
      setTimeout(() => (b.textContent = "Copy"), 1800); return;
    }
    if (b.dataset.act === "edit") return isCode ? setCode(x) : setVendor(x);
    if (b.dataset.act === "delete" && !b.dataset.sure) { b.dataset.sure = "1"; b.textContent = "Tap again to delete"; return; }
    say(""); b.disabled = true;
    try {
      if (b.dataset.act === "delete") await api(isCode ? { action: "delete-code", code: key } : { action: "delete-vendor", slug: key });
      else await api(isCode ? { ...x, action: "save-code", edit: true, on: !x.on } : { action: "save-vendor", slug: key, name: x.name, code: x.code, on: !x.on });
      if (isCode && editCode?.code === key) setCode(null);
      if (!isCode && editVendor?.slug === key) setVendor(null);
      await load();
    } catch (err) { say(err.message); b.disabled = false; }
  }
  $("codes").addEventListener("click", (e) => act(e, true));
  $("vendors").addEventListener("click", (e) => act(e, false));

  if (!identity) say("The login didn't load. Check your connection and refresh the page.");
  else {
    $("login-btn").addEventListener("click", () => identity.open("login"));
    identity.on("init", (user) => (user ? open(user) : showLogin()));
    identity.on("login", (user) => { identity.close(); open(user); });
    identity.on("logout", showLogin);
    identity.init();
  }
}

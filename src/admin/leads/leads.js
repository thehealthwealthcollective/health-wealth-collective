// Ad leads page: who signed up on each landing page, and the links to use in ads.
{
  const $ = (id) => document.getElementById(id), identity = window.netlifyIdentity;
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  const say = (m) => { $("alert").textContent = m; $("alert").hidden = !m; if (m) $("alert").scrollIntoView({ block: "center" }); };
  const when = (iso, extra) => new Date(iso).toLocaleString("en-US", { timeZone: "America/Los_Angeles", month: "short", day: "numeric", hour: "numeric", minute: "2-digit", ...extra });
  // Meta shortens its own names
  const SOURCES = { ig: "Instagram", fb: "Facebook", msg: "Messenger", an: "Audience Network", th: "Threads" };
  const source = (l) => SOURCES[l.source] || l.source;
  const from = (l) => [source(l), l.campaign, l.content].filter(Boolean).join(" · ");
  let data = { pages: [], leads: [] };
  const pageName = (slug) => (data.pages.find((p) => p.slug === slug) || { name: slug }).name;
  const shown = () => data.leads.filter((l) => !$("filter").value || l.page === $("filter").value);

  async function api(body) {
    const user = identity.currentUser();
    const token = user && (await user.jwt().catch(() => null)); // refreshes the login when it's about to run out
    if (!token) { showLogin(); throw new Error("Please log in again."); }
    const r = await fetch("/api/leads", { method: "POST", headers: { "Content-Type": "application/json", Authorization: "Bearer " + token }, body: JSON.stringify(body) });
    const d = await r.json().catch(() => ({}));
    if (r.status === 401) showLogin();
    if (!r.ok) throw new Error(d.error || "Something went wrong. Please try again.");
    return d;
  }

  function showLogin() { $("app").hidden = true; $("login").hidden = false; $("who").textContent = ""; }

  const row = (l) =>
    '<article class="lead-row" data-id="' + esc(l.id) + '" data-page="' + esc(l.page) + '"><b>' + esc(l.name) + "</b><time>" + esc(when(l.created_at)) + "</time>" +
    '<p><a href="mailto:' + esc(l.email) + '">' + esc(l.email) + "</a>" + (l.phone ? ' · <a href="tel:' + esc(l.phone.replace(/[^\d+]/g, "")) + '">' + esc(l.phone) + "</a>" : "") + "</p>" +
    '<button class="link" data-remove>Remove</button>' +
    "<p>" + esc(pageName(l.page)) + (from(l) ? " · from " + esc(from(l)) : "") + "</p>" + (l.answers.length ? "<p>Interested in " + esc(l.answers.join(", ")) + "</p>" : "") + "</article>";

  function drawLeads() {
    const list = shown();
    $("csv").disabled = !list.length;
    $("leads").innerHTML = list.length ? list.map(row).join("") : '<div class="empty"><h3>No sign-ups yet</h3><p style="margin-bottom:0">People show up here as soon as they fill out the form on an ad page.</p></div>';
  }

  function draw() {
    const picked = $("filter").value, slugs = [...new Set([...data.pages.map((p) => p.slug), ...data.leads.map((l) => l.page)])];
    const count = (s) => data.leads.filter((l) => l.page === s).length;
    $("filter").innerHTML = '<option value="">All pages (' + data.leads.length + ")</option>" + slugs.map((s) => '<option value="' + esc(s) + '">' + esc(pageName(s)) + " (" + count(s) + ")</option>").join("");
    $("filter").value = slugs.includes(picked) ? picked : "";
    $("links").innerHTML = data.pages.map((p) => '<div class="hub-ev"><h3>' + esc(p.name) + '</h3><div class="copy-row"><code id="link-' + esc(p.slug) + '">' + esc(data.url + "/go/" + p.slug + "/") + '</code><button class="btn sm ghost" data-copy="link-' + esc(p.slug) + '">Copy</button></div></div>').join("") || '<p class="note">No ad pages are live yet.</p>';
    drawLeads();
  }

  async function open(user) {
    say("");
    try { data = await api({ action: "list" }); $("login").hidden = true; $("app").hidden = false; $("who").textContent = user.email; draw(); }
    catch (err) { say(err.message); }
  }

  $("filter").addEventListener("change", drawLeads);

  $("csv").addEventListener("click", () => {
    // A leading = + - @ would run as a formula in a spreadsheet, except in a plain phone number
    const cell = (v) => { v = String(v ?? ""); if (/^[=+\-@\t]/.test(v) && !/^\+[\d\s().-]+$/.test(v)) v = "'" + v; return '"' + v.replace(/"/g, '""') + '"'; };
    const rows = [["Signed up", "Name", "Email", "Phone", "Interested in", "Page", "Source", "Campaign", "Ad"],
      ...shown().map((l) => [when(l.created_at, { year: "numeric" }), l.name, l.email, l.phone, l.answers.join(", "), pageName(l.page), source(l), l.campaign, l.content])];
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob(["\ufeff" + rows.map((r) => r.map(cell).join(",")).join("\r\n")], { type: "text/csv" }));
    a.download = "ad-leads.csv"; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  });

  document.addEventListener("click", async (e) => {
    const c = e.target.closest("[data-copy]"); if (!c) return;
    try { await navigator.clipboard.writeText($(c.dataset.copy).textContent); c.textContent = "Copied"; }
    catch { getSelection().selectAllChildren($(c.dataset.copy)); c.textContent = "Selected"; }
    setTimeout(() => (c.textContent = "Copy"), 2000);
  });

  // Removing is final, so it asks for a second tap.
  $("leads").addEventListener("click", async (e) => {
    const b = e.target.closest("[data-remove]"); if (!b) return;
    if (!b.dataset.sure) { b.dataset.sure = "1"; b.textContent = "Tap again to remove"; return; }
    const box = b.closest("article"); say(""); b.disabled = true;
    try { await api({ action: "remove", page: box.dataset.page, id: box.dataset.id }); data.leads = data.leads.filter((l) => l.page !== box.dataset.page || l.id !== box.dataset.id); draw(); }
    catch (err) { say(err.message); b.disabled = false; }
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

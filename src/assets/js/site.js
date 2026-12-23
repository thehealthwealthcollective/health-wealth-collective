(() => {
  const nav = document.getElementById("nav"), menu = document.getElementById("menu");
  if (menu) menu.addEventListener("click", () => {
    const open = nav.classList.toggle("open");
    menu.setAttribute("aria-expanded", open);
  });
  // Vendor links (?vendor=their-name on any page): remember who sent this visitor for 30 days, so the booking counts for them.
  const vendor = new URLSearchParams(location.search).get("vendor");
  if (/^[a-z0-9][a-z0-9-]{0,39}$/.test(vendor || "")) try { localStorage.setItem("hwc-vendor", JSON.stringify({ slug: vendor, at: Date.now() })); } catch {}
  // Prefill the lead form from ?interest= links (e.g. Reserve, waitlist buttons)
  const interest = new URLSearchParams(location.search).get("interest");
  if (interest) document.querySelectorAll("textarea[data-prefill]").forEach((t) => {
    if (!t.value) t.value = "I'm interested in: " + interest;
  });
})();

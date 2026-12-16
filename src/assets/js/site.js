(() => {
  const nav = document.getElementById("nav"), menu = document.getElementById("menu");
  if (menu) menu.addEventListener("click", () => {
    const open = nav.classList.toggle("open");
    menu.setAttribute("aria-expanded", open);
  });
  // Prefill the lead form from ?interest= links (e.g. Reserve, waitlist buttons)
  const interest = new URLSearchParams(location.search).get("interest");
  if (interest) document.querySelectorAll("textarea[data-prefill]").forEach((t) => {
    if (!t.value) t.value = "I'm interested in: " + interest;
  });
})();

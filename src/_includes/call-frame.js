(() => {
  // Calendly reports how tall its page is. Match the frame to it, so the
  // calendar never scrolls separately inside the page.
  const frame = document.getElementById("call-frame"), box = frame.parentElement;
  const url = new URL(frame.dataset.src, location.href);
  const calendly = /(^|\.)calendly\.com$/.test(url.hostname);
  if (calendly) {
    url.searchParams.set("embed_domain", location.hostname);
    url.searchParams.set("embed_type", "Inline");
  }
  // When a new step replaces the old one, start at its top.
  const toTop = () => {
    if (box.getBoundingClientRect().top < 0) box.scrollIntoView({ block: "start" });
  };
  let last = 0;
  if (calendly) addEventListener("message", (e) => {
    if (e.source !== frame.contentWindow || e.origin !== url.origin || !e.data) return;
    const { event, payload } = e.data;
    if (event === "calendly.page_height") {
      const h = parseInt(payload && payload.height, 10);
      if (!(h >= 300) || h === last) return; // tiny values are its loading spinner
      const newStep = last && Math.abs(h - last) > 150;
      last = h;
      frame.style.height = h + "px";
      // On phones, picking a day swaps the whole screen for the list of times.
      if (newStep && box.clientWidth < 650) toTop();
    } else if (event === "calendly.date_and_time_selected" || event === "calendly.event_scheduled") toTop();
  });
  frame.src = url.href;
})();

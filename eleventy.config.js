import fs from "node:fs";
import path from "node:path";
import matter from "gray-matter";
import * as si from "simple-icons";

export default function (eleventyConfig) {
  eleventyConfig.addPassthroughCopy("src/assets");
  eleventyConfig.addPassthroughCopy("src/uploads");
  eleventyConfig.addPassthroughCopy("src/admin");
  eleventyConfig.ignores.add("src/admin/**");

  // "Today" in California, so an event stays upcoming through its own day.
  const today = () => new Date(new Date().toLocaleDateString("en-CA", { timeZone: "America/Los_Angeles" }) + "T00:00:00Z");
  const byDate = (a, b) => a.date - b.date;
  const preview = !!process.env.HWC_PREVIEW;
  const live = (p) => !p.data.draft || (preview && p.data.sample);

  eleventyConfig.addCollection("events", (api) => api.getFilteredByGlob("src/events/*.md").filter(live).sort(byDate));
  eleventyConfig.addCollection("upcoming", (api) => api.getFilteredByGlob("src/events/*.md").filter((p) => live(p) && p.date >= today()).sort(byDate));
  eleventyConfig.addCollection("past", (api) => api.getFilteredByGlob("src/events/*.md").filter((p) => live(p) && p.date < today()).sort(byDate).reverse());
  eleventyConfig.addCollection("courses", (api) => api.getFilteredByGlob("src/courses/*.md").filter(live));
  eleventyConfig.addCollection("posts", (api) => api.getFilteredByGlob("src/updates/*.md").filter(live).sort(byDate).reverse());
  const byOrder = (a, b) => (Number(a.data.order) || 999) - (Number(b.data.order) || 999) || String(a.data.title).localeCompare(String(b.data.title));
  eleventyConfig.addCollection("spotlights", (api) => api.getFilteredByGlob("src/vendor-spotlights/*.md").filter((p) => !p.data.draft).sort(byOrder));
  eleventyConfig.addCollection("customPages", (api) => api.getFilteredByGlob("src/pages/*.md").filter((p) => !p.data.draft).sort(byOrder));
  eleventyConfig.addCollection("albums", (api) => api.getFilteredByGlob("src/gallery/*.md").filter(live).sort(byDate).reverse());

  const fmt = (o) => (d) => new Date(d).toLocaleDateString("en-US", { timeZone: "UTC", ...o });
  eleventyConfig.addFilter("day", fmt({ day: "2-digit" }));
  eleventyConfig.addFilter("mon", fmt({ month: "short" }));
  eleventyConfig.addFilter("year", fmt({ year: "numeric" }));
  eleventyConfig.addFilter("weekday", fmt({ weekday: "long" }));
  eleventyConfig.addFilter("longdate", fmt({ month: "long", day: "numeric", year: "numeric" }));
  eleventyConfig.addFilter("isoDate", (d) => new Date(d).toISOString().slice(0, 10));
  eleventyConfig.addFilter("isPast", (d) => new Date(d) < today());
  eleventyConfig.addFilter("price", (p) => (Number(p) > 0 ? "$" + Number(p) : "Free"));
  // The event a landing page is linked to, while it is still upcoming
  eleventyConfig.addFilter("eventFor", (items, slug) => (slug ? (items || []).find((e) => e.page.fileSlug === String(slug).replace(/^\d{4}-\d{2}-\d{2}-/, "")) : null));
  eleventyConfig.addFilter("withPhotos", (albums) => (albums || []).filter((a) => (a.data.photos || []).length));
  eleventyConfig.addFilter("evslug", (s) => String(s || "").replace(/^\d{4}-\d{2}-\d{2}-/, ""));
  eleventyConfig.addFilter("limit", (arr, n) => (arr || []).slice(0, n));
  eleventyConfig.addFilter("json", (v) => JSON.stringify(v).replace(/</g, "\\u003c"));
  eleventyConfig.addFilter("fromPrice", (passes) => {
    const paid = (passes || []).map((p) => Number(p.price) || 0).filter((n) => n > 0);
    if (paid.length) return "From $" + Math.min(...paid);
    return (passes || []).length ? "Free" : "";
  });
  // Add-ons guests can put on their ticket. One without a price yet is left out, so it can't be given away by accident.
  const addonList = (addons) => (addons || []).filter((x, i, all) => x && x.name && x.price != null && x.price !== "" && Number(x.price) >= 0 && all.findIndex((y) => y && y.name === x.name) === i)
    .map((x) => ({ name: String(x.name).trim(), price: Number(x.price), description: x.description || "", capacity: Number(x.capacity) || 0, for: ["Vendor tickets", "Attendee tickets"].includes(x.offer_to) ? x.offer_to.split(" ")[0] : "" }));
  eleventyConfig.addFilter("addonList", addonList);
  // Public event data used by the calendar and the booking form (no vendor-only fields).
  eleventyConfig.addFilter("publicEvents", (items) =>
    (items || []).map((e) => ({
      slug: e.page.fileSlug, url: e.url, title: e.data.title, date: new Date(e.date).toISOString().slice(0, 10),
      time: e.data.time || "", location: e.data.location || "", summary: e.data.summary || "",
      registration_open: e.data.registration_open !== false,
      passes: (e.data.passes || []).map((p) => ({ name: p.name, price: Number(p.price) || 0, description: p.description || "", limited: Number(p.capacity) > 0, vendor: p.ticket_for === "Vendor", all_included: !!p.all_included })),
      addons: addonList(e.data.addons).map(({ capacity, ...x }) => x),
    })));
  // Social media links: platform icons come from Simple Icons (CC0). LinkedIn and personal sites use a plain globe icon.
  const ICONS = { Instagram: si.siInstagram, Facebook: si.siFacebook, TikTok: si.siTiktok, YouTube: si.siYoutube, X: si.siX, Threads: si.siThreads, Pinterest: si.siPinterest, Spotify: si.siSpotify, "Apple Podcasts": si.siApplepodcasts, Snapchat: si.siSnapchat };
  const LINK_ICON = '<g fill="none" stroke="currentColor" stroke-width="1.8"><circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c2.5 2.7 3.8 5.7 3.8 9s-1.3 6.3-3.8 9c-2.5-2.7-3.8-5.7-3.8-9S9.5 5.7 12 3Z"/></g>';
  const socialList = (site) => (site.socials || []).filter((s) => s && s.url && !s.hidden);
  eleventyConfig.addFilter("socials", (site) => socialList(site));
  eleventyConfig.addFilter("socialUrl", (site, platform) => (socialList(site).find((s) => s.platform === platform) || {}).url || "");
  eleventyConfig.addFilter("socialIcon", (platform) => {
    const ic = ICONS[platform];
    return `<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" focusable="false" fill="currentColor">${ic ? `<path d="${ic.path}"/>` : LINK_ICON}</svg>`;
  });
  // FAQ answers: plain text with [links](url) allowed
  const esc = (t) => String(t || "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  eleventyConfig.addFilter("md", (t) => esc(t).replace(/\[([^\]]+)\]\(((?:https?:\/\/|\/|mailto:)[^)\s]+)\)/g, '<a href="$2">$1</a>').replace(/^/, '<p class="typed">').concat("</p>"));
  eleventyConfig.addFilter("visibleQuotes", (items) => (items || []).filter((x) => x && x.quote && !x.hidden));
  // Longer text boxes (Markdown): single line breaks and extra blank lines show as typed. The dashboard saves each extra
  // blank line as two more newlines. (A zero-width space keeps the empty line open.) Keep in step with typedMarkdown in src/admin/preview.js.
  const typedMarkdown = (t) => t.replace(/```[\s\S]*?```|([^\n])(\n{4,})(?=[^\n])/g, (m, before, gap) => (gap ? before + "\n\n" + "\u200b\n\n".repeat(Math.floor(gap.length / 2) - 1) : m));
  eleventyConfig.amendLibrary("md", (md) => {
    md.set({ breaks: true });
    md.core.ruler.after("normalize", "typed_spacing", (state) => { state.src = typedMarkdown(state.src); });
  });
  // Vendor spotlights for one event (relation values may include the date prefix)
  eleventyConfig.addFilter("spotlightsFor", (items, eventSlug) => (items || []).filter((v) => (v.data.events || []).some((e) => String(e).replace(/^\d{4}-\d{2}-\d{2}-/, "") === eventSlug)));
  eleventyConfig.addFilter("featured", (items) => (items || []).filter((v) => v.data.featured));
  eleventyConfig.addFilter("handle", (u) => { const m = String(u || "").match(/instagram\.com\/([^/?#]+)/i); return m ? "@" + m[1] : String(u || "").replace(/^https?:\/\/(www\.)?/, "").replace(/\/$/, ""); });
  eleventyConfig.addGlobalData("preview", preview);
  eleventyConfig.addShortcode("year", () => String(new Date().getFullYear()));

  // After each build, write private data the serverless functions need (never published to the site).
  eleventyConfig.on("eleventy.after", ({ dir, directories }) => {
    // Social icons for the dashboard's live preview of Contact & links
    const icons = Object.fromEntries(["Instagram", "Facebook", "TikTok", "YouTube", "X", "Threads", "Pinterest", "Spotify", "Apple Podcasts", "Snapchat", "LinkedIn", "Website"].map((p) => [p, eleventyConfig.getFilter("socialIcon")(p)]));
    const outDir = (directories && directories.output) || dir.output;
    fs.mkdirSync(path.join(outDir, "admin"), { recursive: true });
    fs.writeFileSync(path.join(outDir, "admin", "social-icons.js"), "window.HWC_ICONS=" + JSON.stringify(icons) + ";\n");

    const out = path.resolve("netlify/functions/_data");
    fs.mkdirSync(out, { recursive: true });
    const site = JSON.parse(fs.readFileSync("src/_data/site.json", "utf8"));
    const events = fs.readdirSync("src/events").filter((f) => f.endsWith(".md")).map((f) => {
      const { data, content } = matter(fs.readFileSync(path.join("src/events", f), "utf8"));
      const slug = f.replace(/\.md$/, "").replace(/^\d{4}-\d{2}-\d{2}-/, "");
      const date = data.date instanceof Date ? data.date.toISOString().slice(0, 10) : String(data.date);
      return { slug, title: data.title, date, time: data.time || "", location: data.location || "",
        address: data.address || "", includes: data.includes || [], dress_code: data.dress_code || "",
        what_to_bring: data.what_to_bring || "", draft: !!data.draft && !(process.env.HWC_PREVIEW && data.sample),
        registration_open: data.registration_open !== false,
        capacity: Number(data.capacity) || 0,
        passes: (data.passes || []).map((p) => ({ name: p.name, price: Number(p.price) || 0, capacity: Number(p.capacity) || 0, kids_only: !!p.kids_only, vendor: p.ticket_for === "Vendor", all_included: !!p.all_included })),
        addons: addonList(data.addons) };
    });
    fs.writeFileSync(path.join(out, "events.json"), JSON.stringify({ events }, null, 1));
    // Landing pages for ads: /api/lead only accepts sign-ups for these
    const landing = !fs.existsSync("src/landing") ? [] : fs.readdirSync("src/landing").filter((f) => f.endsWith(".md")).map((f) => {
      const { data } = matter(fs.readFileSync(path.join("src/landing", f), "utf8"));
      return { slug: f.replace(/\.md$/, ""), name: data.name || data.title, phone: data.phone_field || "Optional", draft: !!data.draft };
    }).filter((p) => !p.draft);
    fs.writeFileSync(path.join(out, "landing.json"), JSON.stringify({ pages: landing }, null, 1));
    fs.writeFileSync(path.join(out, "settings.json"), JSON.stringify({
      name: site.name, email: site.email, url: site.url, phone: site.phone || "",
      confirmation_note: site.confirmation_note || "" }, null, 1));
  });

  return {
    dir: { input: "src", includes: "_includes", data: "_data", output: "_site" },
    markdownTemplateEngine: "njk",
    htmlTemplateEngine: "njk",
  };
}

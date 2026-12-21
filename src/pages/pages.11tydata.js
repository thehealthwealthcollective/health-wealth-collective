// Pages created in the dashboard. A page gets /its-name/ unless that address belongs to a built-in page,
// in which case it lives at /pages/its-name/ so it can never break the rest of the site.
const RESERVED = new Set(["about", "events", "book", "gallery", "updates", "vendors", "contact", "faq", "call", "courses",
  "policies", "payments", "admin", "assets", "uploads", "thank-you", "api", "sitemap", "robots", "404", "pages", "index"]);
export default {
  layout: "custom.njk",
  eleventyComputed: {
    permalink: (data) => {
      if (data.draft) return false;
      const slug = data.page.fileSlug;
      return RESERVED.has(slug) ? `/pages/${slug}/` : `/${slug}/`;
    },
  },
};

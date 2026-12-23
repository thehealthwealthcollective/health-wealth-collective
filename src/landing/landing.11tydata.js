// Landing pages for ads. They're reached only from the ad's link, so search engines are told to skip them.
export default {
  layout: "landing.njk",
  bare: true,
  noindex: true,
  eleventyComputed: {
    permalink: (data) => (data.draft ? false : `/go/${data.page.fileSlug}/`),
    description: (data) => data.intro,
  },
};

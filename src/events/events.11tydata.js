export default {
  layout: "event.njk",
  eleventyComputed: {
    permalink: (data) =>
      data.page.inputPath.endsWith("index.njk") ? "/events/" : data.draft && !(process.env.HWC_PREVIEW && data.sample) ? false : `/events/${data.page.fileSlug}/`,
  },
};

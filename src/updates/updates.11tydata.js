export default {
  layout: "post.njk",
  eleventyComputed: {
    permalink: (data) =>
      data.page.inputPath.endsWith("index.njk") ? "/updates/" : data.draft && !(process.env.HWC_PREVIEW && data.sample) ? false : `/updates/${data.page.fileSlug}/`,
  },
};

export default {
  layout: "album.njk",
  eleventyComputed: {
    permalink: (data) =>
      data.page.inputPath.endsWith("index.njk") ? "/gallery/" : data.draft && !(process.env.HWC_PREVIEW && data.sample) ? false : `/gallery/${data.page.fileSlug}/`,
  },
};

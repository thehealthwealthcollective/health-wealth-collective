export default {
  layout: "course.njk",
  eleventyComputed: {
    permalink: (data) =>
      data.page.inputPath.endsWith("index.njk") ? "/courses/" : data.draft && !(process.env.HWC_PREVIEW && data.sample) ? false : `/courses/${data.page.fileSlug}/`,
  },
};

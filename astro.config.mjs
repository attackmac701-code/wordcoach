import { defineConfig } from "astro/config";

export default defineConfig({
  site: "https://wordcoach.io",
  // Fully static output: every page is pre-rendered at build time. The
  // homepage's interactive unscrambler runs entirely in the browser.
  output: "static",
  build: {
    // Inline tiny stylesheets to reduce render-blocking resources.
    inlineStylesheets: "auto",
  },
});

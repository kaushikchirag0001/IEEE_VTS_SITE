// @ts-check
import { defineConfig } from "astro/config";

// Set `site` to the final domain (e.g. https://ieee-vts-klu.vercel.app) for canonical URLs.
export default defineConfig({
  build: { inlineStylesheets: "auto" },
});

import { defineConfig } from "vite";

// Standalone static Wildcard build. The renderer's default build is unchanged.
export default defineConfig({
  base: "./",
  build: {
    outDir: "site-catch",
    rolldownOptions: { input: { catch: "catch.html" } },
    target: "es2022",
    chunkSizeWarningLimit: 1600
  }
});

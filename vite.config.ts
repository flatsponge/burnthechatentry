import { defineConfig } from "vite";

export default defineConfig({
  base: "./",
  build: {
    outDir: "site",
    target: "es2022",
    // Babylon includes WebGL shaders. No CDN dependencies, even in production.
    chunkSizeWarningLimit: 2800
  }
});

import { defineConfig } from "vite";

// Standalone static Wildcard build. The renderer's default build is unchanged.
export default defineConfig({
  base: "./",
  plugins: [{
    name: "catch-static-main-page",
    apply: "build",
    generateBundle: {
      order: "post",
      handler(_options, bundle) {
        const page=bundle["catch.html"];
        if(!page || page.type!=="asset")throw new Error("Missing compiled Catch page");
        this.emitFile({type:"asset", fileName:"index.html", source:page.source});
      }
    }
  }],
  build: {
    outDir: "site-catch",
    rolldownOptions: { input: { catch: "catch.html" } },
    target: "es2022",
    chunkSizeWarningLimit: 1600
  }
});

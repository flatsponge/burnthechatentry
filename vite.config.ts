import { defineConfig } from "vite";
import { modelConfig, oneButtonModel } from "./demo/crane/model-server.js";

// Do not use VITE_ variables for provider credentials. Only the model label
// is compiled into the client. The proxy is disabled in the default build.
const live = modelConfig(process.env);

export default defineConfig({
  base: "./",
  define: { __ONE_BUTTON_MODEL__: JSON.stringify(live?.model ?? "") },
  plugins: [oneButtonModel(process.env)],
  ...(live ? { server: { host: "127.0.0.1" }, preview: { host: "127.0.0.1" } } : {}),
  build: {
    outDir: live ? "site-live" : "site",
    rolldownOptions: { input: { main: "index.html", switchyard: "switchyard.html", recipes: "recipes.html" } },
    target: "es2022",
    // Babylon includes WebGL shaders. No CDN dependencies, even in production.
    chunkSizeWarningLimit: 2800
  }
});

/// <reference types="vitest/config" />
import { defineConfig } from "vite";
import solid from "vite-plugin-solid";

// In dev, /api is proxied to the FastAPI backend (uvicorn default port).
// In prod, `npm run build` -> dist/, and the backend serves it via STATIC_DIR.
export default defineConfig({
  plugins: [solid()],
  server: {
    port: 5173,
    proxy: { "/api": "http://127.0.0.1:8000" },
  },
  build: { target: "es2022" },
  // the tested core is framework-free: no DOM needed (vite-plugin-solid defaults to jsdom)
  test: { environment: "node" },
});

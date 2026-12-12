/// <reference types="vitest/config" />
import path from "node:path"
import tailwindcss from "@tailwindcss/vite"
import react from "@vitejs/plugin-react"
import { defineConfig } from "vite"

const API_SERVER = "http://127.0.0.1:8765"

// The Python server serves the built files from ../aether/web; `npm run dev` proxies the API to it.
export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: { "@": path.resolve(import.meta.dirname, "./src") },
  },
  build: {
    outDir: "../aether/web",
    emptyOutDir: true,
    // The built UI is committed and redistributed, so the licenses of everything bundled into it must travel along.
    license: { fileName: "third-party-licenses.md" },
  },
  server: {
    // changeOrigin: the Python server only answers requests addressed to localhost:8765.
    proxy: { "/api": { target: API_SERVER, changeOrigin: true } },
  },
  test: {
    environment: "jsdom",
    setupFiles: ["./src/test/setup.ts"],
    restoreMocks: true,
  },
})

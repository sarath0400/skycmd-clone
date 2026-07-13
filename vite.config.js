import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  build: {
    outDir: "dist",
  },
  server: {
    // In local dev the React dev-server proxies /api to the Express server.
    proxy: {
      "/api": "http://localhost:5000",
    },
  },
});

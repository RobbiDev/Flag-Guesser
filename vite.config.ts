/// <reference types="vitest" />
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  // big json (the war graph, the map data) loads as JSON.parse of a string, which parses much
  // faster than the same data as a javascript object literal
  json: { stringify: true },
  build: {
    rollupOptions: {
      output: {
        // libraries and scenario data change rarely: their own files, cached between updates
        manualChunks(id) {
          if (id.includes("node_modules")) return "vendor";
          if (id.includes("/src/scenarios/")) return "scenario";
          return undefined;
        },
      },
    },
    chunkSizeWarningLimit: 900,
  },
  test: {
    include: ["src/**/*.test.ts", "tests/**/*.test.ts"],
    environment: "node",
    testTimeout: 60000,
  },
});

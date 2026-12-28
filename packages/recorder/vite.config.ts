import { defineConfig } from "vite";
export default defineConfig({ build: {
  lib: { entry: "src/script.ts", formats: ["iife"], name: "BugReplay", fileName: () => "recorder.js" } } });

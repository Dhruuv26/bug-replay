import { defineConfig } from "vite";
// "mpa" makes unknown paths return 404 instead of index.html
export default defineConfig({ appType: "mpa" });

import { defineConfig } from "vite";
const api = { target: "http://localhost:8787", changeOrigin: true };
export default defineConfig({ server: { port: 5174, strictPort: true, proxy: { "/admin": api, "/auth": api } } });

import { defineConfig } from "vite";

const server = {
  host: "127.0.0.1",
  port: 5173,
  strictPort: true,
  proxy: { "/api": "http://127.0.0.1:8888" },
};
export default defineConfig({ server, preview: server });

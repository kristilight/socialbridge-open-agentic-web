import { defineConfig, normalizePath } from "vite";
import { resolve } from "node:path";
import react from "@vitejs/plugin-react";
import evidenceHandler from "./api/evidence.js";
import searchHandler from "./api/search.js";

function officialSearch() {
  function middleware(req: Parameters<typeof searchHandler>[0], res: Parameters<typeof searchHandler>[1], next: () => void) {
    const path=req.url?.split("?")[0];
    if(path!=="/api/search" && path!=="/api/evidence")return next();
    const handler=path==="/api/search"?searchHandler:evidenceHandler;
    void handler(req, res).catch(() => {
      res.statusCode = 503;
      res.setHeader("Content-Type", "application/json; charset=utf-8");
      res.end(JSON.stringify({ error: "search_unavailable" }));
    });
  }
  return {
    name: "socialbridge-official-search",
    configureServer(server: import("vite").ViteDevServer) {
      server.middlewares.use(middleware);
    },
    configurePreviewServer(server: import("vite").PreviewServer) {
      server.middlewares.use(middleware);
    },
  };
}

export default defineConfig({
  plugins: [react(), officialSearch()],
  // Avoid a dev-server reload when the first lazy worker starts mid-chat.
  optimizeDeps:{include:["@huggingface/transformers"]},
  server: {
    fs: { deny: [
      normalizePath(resolve(import.meta.dirname,"coverage"))+"/**",
      "**/*.bundle", "**/*.patch",
      ".env", ".env.*", "*.{crt,pem}", "**/.git/**", "**/.agents/**", "**/.work-reliability/**",
      "**/{AGENTS*,MASTER_PROMPT*,competition-plan*,SocialBridge-*,TASKS,PROGRESS,DECISIONS,BUGS,TEST_REPORT,HACKATHON_SCORE}.md",
      "**/*.zip",
    ] },
    host: "127.0.0.1", port: 5173, strictPort: true, headers: { "Access-Control-Allow-Origin": "*" } },
  preview: { host: "127.0.0.1", port: 4173, strictPort: true, headers: { "Access-Control-Allow-Origin": "*" } },
});

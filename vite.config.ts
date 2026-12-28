import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import searchHandler from "./api/search.js";

function officialSearch() {
  function middleware(req: Parameters<typeof searchHandler>[0], res: Parameters<typeof searchHandler>[1], next: () => void) {
    if (req.url?.split("?")[0] !== "/api/search") return next();
    void searchHandler(req, res).catch(() => {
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
  server: {
    fs: { deny: [
      ".env", ".env.*", "*.{crt,pem}", "**/.git/**", "**/.agents/**", "**/.work-reliability/**",
      "**/{AGENTS*,MASTER_PROMPT*,competition-plan*,SocialBridge-*,TASKS,PROGRESS,DECISIONS,BUGS,TEST_REPORT,HACKATHON_SCORE}.md",
      "**/*.zip",
    ] },
    host: "127.0.0.1", port: 5173, strictPort: true, headers: { "Access-Control-Allow-Origin": "*" } },
  preview: { host: "127.0.0.1", port: 4173, strictPort: true, headers: { "Access-Control-Allow-Origin": "*" } },
});

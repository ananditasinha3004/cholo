import { defineConfig } from "vite";
import { routeReports } from "./feedback/plugin.ts";

export default defineConfig({
  plugins: [
    routeReports(),
    {
      name: "preview-catalogue",
      configurePreviewServer(server) {
        server.middlewares.use((req, res, next) => {
          // The catalogue loader decompresses these files itself. Vite otherwise
          // marks .gz as HTTP compression, so the browser would decode them first.
          if (/^\/(stops|roads)-[^/?]+\.gz(\?|$)/.test(req.url ?? "")) {
            res.setHeader("Content-Type", "application/gzip");
            res.setHeader("Content-Encoding", "identity");
          }
          next();
        });
      },
    },
    {
      name: "early-catalogue",
      apply: "build",
      transformIndexHtml(html, ctx) {
        const tag =
          '<link rel="preload" as="fetch" crossorigin href="/stops-c4f14ab0-v2.gz">';
        const launch = ctx.path.endsWith("search.html")
          ? tag
          : `<script>if(location.hostname==="cholo.ananditaa.xyz"){const link=document.createElement("link");link.rel="preload";link.as="fetch";link.crossOrigin="anonymous";link.href="/stops-c4f14ab0-v2.gz";document.head.append(link)}</script>`;
        return html.replace("<head>", "<head>" + launch);
      },
    },
  ],
  build: {
    rolldownOptions: { input: ["index.html", "search.html"] },
  },
});

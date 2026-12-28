import { defineConfig } from "vite";
import { routeReports } from "./feedback/plugin.ts";

export default defineConfig({
  plugins: [
    routeReports(),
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

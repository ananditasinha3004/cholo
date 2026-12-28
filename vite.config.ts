import { defineConfig } from "vite";
import { routeReports } from "./feedback/plugin.ts";

export default defineConfig({ plugins: [routeReports()] });

import fs from "node:fs";
import path from "node:path";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { generateStaticRoutes } from "./scripts/generate-static-routes.mjs";
import { overridesForPublish } from "./scripts/lib/overrides-publish.mjs";

// https://vite.dev/config/
export default defineConfig({
  plugins: [
    react(),
    {
      name: "copy-spa-fallback",
      async closeBundle() {
        const indexPath = path.resolve("dist/index.html");
        const fallbackPath = path.resolve("dist/404.html");
        fs.copyFileSync(indexPath, fallbackPath);

        await generateStaticRoutes(path.resolve("dist"));

        const overridesPath = path.resolve("dist/overrides.json");
        if (fs.existsSync(overridesPath)) {
          const overrides = JSON.parse(fs.readFileSync(overridesPath, "utf8"));
          fs.writeFileSync(
            overridesPath,
            `${JSON.stringify(overridesForPublish(overrides), null, 2)}\n`,
            "utf8"
          );
        }
      },
    },
  ],
});

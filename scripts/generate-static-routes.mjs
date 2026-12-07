import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { loadPublicStaticRoutePaths } from "./lib/public-route-paths.mjs";
import { patchIndexHtmlSeo } from "./lib/patch-index-html.mjs";
import { pageSeoForState, pageSeoStateFromPathname } from "../src/pageSeo.js";

const DEFAULT_DIST = path.resolve("dist");

async function ensureRouteHtml(distDir, routePath, templateHtml) {
  const { title, description, pathname } = pageSeoForState(pageSeoStateFromPathname(routePath));
  const html = patchIndexHtmlSeo(templateHtml, { title, description, pathname });

  const segments = routePath.replace(/^\//, "").split("/");
  const outDir = path.join(distDir, ...segments);
  await fs.mkdir(outDir, { recursive: true });
  await fs.writeFile(path.join(outDir, "index.html"), html, "utf8");
}

export async function generateStaticRoutes(distDir = DEFAULT_DIST) {
  const indexPath = path.join(distDir, "index.html");
  const templateHtml = await fs.readFile(indexPath, "utf8");
  const routePaths = await loadPublicStaticRoutePaths();

  await Promise.all(routePaths.map((routePath) => ensureRouteHtml(distDir, routePath, templateHtml)));

  console.log(
    `Wrote static route HTML shells (routes=${routePaths.length}, dist=${path.relative(process.cwd(), distDir) || "."})`
  );
}

const thisFile = fileURLToPath(import.meta.url);
if (process.argv[1] && path.resolve(process.argv[1]) === thisFile) {
  const distArg = process.argv[2];
  generateStaticRoutes(distArg ? path.resolve(distArg) : DEFAULT_DIST).catch((error) => {
    console.error(error);
    process.exit(1);
  });
}
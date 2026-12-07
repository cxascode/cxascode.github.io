import fs from "node:fs/promises";
import path from "node:path";

import { EXTERNAL_SITEMAP_URLS, PUBLIC_SITEMAP_DIALOG_PATHS } from "./lib/site-feature-policy.mjs";
import { loadSitemapRelativePaths } from "./lib/public-route-paths.mjs";

const SITE_ORIGIN = "https://cxascode.github.io";
const PUBLIC_DIR = path.resolve("public");
const lastmod = new Date().toISOString().slice(0, 10);

function buildSitemap(urls) {
  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls
  .map(
    (loc) => `  <url>
    <loc>${loc}</loc>
    <lastmod>${lastmod}</lastmod>
  </url>`
  )
  .join("\n")}
</urlset>
`;

  const txt = `${urls.join("\n")}\n`;
  return { xml, txt };
}

async function write() {
  const relativePaths = await loadSitemapRelativePaths();
  const urls = [
    ...relativePaths.map((routePath) => `${SITE_ORIGIN}${routePath}`),
    ...EXTERNAL_SITEMAP_URLS,
  ];
  const resourceCount = relativePaths.length - PUBLIC_SITEMAP_DIALOG_PATHS.length - 1;
  const { xml, txt } = buildSitemap(urls);

  await fs.mkdir(path.join(PUBLIC_DIR, "seo"), { recursive: true });
  await Promise.all([
    fs.writeFile(path.join(PUBLIC_DIR, "sitemap.xml"), xml, "utf8"),
    fs.writeFile(path.join(PUBLIC_DIR, "seo", "sitemap.xml"), xml, "utf8"),
    fs.writeFile(path.join(PUBLIC_DIR, "sitemap.txt"), txt, "utf8"),
    fs.writeFile(path.join(PUBLIC_DIR, ".nojekyll"), "", "utf8"),
  ]);

  console.log(
    `Wrote sitemaps (lastmod=${lastmod}, urls=${urls.length}, resources=${resourceCount})`
  );
}

write();
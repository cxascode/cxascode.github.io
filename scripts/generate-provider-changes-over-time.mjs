#!/usr/bin/env node
/**
 * Build public/release-notes-data/release/provider-changes-over-time.html from manifests.
 */
import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { buildProviderChangesPayload } from "./lib/provider-changes-payload.mjs";
import {
  loadReleaseMappingManifests,
  RELEASE_MAPPING_DIR,
} from "./lib/release-mapping-search-index.mjs";

const TEMPLATE_PATH = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "lib/provider-changes-over-time.template.html"
);
const OUTPUT_PATH = path.join(RELEASE_MAPPING_DIR, "provider-changes-over-time.html");

async function main() {
  const manifests = await loadReleaseMappingManifests();
  if (manifests.length === 0) {
    throw new Error("No release manifests found under public/release-notes-data/release");
  }

  const siteOrigin = String(process.env.CXASCODE_SITE_ORIGIN || "https://cxascode.github.io").replace(
    /\/$/,
    ""
  );
  const payload = {
    ...buildProviderChangesPayload(manifests),
    generated_at: new Date().toISOString(),
    site_origin: siteOrigin,
  };
  const dataJson = JSON.stringify(payload);
  const template = await fs.readFile(TEMPLATE_PATH, "utf8");
  if (!template.includes("__DATA_JSON__")) {
    throw new Error("Template missing __DATA_JSON__ placeholder");
  }
  const html = template.replace("__DATA_JSON__", dataJson);
  await fs.writeFile(OUTPUT_PATH, html, "utf8");
  console.log(
    `Wrote ${OUTPUT_PATH} (${manifests.length} releases, ${payload.unique_summary} focused packages, ${payload.unique_all} all-PR packages).`
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
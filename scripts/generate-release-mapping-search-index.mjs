#!/usr/bin/env node
/**
 * Rebuild public/release-notes-data/release/search-index.json from committed manifests.
 * Primary publish path is cxascode/releasenotes (ships search-index.json with manifests).
 * Use this script locally when manifests landed without the index, or to refresh after verify failure.
 */
import fs from "node:fs/promises";

import {
  SEARCH_INDEX_PATH,
  buildSearchIndexPayload,
  loadReleaseMappingManifests,
} from "./lib/release-mapping-search-index.mjs";

async function main() {
  const manifests = await loadReleaseMappingManifests();
  const payload = buildSearchIndexPayload(manifests);

  await fs.writeFile(SEARCH_INDEX_PATH, `${JSON.stringify(payload)}\n`, "utf8");
  console.log(
    `Wrote ${SEARCH_INDEX_PATH} (${manifests.length} releases, ${payload.entry_count} contribution rows).`
  );
}

await main();
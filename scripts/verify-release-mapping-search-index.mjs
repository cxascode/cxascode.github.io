#!/usr/bin/env node
/**
 * Ensures committed search-index.json matches release/*.json manifests.
 * The releasenotes repo publishes search-index.json; this gate catches drift on the website repo.
 */
import fs from "node:fs/promises";

import {
  SEARCH_INDEX_PATH,
  loadReleaseMappingManifests,
  searchIndexMatchesManifests,
} from "./lib/release-mapping-search-index.mjs";

async function main() {
  const manifests = await loadReleaseMappingManifests();

  let committed;
  try {
    const raw = await fs.readFile(SEARCH_INDEX_PATH, "utf8");
    committed = JSON.parse(raw);
  } catch (error) {
    if (error && typeof error === "object" && error.code === "ENOENT") {
      console.error(
        `Missing ${SEARCH_INDEX_PATH}. Publish from cxascode/releasenotes or run: npm run generate-release-mapping-search-index`
      );
      process.exit(1);
    }
    throw error;
  }

  const errors = searchIndexMatchesManifests(committed, manifests);
  if (errors.length === 0) {
    console.log(
      `release-mapping search-index verified (${manifests.length} releases, ${committed.entry_count} entries).`
    );
    return;
  }

  console.error("release-mapping search-index is out of date:");
  for (const message of errors) {
    console.error(`  - ${message}`);
  }
  console.error(
    "Fix: merge search-index.json from releasenotes publish, or run: npm run generate-release-mapping-search-index"
  );
  process.exit(1);
}

await main();
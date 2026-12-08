import fs from "node:fs/promises";
import path from "node:path";

export const MANIFEST_SCHEMA = "gra.releaseShipping.v1";
export const INDEX_SCHEMA = "gra.releaseMappingSearch.v1";
export const LEGACY_INDEX_SCHEMA = "gra.releaseShippingSearch.v1";

export const RELEASE_MAPPING_DIR = path.resolve(
  import.meta.dirname,
  "../../public/release-notes-data/release"
);
export const SEARCH_INDEX_PATH = path.join(RELEASE_MAPPING_DIR, "search-index.json");

export function parseJiraKeys(raw) {
  if (raw == null) return [];
  const text = String(raw).trim();
  if (!text) return [];
  return text
    .split(",")
    .map((part) => part.trim())
    .filter(Boolean);
}

export function parseProviderPackages(raw) {
  if (!Array.isArray(raw)) return [];
  const unique = new Set();
  for (const item of raw) {
    const slug = String(item || "").trim();
    if (slug) unique.add(slug);
  }
  return [...unique].sort((a, b) => a.localeCompare(b));
}

export async function loadReleaseMappingManifests(releaseDir = RELEASE_MAPPING_DIR) {
  const names = await fs.readdir(releaseDir);
  const manifests = [];

  for (const name of names) {
    if (!/^v\d+\.\d+\.\d+\.json$/i.test(name)) continue;
    const filePath = path.join(releaseDir, name);
    const raw = await fs.readFile(filePath, "utf8");
    const data = JSON.parse(raw);
    if (data?.schema !== MANIFEST_SCHEMA) {
      throw new Error(`${name}: expected schema ${MANIFEST_SCHEMA}`);
    }
    manifests.push(data);
  }

  manifests.sort((a, b) => {
    const av = String(a.version || "");
    const bv = String(b.version || "");
    return bv.localeCompare(av, undefined, { numeric: true });
  });

  return manifests;
}

export function buildSearchIndexEntries(manifests) {
  const entries = [];

  for (const manifest of manifests) {
    const release = String(manifest.version || "").trim();
    const releaseUrl = String(manifest.release_url || "").trim();
    const releasedAt = String(manifest.release_merge_pull_request?.merged_at || "").trim();

    for (const row of manifest.contributions || []) {
      const pr = row?.pull_request;
      const prNumber = Number(pr?.number);
      if (!Number.isFinite(prNumber)) continue;

      const entry = {
        release,
        release_url: releaseUrl,
        released_at: releasedAt,
        pr: prNumber,
        pr_url: String(pr?.url || "").trim(),
        title: String(pr?.title || "").trim(),
        merged_at: String(pr?.merged_at || "").trim(),
        jira_keys: parseJiraKeys(row?.jira_key),
        provider_packages: parseProviderPackages(row?.provider_packages),
      };
      if (row?.provider_package_sweep) {
        entry.provider_package_sweep = true;
      }
      entries.push(entry);
    }
  }

  return entries;
}

function normalizeEntryForCompare(row) {
  const normalized = {
    release: String(row?.release || "").trim(),
    release_url: String(row?.release_url || "").trim(),
    released_at: String(row?.released_at || "").trim(),
    pr: Number(row?.pr),
    pr_url: String(row?.pr_url || "").trim(),
    title: String(row?.title || "").trim(),
    merged_at: String(row?.merged_at || "").trim(),
    jira_keys: Array.isArray(row?.jira_keys)
      ? row.jira_keys.map((key) => String(key || "").trim()).filter(Boolean)
      : [],
    provider_packages: parseProviderPackages(row?.provider_packages),
  };
  if (row?.provider_package_sweep) {
    normalized.provider_package_sweep = true;
  }
  return normalized;
}

export function buildReleaseSummariesFromManifests(manifests) {
  return manifests.map((manifest) => {
    const version = String(manifest.version || "").trim();
    const contributions = Array.isArray(manifest.contributions) ? manifest.contributions : [];
    const jiraIssueKeys = new Set();

    let jiraLinkedPrCount = 0;
    for (const row of contributions) {
      const keys = parseJiraKeys(row?.jira_key);
      if (keys.length === 0) continue;
      jiraLinkedPrCount += 1;
      for (const key of keys) jiraIssueKeys.add(key);
    }

    return {
      version,
      release_url: String(manifest.release_url || "").trim(),
      released_at: String(manifest.release_merge_pull_request?.merged_at || "").trim(),
      pr_count: contributions.length,
      jira_linked_pr_count: jiraLinkedPrCount,
      jira_issue_count: jiraIssueKeys.size,
    };
  });
}

export function buildSearchIndexPayload(manifests, { generatedAt = new Date().toISOString() } = {}) {
  const entries = buildSearchIndexEntries(manifests);
  return {
    schema: INDEX_SCHEMA,
    generated_at: generatedAt,
    release_count: manifests.length,
    entry_count: entries.length,
    releases: buildReleaseSummariesFromManifests(manifests),
    entries,
  };
}

function sortEntries(entries) {
  return [...entries].sort((a, b) => {
    const releaseCompare = String(a.release).localeCompare(
      String(b.release),
      undefined,
      { numeric: true }
    );
    if (releaseCompare !== 0) return releaseCompare;
    return Number(a.pr) - Number(b.pr);
  });
}

function normalizeReleaseSummaryForCompare(row) {
  return {
    version: String(row?.version || "").trim(),
    release_url: String(row?.release_url || "").trim(),
    released_at: String(row?.released_at || "").trim(),
    pr_count: Number(row?.pr_count),
    jira_linked_pr_count: Number(row?.jira_linked_pr_count),
    jira_issue_count: Number(row?.jira_issue_count),
  };
}

export function normalizeSearchIndexForCompare(payload) {
  if (!payload || typeof payload !== "object") {
    return {
      schema: "",
      release_count: -1,
      entry_count: -1,
      releases: [],
      entries: [],
    };
  }

  const schema = String(payload.schema || "").trim();
  const entries = Array.isArray(payload.entries) ? payload.entries : [];
  const releases = Array.isArray(payload.releases) ? payload.releases : [];

  return {
    schema,
    release_count: Number(payload.release_count),
    entry_count: Number(payload.entry_count),
    releases: releases.map(normalizeReleaseSummaryForCompare),
    entries: sortEntries(entries.map(normalizeEntryForCompare)),
  };
}

export function searchIndexMatchesManifests(committed, manifests) {
  const expected = normalizeSearchIndexForCompare(buildSearchIndexPayload(manifests));
  const actual = normalizeSearchIndexForCompare(committed);

  const errors = [];

  if (
    actual.schema !== INDEX_SCHEMA &&
    actual.schema !== LEGACY_INDEX_SCHEMA &&
    actual.schema !== expected.schema
  ) {
    errors.push(`schema: committed ${actual.schema || "(missing)"}, expected ${INDEX_SCHEMA}`);
  }

  if (actual.release_count !== expected.release_count) {
    errors.push(
      `release_count: committed ${actual.release_count}, expected ${expected.release_count}`
    );
  }

  if (actual.entry_count !== expected.entry_count) {
    errors.push(`entry_count: committed ${actual.entry_count}, expected ${expected.entry_count}`);
  }

  const actualReleasesJson = JSON.stringify(actual.releases);
  const expectedReleasesJson = JSON.stringify(expected.releases);
  if (actualReleasesJson !== expectedReleasesJson) {
    errors.push(
      "releases: committed search-index.json summary does not match manifests in release/*.json"
    );
  }

  const actualJson = JSON.stringify(actual.entries);
  const expectedJson = JSON.stringify(expected.entries);
  if (actualJson !== expectedJson) {
    errors.push("entries: committed search-index.json does not match manifests in release/*.json");
  }

  return errors;
}
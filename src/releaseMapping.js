import { RELEASE_NOTES_DATA_PATH } from "./releaseNotes.js";
import { publicDataUrl } from "./publicDataPaths.js";

const MAPPING_DATA_DIR = `${RELEASE_NOTES_DATA_PATH}/release`;
const SEARCH_INDEX_URL = publicDataUrl(MAPPING_DATA_DIR, "search-index.json");
const MANIFEST_INDEX_URL = publicDataUrl(MAPPING_DATA_DIR, "index.json");
export const PROVIDER_CHANGES_OVER_TIME_FILENAME = "cx-as-code-provider-changes-over-time.html";

export const PROVIDER_CHANGES_OVER_TIME_URL = publicDataUrl(
  MAPPING_DATA_DIR,
  "provider-changes-over-time.html"
);

export const PROVIDER_PACKAGE_SWEEP_THRESHOLD = 10;

export const PROVIDER_PACKAGE_SWEEP_LABEL = "10+ packages";

export const PROVIDER_PACKAGE_SWEEP_TOOLTIP = `This pull request changed files in more than ${PROVIDER_PACKAGE_SWEEP_THRESHOLD} registrar-backed provider subfolders (genesyscloud/<name>/). The folder list is omitted here and excluded from the release package summary.`;

export function providerPackageSweepTooltip(packageCount) {
  const count = Number(packageCount);
  if (Number.isFinite(count) && count > PROVIDER_PACKAGE_SWEEP_THRESHOLD) {
    return `${PROVIDER_PACKAGE_SWEEP_TOOLTIP} (${count} folders.)`;
  }
  return PROVIDER_PACKAGE_SWEEP_TOOLTIP;
}

export const RELEASE_MAPPING_DESCRIPTION =
  "Provider releases, merged dev pull requests, Jira issues linked in Atlassian, and provider repo package folders touched per PR. PRs that touch more than 10 folders show as 10+ packages. Package slugs (e.g. architect_flow) are not always the same as Terraform resource type names (e.g. genesyscloud_flow).";

const VERSION_QUERY_RE = /^v?\d+\.\d+\.\d+$/i;
const JIRA_QUERY_RE = /^[A-Z][A-Z0-9]+-\d+$/i;
const PR_QUERY_RE = /^#?\d+$/;

const SEARCH_INDEX_SCHEMAS = new Set([
  "gra.releaseMappingSearch.v1",
  "gra.releaseShippingSearch.v1",
]);

function normalizeQuery(raw) {
  return String(raw || "").trim();
}

function releaseToken(query) {
  const trimmed = normalizeQuery(query);
  if (!trimmed) return "";
  if (VERSION_QUERY_RE.test(trimmed)) {
    return trimmed.startsWith("v") || trimmed.startsWith("V")
      ? trimmed
      : `v${trimmed}`;
  }
  return "";
}

function prNumberFromQuery(query) {
  const trimmed = normalizeQuery(query);
  if (!PR_QUERY_RE.test(trimmed)) return null;
  const n = Number(trimmed.replace(/^#/, ""));
  return Number.isFinite(n) ? n : null;
}

function jiraKeyFromQuery(query) {
  const trimmed = normalizeQuery(query).toUpperCase();
  if (!trimmed) return "";
  if (JIRA_QUERY_RE.test(trimmed)) return trimmed;
  return "";
}

function parseProviderPackageQuery(query) {
  const trimmed = normalizeQuery(query);
  if (!trimmed) return { needle: "", pathSlug: "" };

  const pathMatch = trimmed.match(/genesyscloud\/([a-z0-9_]+)/i);
  const pathSlug = pathMatch ? pathMatch[1].toLowerCase() : "";

  return { needle: trimmed.toLowerCase(), pathSlug };
}

function queryMatchesPackageSweep(needle) {
  if (!needle) return false;
  if (needle === "sweep") return true;
  if (needle === "10+ packages" || needle === "10+ package" || needle === "10+") {
    return true;
  }
  return needle.includes("10+") && needle.includes("package");
}

function rowMatchesProviderPackageQuery(row, { needle, pathSlug }) {
  if (!needle && !pathSlug) return false;
  if (queryMatchesPackageSweep(needle) && row.provider_package_sweep) return true;

  for (const pkg of row.provider_packages || []) {
    const slug = String(pkg || "").trim().toLowerCase();
    if (!slug) continue;
    if (pathSlug && slug === pathSlug) return true;
    if (needle && (slug === needle || slug.includes(needle))) return true;
  }

  return false;
}

export function normalizeReleaseMappingSearchIndex(payload) {
  if (!payload || !Array.isArray(payload.entries)) return [];
  if (payload.schema && !SEARCH_INDEX_SCHEMAS.has(payload.schema)) {
    return [];
  }
  return payload.entries
    .map((row) => ({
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
      provider_packages: Array.isArray(row?.provider_packages)
        ? [...new Set(row.provider_packages.map((pkg) => String(pkg || "").trim()).filter(Boolean))].sort(
            (a, b) => a.localeCompare(b)
          )
        : [],
      provider_package_sweep: Boolean(row?.provider_package_sweep),
    }))
    .filter((row) => row.release && Number.isFinite(row.pr));
}

export function releaseVersionsFromMappingManifestIndex(payload) {
  if (!payload || !Array.isArray(payload.releases)) return [];
  return payload.releases
    .map((entry) => String(entry?.version || "").trim())
    .filter(Boolean);
}

function normalizeReleaseSummaryRow(row) {
  return {
    version: String(row?.version || "").trim(),
    release_url: String(row?.release_url || "").trim(),
    released_at: String(row?.released_at || "").trim(),
    pr_count: Number(row?.pr_count),
    jira_linked_pr_count: Number(row?.jira_linked_pr_count),
    jira_issue_count: Number(row?.jira_issue_count),
  };
}

export function buildReleaseSummariesFromRows(rows) {
  const byVersion = new Map();

  for (const row of rows) {
    const version = String(row?.release || "").trim();
    if (!version) continue;

    let summary = byVersion.get(version);
    if (!summary) {
      summary = {
        version,
        release_url: String(row?.release_url || "").trim(),
        released_at: "",
        pr_count: 0,
        jira_linked_pr_count: 0,
        jira_issue_keys: new Set(),
      };
      byVersion.set(version, summary);
    }

    summary.pr_count += 1;
    if (!summary.released_at && row.released_at) {
      summary.released_at = row.released_at;
    }
    if (row.jira_keys?.length) {
      summary.jira_linked_pr_count += 1;
      for (const key of row.jira_keys) summary.jira_issue_keys.add(key);
    }
  }

  return [...byVersion.values()]
    .map((summary) => ({
      version: summary.version,
      release_url: summary.release_url,
      released_at: summary.released_at,
      pr_count: summary.pr_count,
      jira_linked_pr_count: summary.jira_linked_pr_count,
      jira_issue_count: summary.jira_issue_keys.size,
    }))
    .sort((a, b) =>
      b.version.localeCompare(a.version, undefined, { numeric: true })
    );
}

export function normalizeReleaseMappingSummaries(payload, rows = []) {
  const fromIndex = Array.isArray(payload?.releases)
    ? payload.releases.map(normalizeReleaseSummaryRow).filter((row) => row.version)
    : [];

  if (fromIndex.length > 0) {
    return fromIndex.sort((a, b) =>
      b.version.localeCompare(a.version, undefined, { numeric: true })
    );
  }

  return buildReleaseSummariesFromRows(rows);
}

export function filterReleaseMappingRows(rows, { query = "", release = "" } = {}) {
  const scopedRelease = String(release || "").trim();
  const q = normalizeQuery(query);
  const qLower = q.toLowerCase();

  let base = rows;
  if (scopedRelease && scopedRelease !== "all") {
    const token =
      scopedRelease.startsWith("v") || scopedRelease.startsWith("V")
        ? scopedRelease
        : `v${scopedRelease}`;
    base = base.filter((row) => row.release.toLowerCase() === token.toLowerCase());
  }

  if (!q) return base;

  const releaseMatch = releaseToken(q);
  const prMatch = prNumberFromQuery(q);
  const jiraMatch = jiraKeyFromQuery(q);
  const packageQuery = parseProviderPackageQuery(q);

  return base.filter((row) => {
    if (releaseMatch && row.release.toLowerCase() === releaseMatch.toLowerCase()) {
      return true;
    }
    if (prMatch != null && row.pr === prMatch) return true;
    if (jiraMatch && row.jira_keys.some((key) => key.toUpperCase() === jiraMatch)) {
      return true;
    }
    if (rowMatchesProviderPackageQuery(row, packageQuery)) return true;
    if (row.title.toLowerCase().includes(qLower)) return true;
    if (String(row.pr).includes(q)) return true;
    if (row.jira_keys.some((key) => key.toLowerCase().includes(qLower))) return true;
    if (row.release.toLowerCase().includes(qLower)) return true;
    return false;
  });
}

export async function fetchReleaseMappingSearchIndex() {
  const res = await fetch(SEARCH_INDEX_URL, { cache: "no-store" });
  if (!res.ok) {
    throw new Error(
      `Failed to fetch release mapping search index: ${res.status} ${res.statusText}`
    );
  }
  return res.json();
}

export async function fetchReleaseMappingManifestIndex() {
  const res = await fetch(MANIFEST_INDEX_URL, { cache: "no-store" });
  if (!res.ok) {
    throw new Error(`Failed to fetch release mapping index: ${res.status} ${res.statusText}`);
  }
  return res.json();
}
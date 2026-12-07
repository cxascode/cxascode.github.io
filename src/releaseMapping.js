import { RELEASE_NOTES_DATA_PATH } from "./releaseNotes.js";
import { publicDataUrl } from "./publicDataPaths.js";

const MAPPING_DATA_DIR = `${RELEASE_NOTES_DATA_PATH}/release`;
const SEARCH_INDEX_URL = publicDataUrl(MAPPING_DATA_DIR, "search-index.json");
const MANIFEST_INDEX_URL = publicDataUrl(MAPPING_DATA_DIR, "index.json");

export const RELEASE_MAPPING_DESCRIPTION =
  "Terraform provider release mapping: each provider release tag, the dev pull requests merged for that window, and Jira issues linked via Atlassian Development (Teamwork Graph Development panel). Blank Jira means no Development link in Atlassian—not title or branch guessing.";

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

export function normalizeReleaseMappingSearchIndex(payload) {
  if (!payload || !Array.isArray(payload.entries)) return [];
  if (payload.schema && !SEARCH_INDEX_SCHEMAS.has(payload.schema)) {
    return [];
  }
  return payload.entries
    .map((row) => ({
      release: String(row?.release || "").trim(),
      release_url: String(row?.release_url || "").trim(),
      pr: Number(row?.pr),
      pr_url: String(row?.pr_url || "").trim(),
      title: String(row?.title || "").trim(),
      merged_at: String(row?.merged_at || "").trim(),
      jira_keys: Array.isArray(row?.jira_keys)
        ? row.jira_keys.map((key) => String(key || "").trim()).filter(Boolean)
        : [],
    }))
    .filter((row) => row.release && Number.isFinite(row.pr));
}

export function releaseVersionsFromMappingManifestIndex(payload) {
  if (!payload || !Array.isArray(payload.releases)) return [];
  return payload.releases
    .map((entry) => String(entry?.version || "").trim())
    .filter(Boolean);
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

  return base.filter((row) => {
    if (releaseMatch && row.release.toLowerCase() === releaseMatch.toLowerCase()) {
      return true;
    }
    if (prMatch != null && row.pr === prMatch) return true;
    if (jiraMatch && row.jira_keys.some((key) => key.toUpperCase() === jiraMatch)) {
      return true;
    }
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
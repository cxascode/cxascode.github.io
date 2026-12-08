import fs from "node:fs/promises";
import path from "node:path";

import {
  DIALOG_ATTRIBUTE_INDEX,
  DIALOG_CREATION_ORDER,
  DIALOG_DEPENDENCY_GRAPH,
  DIALOG_ENV_VARS,
  DIALOG_RELEASE_NOTES,
  dialogPathname,
  labFilesPathname,
  resourcePathname,
  roleDownloadPathname,
  spreadsheetPathname,
  supportedResourcesPathname,
} from "../../src/appPermalinks.js";
import { DEPENDENCY_TREE_MERGED_DIR } from "./public-data-path-constants.mjs";
import { PUBLIC_SITEMAP_DIALOG_PATHS, SITE_FEATURES } from "./site-feature-policy.mjs";

const PUBLIC_DIR = path.resolve("public");

const DIALOGS_WITH_PROVIDER_VERSION = [
  DIALOG_RELEASE_NOTES,
  DIALOG_CREATION_ORDER,
  DIALOG_DEPENDENCY_GRAPH,
  DIALOG_ATTRIBUTE_INDEX,
  DIALOG_ENV_VARS,
];

const ROLE_SUB_SEGMENTS = ["read-write", "read-only", "read-write-csv", "read-only-csv"];

function normalizeRoutePath(pathname) {
  if (!pathname || pathname === "/") return "";
  const trimmed = pathname.endsWith("/") ? pathname.slice(0, -1) : pathname;
  return trimmed.startsWith("/") ? trimmed : `/${trimmed}`;
}

export async function loadProviderVersions() {
  const raw = await fs.readFile(path.join(PUBLIC_DIR, "dependency-tree-json/index.json"), "utf8");
  const index = JSON.parse(raw);
  if (!Array.isArray(index)) return [];
  return index.filter((version) => typeof version === "string" && version.trim());
}

export async function loadResourceTypes() {
  const [latestRaw, overridesRaw] = await Promise.all([
    fs.readFile(path.join(PUBLIC_DIR, DEPENDENCY_TREE_MERGED_DIR, "latest.json"), "utf8"),
    fs.readFile(path.join(PUBLIC_DIR, "overrides.json"), "utf8"),
  ]);

  const latest = JSON.parse(latestRaw);
  const overrides = JSON.parse(overridesRaw);
  const hidden = new Set(
    Array.isArray(overrides.hiddenResourceTypes) ? overrides.hiddenResourceTypes : []
  );

  return (latest.resources || [])
    .map((resource) => resource?.type)
    .filter((type) => typeof type === "string" && type.trim() && !hidden.has(type))
    .map((type) => type.trim())
    .sort();
}

export async function loadSiteUpdatesPaths() {
  try {
    const raw = await fs.readFile(
      path.join(PUBLIC_DIR, "site-updates-data/index.json"),
      "utf8"
    );
    const index = JSON.parse(raw);
    if (!Array.isArray(index)) return [];

    return index
      .map((entry) => entry?.version)
      .filter((version) => typeof version === "string" && /^\d{4}-\d{2}-\d{2}$/.test(version))
      .map((version) => `/site-updates/${version}`);
  } catch {
    return [];
  }
}

function permalinkPathsFromFeatures() {
  const paths = new Set();
  for (const feature of SITE_FEATURES) {
    if (!feature.permalink) continue;
    const { segment, subSegments = [] } = feature.permalink;
    paths.add(`/${segment}`);
    for (const sub of subSegments) {
      paths.add(`/${segment}/${sub}`);
    }
  }
  return paths;
}

function versionedDownloadPaths(versions) {
  const paths = new Set();
  for (const version of versions) {
    paths.add(spreadsheetPathname(version));
    paths.add(supportedResourcesPathname(version));
    paths.add(labFilesPathname(version));
    for (const role of ROLE_SUB_SEGMENTS) {
      paths.add(roleDownloadPathname(role, version));
    }
  }
  return paths;
}

/** Relative paths that need a physical dist/{path}/index.html for HTTP 200 on GitHub Pages. */
export async function loadPublicStaticRoutePaths() {
  const [resourceTypes, siteUpdatesPaths, versions] = await Promise.all([
    loadResourceTypes(),
    loadSiteUpdatesPaths(),
    loadProviderVersions(),
  ]);

  const paths = new Set();

  for (const routePath of PUBLIC_SITEMAP_DIALOG_PATHS) paths.add(routePath);
  for (const routePath of siteUpdatesPaths) paths.add(routePath);
  for (const resourceType of resourceTypes) paths.add(resourcePathname(resourceType));

  paths.add(dialogPathname(DIALOG_ENV_VARS));

  for (const routePath of permalinkPathsFromFeatures()) paths.add(routePath);

  for (const dialogId of DIALOGS_WITH_PROVIDER_VERSION) {
    for (const version of versions) {
      paths.add(dialogPathname(dialogId, version));
    }
  }

  for (const resourceType of resourceTypes) {
    for (const version of versions) {
      paths.add(resourcePathname(resourceType, version));
    }
  }

  for (const routePath of versionedDownloadPaths(versions)) paths.add(routePath);

  return [...paths].map(normalizeRoutePath).filter(Boolean).sort();
}

/** Relative paths listed in sitemap.xml (home + indexable routes). Semi-public permalinks are excluded. */
export async function loadSitemapRelativePaths() {
  const resourceTypes = await loadResourceTypes();

  return [
    "/",
    ...PUBLIC_SITEMAP_DIALOG_PATHS,
    ...resourceTypes.map((type) => resourcePathname(type)),
  ];
}
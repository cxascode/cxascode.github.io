/** Build chart payload from gra.releaseShipping.v1 manifests. */

function versionParts(tag) {
  const bare = String(tag || "")
    .trim()
    .replace(/^[vV]/, "");
  const parts = bare.split(".").map((p) => Number.parseInt(p, 10));
  if (parts.length !== 3 || parts.some((n) => !Number.isFinite(n))) {
    return null;
  }
  return parts;
}

export function compareReleaseVersionAsc(a, b) {
  const ap = versionParts(a);
  const bp = versionParts(b);
  if (!ap || !bp) return String(a).localeCompare(String(b));
  for (let i = 0; i < 3; i += 1) {
    if (ap[i] !== bp[i]) return ap[i] - bp[i];
  }
  return 0;
}

export function unionPackagesFromManifest(manifest, { includeSweep }) {
  const pkgs = new Set();
  let sweepPrs = 0;
  for (const row of manifest.contributions || []) {
    const isSweep = Boolean(row?.provider_package_sweep);
    if (isSweep) sweepPrs += 1;
    if (isSweep && !includeSweep) continue;
    for (const name of row?.provider_packages || []) {
      const slug = String(name || "").trim();
      if (slug) pkgs.add(slug);
    }
  }
  return { packages: [...pkgs].sort((a, b) => a.localeCompare(b)), sweepPrs };
}

function summaryList(manifest) {
  return [...new Set(
    (manifest.provider_packages_summary || [])
      .map((p) => String(p || "").trim())
      .filter(Boolean)
  )].sort((a, b) => a.localeCompare(b));
}

function matrixForPackages(packageList, perReleaseLists) {
  const matrix = {};
  for (const pkg of packageList) {
    matrix[pkg] = perReleaseLists.map((list) => list.includes(pkg));
  }
  return matrix;
}

/** Packages ranked by how many releases touched that folder (desc), then name (asc). */
export function packageReleaseActivityRank(packageList, matrix) {
  return packageList
    .map((pkg) => ({
      pkg,
      release_count: (matrix[pkg] || []).filter(Boolean).length,
    }))
    .sort(
      (a, b) => b.release_count - a.release_count || a.pkg.localeCompare(b.pkg)
    );
}

export function buildProviderChangesPayload(manifests) {
  const ordered = [...manifests].sort((a, b) =>
    compareReleaseVersionAsc(a.version, b.version)
  );

  const releases = [];
  const countsSummary = [];
  const countsAll = [];
  const sweepPrsPerRelease = [];
  const summaryLists = [];
  const allLists = [];
  const pkgSummarySet = new Set();
  const pkgAllSet = new Set();

  for (const manifest of ordered) {
    const version = String(manifest.version || "").trim();
    const summary = summaryList(manifest);
    const allUnion = unionPackagesFromManifest(manifest, { includeSweep: true });

    releases.push(version);
    countsSummary.push(summary.length);
    countsAll.push(allUnion.packages.length);
    sweepPrsPerRelease.push(allUnion.sweepPrs);
    summaryLists.push(summary);
    allLists.push(allUnion.packages);
    for (const p of summary) pkgSummarySet.add(p);
    for (const p of allUnion.packages) pkgAllSet.add(p);
  }

  const packagesSummary = [...pkgSummarySet].sort((a, b) => a.localeCompare(b));
  const packagesAll = [...pkgAllSet].sort((a, b) => a.localeCompare(b));
  const matrixSummary = matrixForPackages(packagesSummary, summaryLists);
  const matrixAll = matrixForPackages(packagesAll, allLists);

  return {
    releases,
    counts_summary: countsSummary,
    counts_all: countsAll,
    sweep_prs_per_release: sweepPrsPerRelease,
    unique_summary: packagesSummary.length,
    unique_all: packagesAll.length,
    packages_summary: packagesSummary,
    packages_all: packagesAll,
    matrix_summary: matrixSummary,
    matrix_all: matrixAll,
    popular_summary: packageReleaseActivityRank(packagesSummary, matrixSummary),
    popular_all: packageReleaseActivityRank(packagesAll, matrixAll),
    /** Filled by generate-provider-changes-over-time.mjs */
    generated_at: null,
    site_origin: null,
  };
}
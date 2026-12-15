#!/usr/bin/env bash
# Replay the cxascode.github.io "Deploy to GitHub Pages" build job locally
# (scripts + npm run build). Does not deploy, commit site-updates, or upload Pages.
#
# Env (mirror workflow_dispatch inputs where noted):
#   FORCE_REFRESH=true     — clear .cache/provider-source; re-download release JSON assets
#   FORCE_DEPLOY=true      — spreadsheet / lab generators use --incremental --force
#   SKIP_DOWNLOAD=true     — skip download step (use existing public/dependency-tree-json/)
#   GH_TOKEN / GITHUB_TOKEN — GitHub API (or `gh auth login`)
#
# See docs/build-chain.md § "Local replay CI".

set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "${ROOT}"

FORCE_REFRESH="${FORCE_REFRESH:-false}"
FORCE_DEPLOY="${FORCE_DEPLOY:-false}"
SKIP_DOWNLOAD="${SKIP_DOWNLOAD:-false}"

mkdir -p .cache-meta

if [[ "${FORCE_REFRESH}" == "true" ]]; then
  echo "FORCE_REFRESH: clearing .cache/provider-source..."
  rm -rf .cache/provider-source
fi

if [[ "${SKIP_DOWNLOAD}" != "true" ]]; then
  export RUN_GENERATORS=false
  if [[ "${FORCE_REFRESH}" == "true" ]]; then
    export FORCE_REDOWNLOAD=true
  else
    export FORCE_REDOWNLOAD=false
  fi
  echo "Downloading provider release JSON assets (RUN_GENERATORS=false)..."
  "${ROOT}/scripts/download-provider-versions.sh"
fi

latest="$(
  find public/dependency-tree-json -maxdepth 1 -name '*.json' \
    ! -name 'index.json' \
    ! -name 'latest.json' \
    | sed 's|.*/||; s|\.json$||' \
    | grep -E '^[0-9]+\.[0-9]+\.[0-9]+$' \
    | sort -Vr \
    | head -n 1
)"

if [[ -z "${latest}" ]]; then
  echo "No dependency tree versions under public/dependency-tree-json/. Run without SKIP_DOWNLOAD."
  exit 1
fi

echo "Cached provider latest: ${latest}"

artifact_flags=(--incremental)
if [[ "${FORCE_DEPLOY}" == "true" ]]; then
  artifact_flags+=(--force)
fi

echo "Generator chain (deploy-pages.yml)..."
node scripts/generate-resource-permissions-tf.mjs --latest="${latest}"
node scripts/generate-gui-menu-paths.mjs --latest="${latest}" --union-permissions
node scripts/generate-tf-export-resource-names.mjs
node scripts/generate-tf-export-singletons.mjs
node scripts/generate-schema-force-new.mjs
node scripts/generate-resource-classification.mjs
node scripts/verify-tf-export-env-vars.mjs
node scripts/verify-release-mapping-search-index.mjs
node scripts/verify-overrides-advisory.mjs --latest="${latest}"
node scripts/build-dependency-trees.mjs

node scripts/generate-spreadsheet-template.mjs --latest="${latest}" "${artifact_flags[@]}"
node scripts/generate-supported-resources-spreadsheet.mjs --latest="${latest}" "${artifact_flags[@]}"
node scripts/generate-lab-package.mjs --latest="${latest}" "${artifact_flags[@]}"

echo "${latest}" > .cache-meta/latest.txt
echo "true" > .cache-meta/bootstrapped.txt

echo "npm run build..."
npm run build

echo "Post-build verification..."
node scripts/verify-tf-export-env-vars.mjs
node scripts/verify-release-mapping-search-index.mjs
node scripts/verify-overrides-advisory.mjs

echo "build-like-ci complete. Preview: npm run preview"
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { toReleaseNotesVersion } from "./releaseNotes.js";
import {
  RELEASE_MAPPING_DESCRIPTION,
  fetchReleaseMappingManifestIndex,
  fetchReleaseMappingSearchIndex,
  filterReleaseMappingRows,
  normalizeReleaseMappingSearchIndex,
  releaseVersionsFromMappingManifestIndex,
} from "./releaseMapping.js";

function formatMergedAt(iso) {
  const trimmed = String(iso || "").trim();
  if (!trimmed) return "—";
  const date = new Date(trimmed);
  if (Number.isNaN(date.getTime())) return trimmed;
  return date.toLocaleDateString(undefined, {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}

function JiraCell({ keys }) {
  if (!keys?.length) return "—";
  return (
    <span className="gcReleaseMapping__jiraKeys">
      {keys.map((key, index) => (
        <React.Fragment key={key}>
          {index > 0 ? ", " : null}
          <code>{key}</code>
        </React.Fragment>
      ))}
    </span>
  );
}

export default function ReleaseMappingDialog({
  open,
  onClose,
  query,
  onQueryChange,
  releaseFilter,
  onReleaseFilterChange,
}) {
  const dialogRef = useRef(null);
  const [catalog, setCatalog] = useState(null);
  const [releaseOptions, setReleaseOptions] = useState([]);
  const [loadError, setLoadError] = useState("");
  const [loading, setLoading] = useState(false);

  const rows = useMemo(() => normalizeReleaseMappingSearchIndex(catalog), [catalog]);
  const visibleRows = useMemo(
    () => filterReleaseMappingRows(rows, { query, release: releaseFilter }),
    [rows, query, releaseFilter]
  );

  const hasActiveFilters = Boolean((query || "").trim() || (releaseFilter && releaseFilter !== "all"));
  const scopedToRelease =
    (releaseFilter && releaseFilter !== "all") || Boolean((query || "").trim());

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (open && !dialog.open) {
      dialog.showModal();
      return;
    }

    if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  useEffect(() => {
    if (!open) return undefined;

    let cancelled = false;
    setLoading(true);
    setLoadError("");

    void (async () => {
      try {
        const [searchIndex, manifestIndex] = await Promise.all([
          fetchReleaseMappingSearchIndex(),
          fetchReleaseMappingManifestIndex(),
        ]);
        if (cancelled) return;
        setCatalog(searchIndex);
        setReleaseOptions(releaseVersionsFromMappingManifestIndex(manifestIndex));
      } catch (error) {
        if (cancelled) return;
        setLoadError(error instanceof Error ? error.message : String(error));
        setCatalog(null);
        setReleaseOptions([]);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [open]);

  const handleClose = useCallback(() => {
    onClose?.();
  }, [onClose]);

  const clearFilters = () => {
    onQueryChange?.("");
    onReleaseFilterChange?.("all");
  };

  const entryCountLabel = loading
    ? "Loading release mapping data…"
    : loadError
      ? "Could not load release mapping data"
      : !scopedToRelease
        ? `Pick a provider release or search by release tag, PR (#), or Jira key (${rows.length} mapped PRs across ${releaseOptions.length || "…"} releases)`
        : hasActiveFilters
          ? `${visibleRows.length} of ${rows.length} mapped pull requests`
          : `${visibleRows.length} pull requests`;

  return createPortal(
    <dialog
      ref={dialogRef}
      className="gcOrderDialog"
      aria-labelledby="release-mapping-title"
      onCancel={handleClose}
      onClose={handleClose}
    >
      <div className="gcOrderDialog__panel">
        <div className="gcOrderDialog__chrome">
          <div className="gcOrderDialog__header">
            <div className="gcOrderDialog__headerMain">
              <h2 id="release-mapping-title" className="gcOrderDialog__title">
                Provider release mapping
              </h2>
              <p className="gcOrderDialog__subtitle">{RELEASE_MAPPING_DESCRIPTION}</p>
            </div>
            <button
              type="button"
              className="gcOrderDialog__close"
              aria-label="Close provider release mapping"
              onClick={handleClose}
            >
              ×
            </button>
          </div>

          <div className="gcOrderDialog__toolbar gcOrderDialog__toolbar--releaseMapping">
            <input
              type="search"
              className="gcSearchInput gcOrderDialog__search"
              placeholder="Search release tag, PR number (#), Jira key, or title"
              value={query}
              onInput={(event) => onQueryChange?.(event.target.value)}
              disabled={loading}
            />
            <select
              className="gcSelectInput"
              value={releaseFilter || "all"}
              onChange={(event) => onReleaseFilterChange?.(event.target.value)}
              disabled={loading}
              aria-label="Filter by provider release"
            >
              <option value="all">All releases</option>
              {releaseOptions.map((version) => (
                <option key={version} value={version}>
                  {toReleaseNotesVersion(version)}
                </option>
              ))}
            </select>
            <button
              type="button"
              className="gcClearButton gcClearButton--toolbarEnd"
              onClick={clearFilters}
              disabled={loading || !hasActiveFilters}
            >
              Clear
            </button>
          </div>
        </div>

        <div className="gcOrderDialog__body">
          {loading ? (
            <div className="gcMuted">Loading release mapping data…</div>
          ) : loadError ? (
            <div className="gcMuted">{loadError}</div>
          ) : !scopedToRelease ? (
            <div className="gcMuted">
              Select a release from the dropdown or search by provider version, GitHub pull request
              number, Jira key, or PR title. Jira keys appear only when Development links exist in
              Atlassian; blank cells are expected otherwise.
            </div>
          ) : visibleRows.length === 0 ? (
            <div className="gcMuted">No pull requests match the current filters.</div>
          ) : (
            <table className="gcReleaseMapping__table">
              <thead>
                <tr>
                  <th scope="col">Release</th>
                  <th scope="col">Pull request</th>
                  <th scope="col">Jira</th>
                  <th scope="col">Title</th>
                  <th scope="col">Merged</th>
                </tr>
              </thead>
              <tbody>
                {visibleRows.map((row) => (
                  <tr key={`${row.release}-${row.pr}`}>
                    <td className="gcReleaseMapping__release">
                      {row.release_url ? (
                        <a href={row.release_url} target="_blank" rel="noreferrer">
                          {toReleaseNotesVersion(row.release)}
                        </a>
                      ) : (
                        toReleaseNotesVersion(row.release)
                      )}
                    </td>
                    <td className="gcReleaseMapping__pr">
                      {row.pr_url ? (
                        <a href={row.pr_url} target="_blank" rel="noreferrer">
                          #{row.pr}
                        </a>
                      ) : (
                        `#${row.pr}`
                      )}
                    </td>
                    <td>
                      <JiraCell keys={row.jira_keys} />
                    </td>
                    <td>{row.title || "—"}</td>
                    <td className="gcReleaseMapping__merged">{formatMergedAt(row.merged_at)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>

        <div className="gcListFooter">
          <p className="gcListCount" aria-live="polite">
            {entryCountLabel}
          </p>
        </div>
      </div>
    </dialog>,
    document.body
  );
}
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { toReleaseNotesVersion } from "./releaseNotes.js";
import {
  PROVIDER_PACKAGE_SWEEP_LABEL,
  PROVIDER_CHANGES_OVER_TIME_FILENAME,
  PROVIDER_CHANGES_OVER_TIME_URL,
  RELEASE_MAPPING_DESCRIPTION,
  fetchReleaseMappingManifestIndex,
  fetchReleaseMappingSearchIndex,
  filterReleaseMappingRows,
  normalizeReleaseMappingSearchIndex,
  normalizeReleaseMappingSummaries,
  providerPackageSweepTooltip,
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

function PackagesCell({ packages, sweep }) {
  if (sweep) {
    const tip = providerPackageSweepTooltip(packages?.length);
    return (
      <span
        className="gcMuted gcReleaseMapping__sweepLabel"
        title={tip}
        aria-label={tip}
      >
        {PROVIDER_PACKAGE_SWEEP_LABEL}
      </span>
    );
  }
  if (!packages?.length) return "—";
  return (
    <span className="gcReleaseMapping__packages">
      {packages.map((slug, index) => (
        <React.Fragment key={slug}>
          {index > 0 ? ", " : null}
          <code>{slug}</code>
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
  const releaseSummaries = useMemo(
    () => normalizeReleaseMappingSummaries(catalog, rows),
    [catalog, rows]
  );
  const visibleRows = useMemo(
    () => filterReleaseMappingRows(rows, { query, release: releaseFilter }),
    [rows, query, releaseFilter]
  );

  const trimmedQuery = (query || "").trim();
  const scopedRelease = releaseFilter && releaseFilter !== "all" ? releaseFilter : "";
  const hasActiveFilters = Boolean(trimmedQuery || scopedRelease);
  const showReleaseSummary = !trimmedQuery && !scopedRelease;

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

  const openRelease = useCallback(
    (version) => {
      const normalized = String(version || "").trim();
      if (!normalized) return;
      onQueryChange?.("");
      onReleaseFilterChange?.(normalized);
    },
    [onQueryChange, onReleaseFilterChange]
  );

  const entryCountLabel = loading
    ? "Loading…"
    : loadError
      ? "Could not load release data"
      : showReleaseSummary
        ? `${releaseSummaries.length} releases, ${rows.length} pull requests total`
        : trimmedQuery
          ? `${visibleRows.length} match${visibleRows.length === 1 ? "" : "es"}`
          : `${visibleRows.length} pull request${visibleRows.length === 1 ? "" : "s"}`;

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
                Release map
              </h2>
              <p className="gcOrderDialog__subtitle">{RELEASE_MAPPING_DESCRIPTION}</p>
              <p className="gcReleaseMapping__reportLink">
                <a
                  href={PROVIDER_CHANGES_OVER_TIME_URL}
                  target="_blank"
                  rel="noreferrer"
                >
                  Provider changes over time
                </a>
                <span className="gcMuted"> — </span>
                <a
                  href={PROVIDER_CHANGES_OVER_TIME_URL}
                  download={PROVIDER_CHANGES_OVER_TIME_FILENAME}
                >
                  Download HTML
                </a>
                <span className="gcMuted"> to share offline</span>
              </p>
            </div>
            <button
              type="button"
              className="gcOrderDialog__close"
              aria-label="Close"
              onClick={handleClose}
            >
              ×
            </button>
          </div>

          <div className="gcOrderDialog__toolbar gcOrderDialog__toolbar--releaseMapping">
            <input
              type="search"
              className="gcSearchInput gcOrderDialog__search"
              placeholder="Version, PR #, Jira, package, 10+ packages, or title"
              value={query}
              onInput={(event) => onQueryChange?.(event.target.value)}
              disabled={loading}
            />
            <select
              className="gcSelectInput"
              value={releaseFilter || "all"}
              onChange={(event) => onReleaseFilterChange?.(event.target.value)}
              disabled={loading}
              aria-label="Release"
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
            <div className="gcMuted">Loading…</div>
          ) : loadError ? (
            <div className="gcMuted">{loadError}</div>
          ) : showReleaseSummary ? (
            <table className="gcReleaseMapping__table gcReleaseMapping__table--summary">
              <thead>
                <tr>
                  <th scope="col">Release</th>
                  <th scope="col">Released</th>
                  <th scope="col">Pull requests</th>
                  <th scope="col">Jira issues</th>
                </tr>
              </thead>
              <tbody>
                {releaseSummaries.map((summary) => (
                  <tr
                    key={summary.version}
                    className="gcReleaseMapping__summaryRow"
                    onClick={() => openRelease(summary.version)}
                  >
                    <td className="gcReleaseMapping__release">
                      <span className="gcReleaseMapping__summaryVersion">
                        {toReleaseNotesVersion(summary.version)}
                      </span>
                      {summary.release_url ? (
                        <a
                          className="gcReleaseMapping__summaryExternal"
                          href={summary.release_url}
                          target="_blank"
                          rel="noreferrer"
                          onClick={(event) => event.stopPropagation()}
                        >
                          GitHub
                        </a>
                      ) : null}
                    </td>
                    <td className="gcReleaseMapping__merged">
                      {formatMergedAt(summary.released_at)}
                    </td>
                    <td className="gcReleaseMapping__stat">{summary.pr_count}</td>
                    <td className="gcReleaseMapping__stat">
                      {summary.jira_issue_count}
                      {summary.jira_linked_pr_count < summary.pr_count ? (
                        <span className="gcMuted gcReleaseMapping__statNote">
                          {" "}
                          ({summary.jira_linked_pr_count}/
                          {summary.pr_count} PRs)
                        </span>
                      ) : null}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : visibleRows.length === 0 ? (
            <div className="gcMuted">No matching pull requests.</div>
          ) : (
            <>
              {scopedRelease && !trimmedQuery ? (
                <p className="gcReleaseMapping__drillHint gcMuted">
                  <button
                    type="button"
                    className="gcLinkButton"
                    onClick={() => onReleaseFilterChange?.("all")}
                  >
                    All releases
                  </button>
                  {" · "}
                  {toReleaseNotesVersion(scopedRelease)}
                  {(() => {
                    const releasedLabel = formatMergedAt(
                      releaseSummaries.find((s) => s.version === scopedRelease)?.released_at
                    );
                    return releasedLabel !== "—" ? ` · ${releasedLabel}` : "";
                  })()}
                </p>
              ) : null}
              <table className="gcReleaseMapping__table">
                <thead>
                  <tr>
                    <th scope="col">Release</th>
                    <th scope="col">PR</th>
                    <th scope="col">Title</th>
                    <th scope="col">Jira</th>
                    <th scope="col">Package</th>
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
                      <td>{row.title || "—"}</td>
                      <td>
                        <JiraCell keys={row.jira_keys} />
                      </td>
                      <td>
                        <PackagesCell
                          packages={row.provider_packages}
                          sweep={row.provider_package_sweep}
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </>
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
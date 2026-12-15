import React, { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { computeCreationOrder } from "./dependencyOrder.js";
import {
  buildDependencyGraphData,
  GRAPH_EMPHASIS_BOTH,
  GRAPH_EMPHASIS_DEPENDS_ON,
  GRAPH_EMPHASIS_DEPENDENCY_FOR,
  GRAPH_SCOPE_FOCUS,
  GRAPH_SCOPE_FULL,
  shouldDimDependencyGraphNode,
} from "./dependencyGraphData.js";
import {
  buildDependencyGraphLegend,
  resolveDependencyGraphCategory,
} from "./dependencyGraphCategories.js";
import { GRAPH_LAYOUT_FORCE, GRAPH_LAYOUT_RADIAL } from "./dependencyGraphLayout.js";
import { applyRadialHubLayout, clearRadialPin } from "./dependencyGraphRadialLayout.js";
import generatedGuiMenuPathsDocument from "./gui-menu-paths.json";
import { normalizeGuiMenuPathsDocument } from "./guiMenuPaths.js";
import { toReleaseNotesVersion } from "./releaseNotes.js";

const ForceGraph2D = React.lazy(() => import("react-force-graph-2d"));

const NODE_RADIUS = 5;
const CENTER_RADIUS = 8;
const NODE_DBL_CLICK_MS = 400;
const GUI_MENU_PATHS = normalizeGuiMenuPathsDocument(generatedGuiMenuPathsDocument);

export default function DependencyGraphDialog({
  open,
  onClose,
  depsMap,
  reverseMap,
  hiddenTypes,
  overrides,
  centerType,
  onCenterTypeChange,
  graphScope,
  onGraphScopeChange,
  graphEmphasis = GRAPH_EMPHASIS_BOTH,
  onGraphEmphasisChange,
  onSelectType,
  selectedVersion,
  onVersionChange,
  availableVersions,
  newestListedRelease,
  loadingIndex,
  loadingData,
}) {
  const dialogRef = useRef(null);
  const graphHostRef = useRef(null);
  const graphRef = useRef(null);
  const versionDropdownRef = useRef(null);
  const selectedVersionRef = useRef(selectedVersion);
  const nodeClickRef = useRef({ id: "", time: 0, timerId: 0 });
  const [graphSize, setGraphSize] = useState(null);
  const [focusedLayout, setFocusedLayout] = useState(GRAPH_LAYOUT_RADIAL);

  useEffect(() => {
    selectedVersionRef.current = selectedVersion;
  }, [selectedVersion]);

  const cyclicTypes = useMemo(
    () => computeCreationOrder(depsMap, { hiddenTypes: new Set() }).cyclicTypes,
    [depsMap]
  );

  const graphData = useMemo(
    () =>
      buildDependencyGraphData(depsMap, reverseMap, {
        centerType,
        scope: graphScope,
      }),
    [depsMap, reverseMap, centerType, graphScope]
  );

  const useRadialLayout = useMemo(
    () =>
      graphData.scope === GRAPH_SCOPE_FOCUS &&
      focusedLayout === GRAPH_LAYOUT_RADIAL &&
      Boolean(graphData.centerType),
    [graphData.scope, graphData.centerType, focusedLayout]
  );

  const effectiveEmphasis = useMemo(
    () =>
      graphData.scope === GRAPH_SCOPE_FOCUS ? graphEmphasis || GRAPH_EMPHASIS_BOTH : GRAPH_EMPHASIS_BOTH,
    [graphData.scope, graphEmphasis]
  );

  const isNodeDimmed = useCallback(
    (nodeId) =>
      shouldDimDependencyGraphNode(
        nodeId,
        graphData.centerType,
        effectiveEmphasis,
        depsMap,
        reverseMap
      ),
    [graphData.centerType, effectiveEmphasis, depsMap, reverseMap]
  );

  const forceGraphData = useMemo(() => {
    const nodes = graphData.nodes.map((node) => ({ ...node }));
    const links = graphData.links.map((link) => ({ ...link }));

    if (useRadialLayout) {
      applyRadialHubLayout(nodes, graphData.centerType, depsMap, reverseMap);
    } else {
      clearRadialPin(nodes);
    }

    return { nodes, links };
  }, [graphData, depsMap, reverseMap, useRadialLayout]);

  const categoryLegend = useMemo(
    () =>
      buildDependencyGraphLegend(
        graphData.nodes.map((node) => node.id),
        overrides,
        GUI_MENU_PATHS
      ),
    [graphData.nodes, overrides]
  );

  const visibleCyclicCount = useMemo(() => {
    const center = graphData.centerType;
    let count = 0;
    for (const node of graphData.nodes) {
      if (node.id === center) continue;
      if (cyclicTypes.has(node.id)) count += 1;
    }
    return count;
  }, [graphData.nodes, graphData.centerType, cyclicTypes]);

  const summaryLabel = useMemo(() => {
    if (loadingData) return "Loading dependency data…";
    if (!graphData.nodeCount) return "No graph data for this version.";
    const scopeLabel =
      graphData.scope === GRAPH_SCOPE_FOCUS && graphData.centerType
        ? `Focused on ${graphData.centerType}${useRadialLayout ? " (radial)" : ""}`
        : "Full provider graph";
    return `${graphData.nodeCount} types, ${graphData.linkCount} dependencies — ${scopeLabel}`;
  }, [loadingData, graphData, useRadialLayout]);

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

  const graphInstanceKey = useMemo(
    () =>
      [
        graphData.scope,
        graphData.centerType || "",
        graphData.nodeCount,
        graphData.linkCount,
        useRadialLayout ? GRAPH_LAYOUT_RADIAL : GRAPH_LAYOUT_FORCE,
      ].join("|"),
    [graphData, useRadialLayout]
  );

  const fitGraphToView = useCallback(() => {
    const graph = graphRef.current;
    if (!graph?.zoomToFit) return;
    window.requestAnimationFrame(() => {
      graph.zoomToFit(400, 56);
    });
  }, []);

  useEffect(() => {
    const host = graphHostRef.current;
    if (!host || !open || loadingData || !graphData.nodeCount) {
      return undefined;
    }

    const measure = () => {
      const rect = host.getBoundingClientRect();
      const width = Math.max(320, Math.floor(rect.width));
      const height = Math.max(280, Math.floor(rect.height));
      setGraphSize((prev) =>
        prev && prev.width === width && prev.height === height ? prev : { width, height }
      );
    };

    measure();
    const raf = window.requestAnimationFrame(measure);
    const observer = new ResizeObserver(() => {
      window.requestAnimationFrame(measure);
    });
    observer.observe(host);
    return () => {
      window.cancelAnimationFrame(raf);
      observer.disconnect();
    };
  }, [open, loadingData, graphData.nodeCount, graphScope, graphInstanceKey]);

  const handleEngineStop = useCallback(() => {
    fitGraphToView();
  }, [fitGraphToView]);

  useEffect(() => {
    if (!useRadialLayout || !graphRef.current) return;
    const graph = graphRef.current;
    graph.d3Force?.("charge")?.strength?.(0);
    graph.d3Force?.("link")?.distance?.(() => 0);
    fitGraphToView();
  }, [useRadialLayout, graphInstanceKey, graphSize, fitGraphToView]);

  useEffect(() => {
    const el = versionDropdownRef.current;
    if (!el) return;

    const handler = (evt) => {
      const next = evt?.target?.value ?? evt?.detail?.value ?? "";
      const normalizedNext = next || "latest";
      if (normalizedNext === selectedVersionRef.current) return;
      onVersionChange?.(normalizedNext);
    };

    el.addEventListener("guxchange", handler);
    el.addEventListener("change", handler);

    return () => {
      el.removeEventListener("guxchange", handler);
      el.removeEventListener("change", handler);
    };
  }, [onVersionChange]);

  useEffect(() => {
    const el = versionDropdownRef.current;
    if (!el) return;
    if (el.value !== selectedVersion) {
      el.value = selectedVersion;
    }
    el.setAttribute("value", selectedVersion);
  }, [selectedVersion, open]);

  const versionPickerDisabled = loadingIndex || loadingData;

  const clearPendingNodeClick = useCallback(() => {
    const pending = nodeClickRef.current;
    if (pending.timerId) {
      window.clearTimeout(pending.timerId);
    }
    nodeClickRef.current = { id: "", time: 0, timerId: 0 };
  }, []);

  useEffect(() => {
    if (!open) clearPendingNodeClick();
  }, [open, clearPendingNodeClick]);

  const handleClose = useCallback(
    (nextResourceType) => {
      clearPendingNodeClick();
      onClose?.(nextResourceType);
    },
    [onClose, clearPendingNodeClick]
  );

  const openNodeInExplorer = useCallback(
    (node) => {
      const type = node?.id;
      if (!type) return;
      onSelectType?.(type);
      handleClose(type);
    },
    [onSelectType, handleClose]
  );

  const focusNodeInGraph = useCallback(
    (type) => {
      onGraphEmphasisChange?.(GRAPH_EMPHASIS_BOTH);
      onCenterTypeChange?.(type);
      if (graphScope !== GRAPH_SCOPE_FOCUS) {
        onGraphScopeChange?.(GRAPH_SCOPE_FOCUS);
      }
    },
    [onCenterTypeChange, onGraphEmphasisChange, onGraphScopeChange, graphScope]
  );

  const handleNodeClick = useCallback(
    (node) => {
      const type = node?.id;
      if (!type) return;

      const now = Date.now();
      const pending = nodeClickRef.current;

      if (pending.id === type && now - pending.time < NODE_DBL_CLICK_MS) {
        if (pending.timerId) window.clearTimeout(pending.timerId);
        nodeClickRef.current = { id: "", time: 0, timerId: 0 };
        openNodeInExplorer(node);
        return;
      }

      if (pending.timerId) window.clearTimeout(pending.timerId);

      const time = now;
      const timerId = window.setTimeout(() => {
        if (nodeClickRef.current.time !== time || nodeClickRef.current.id !== type) return;
        nodeClickRef.current = { id: "", time: 0, timerId: 0 };
        focusNodeInGraph(type);
      }, NODE_DBL_CLICK_MS);

      nodeClickRef.current = { id: type, time, timerId };
    },
    [openNodeInExplorer, focusNodeInGraph]
  );

  const paintNode = useCallback(
    (node, ctx, globalScale) => {
      const type = node.id;
      const isCenter = graphData.centerType && type === graphData.centerType;
      const isHidden = hiddenTypes?.has?.(type);
      const isCyclic = cyclicTypes.has(type);
      const isDimmed = isNodeDimmed(type);
      if (!Number.isFinite(node.x) || !Number.isFinite(node.y)) return;

      const safeScale = Math.max(globalScale, 0.08);
      const radius = (isCenter ? CENTER_RADIUS : NODE_RADIUS) / safeScale;

      const fill = isCenter
        ? "#9b4a96"
        : resolveDependencyGraphCategory(type, overrides, GUI_MENU_PATHS).color;

      if (isDimmed) {
        ctx.globalAlpha = 0.26;
      }

      ctx.beginPath();
      ctx.arc(node.x, node.y, radius, 0, 2 * Math.PI, false);
      ctx.fillStyle = fill;
      ctx.fill();

      if (!isCenter && isCyclic) {
        const ringWidth = Math.max(1.4 / safeScale, 0.75);
        ctx.beginPath();
        ctx.arc(node.x, node.y, radius + ringWidth * 0.55, 0, 2 * Math.PI, false);
        ctx.lineWidth = ringWidth;
        ctx.strokeStyle = "#e07a2a";
        ctx.setLineDash([]);
        ctx.stroke();
      }

      if (isHidden) {
        ctx.beginPath();
        ctx.arc(node.x, node.y, radius, 0, 2 * Math.PI, false);
        ctx.lineWidth = Math.max(1.2 / globalScale, 0.6);
        ctx.strokeStyle = "#6b7785";
        ctx.setLineDash([3 / globalScale, 2 / globalScale]);
        ctx.stroke();
        ctx.setLineDash([]);
      }

      if (isDimmed) {
        ctx.globalAlpha = 1;
      }
    },
    [graphData.centerType, hiddenTypes, cyclicTypes, overrides, isNodeDimmed]
  );

  const nodePointerAreaPaint = useCallback((node, color, ctx) => {
    ctx.fillStyle = color;
    const radius = 12;
    ctx.beginPath();
    ctx.arc(node.x, node.y, radius, 0, 2 * Math.PI, false);
    ctx.fill();
  }, []);

  const linkLabel = useCallback((link) => {
    const sourceId = typeof link?.source === "object" ? link.source?.id : link?.source;
    const targetId = typeof link?.target === "object" ? link.target?.id : link?.target;
    if (!sourceId || !targetId) return "";
    return `${sourceId} depends on ${targetId}`;
  }, []);

  const nodeColor = useCallback(
    (node) => {
      const type = node?.id;
      if (!type) return "#6b7785";
      if (graphData.centerType && type === graphData.centerType) return "#9b4a96";
      if (isNodeDimmed(type)) return "#c5cad1";
      return resolveDependencyGraphCategory(type, overrides, GUI_MENU_PATHS).color;
    },
    [graphData.centerType, overrides, isNodeDimmed]
  );

  const linkColor = useCallback(
    (link) => {
      const sourceId = typeof link?.source === "object" ? link.source?.id : link?.source;
      const targetId = typeof link?.target === "object" ? link.target?.id : link?.target;
      const dimmed =
        (sourceId && isNodeDimmed(sourceId)) || (targetId && isNodeDimmed(targetId));
      return dimmed ? "rgba(107, 119, 133, 0.16)" : "rgba(107, 119, 133, 0.55)";
    },
    [isNodeDimmed]
  );

  return createPortal(
    <dialog
      ref={dialogRef}
      className="gcOrderDialog gcOrderDialog--dependencyGraph"
      aria-labelledby="dependency-graph-title"
      onCancel={handleClose}
      onClose={handleClose}
    >
      <div className="gcOrderDialog__panel">
        <div className="gcOrderDialog__chrome">
          <div className="gcOrderDialog__header">
            <div className="gcOrderDialog__headerMain">
              <h2 id="dependency-graph-title" className="gcOrderDialog__title">
                Dependency graph
              </h2>
              <p className="gcOrderDialog__subtitle">
                Directed dependencies from the same provider data as{" "}
                <strong>Depends on</strong> and <strong>Dependency for</strong>. Arrows run from a
                type toward what it depends on (same direction as references and{" "}
                <code>depends_on</code>). Click a
                node to focus; double-click to open that type in the explorer.
              </p>
              {graphData.scope === GRAPH_SCOPE_FOCUS && focusedLayout === GRAPH_LAYOUT_RADIAL ? (
                <div className="gcOrderDialog__notice" role="note">
                  Radial view: <strong>depends on</strong> on the left, <strong>dependency for</strong>{" "}
                  on the right; selected type in the center (purple). Colors follow Genesys admin menu
                  areas (legend).
                  {visibleCyclicCount
                    ? " Orange rings mark mutual dependency cycles in this view."
                    : ""}
                </div>
              ) : visibleCyclicCount ? (
                <div className="gcOrderDialog__notice" role="note">
                  Orange rings mark mutual dependency cycles. Node colors follow Genesys admin menu
                  areas (legend).
                </div>
              ) : null}
            </div>
            <button
              type="button"
              className="gcOrderDialog__close"
              aria-label="Close dependency graph"
              onClick={handleClose}
            >
              ×
            </button>
          </div>

          <div className="gcOrderDialog__toolbar gcOrderDialog__toolbar--dependencyGraph">
            <div
              className="gcSegmentedControl gcSegmentedControl--text"
              role="radiogroup"
              aria-label="Graph scope"
            >
              <button
                type="button"
                className="gcSegmentedControl__option"
                role="radio"
                aria-checked={graphScope === GRAPH_SCOPE_FOCUS}
                disabled={!centerType?.trim()}
                onClick={() => onGraphScopeChange?.(GRAPH_SCOPE_FOCUS)}
              >
                Focused
              </button>
              <button
                type="button"
                className="gcSegmentedControl__option"
                role="radio"
                aria-checked={graphScope === GRAPH_SCOPE_FULL}
                onClick={() => onGraphScopeChange?.(GRAPH_SCOPE_FULL)}
              >
                Full graph
              </button>
            </div>
            {graphScope === GRAPH_SCOPE_FOCUS ? (
              <>
                <div
                  className="gcSegmentedControl gcSegmentedControl--text"
                  role="radiogroup"
                  aria-label="Dependency direction emphasis"
                >
                  <button
                    type="button"
                    className="gcSegmentedControl__option"
                    role="radio"
                    aria-checked={graphEmphasis === GRAPH_EMPHASIS_BOTH}
                    onClick={() => onGraphEmphasisChange?.(GRAPH_EMPHASIS_BOTH)}
                  >
                    Both
                  </button>
                  <button
                    type="button"
                    className="gcSegmentedControl__option"
                    role="radio"
                    aria-checked={graphEmphasis === GRAPH_EMPHASIS_DEPENDS_ON}
                    onClick={() => onGraphEmphasisChange?.(GRAPH_EMPHASIS_DEPENDS_ON)}
                  >
                    Depends on
                  </button>
                  <button
                    type="button"
                    className="gcSegmentedControl__option"
                    role="radio"
                    aria-checked={graphEmphasis === GRAPH_EMPHASIS_DEPENDENCY_FOR}
                    onClick={() => onGraphEmphasisChange?.(GRAPH_EMPHASIS_DEPENDENCY_FOR)}
                  >
                    Dependency for
                  </button>
                </div>
                <div
                  className="gcSegmentedControl gcSegmentedControl--text"
                  role="radiogroup"
                  aria-label="Focused layout"
                >
                  <button
                    type="button"
                    className="gcSegmentedControl__option"
                    role="radio"
                    aria-checked={focusedLayout === GRAPH_LAYOUT_RADIAL}
                    onClick={() => setFocusedLayout(GRAPH_LAYOUT_RADIAL)}
                  >
                    Radial
                  </button>
                  <button
                    type="button"
                    className="gcSegmentedControl__option"
                    role="radio"
                    aria-checked={focusedLayout === GRAPH_LAYOUT_FORCE}
                    onClick={() => setFocusedLayout(GRAPH_LAYOUT_FORCE)}
                  >
                    Force
                  </button>
                </div>
              </>
            ) : null}
            <div className="gcOrderDialog__toolbarActions">
              <div className="gcVersionPicker">
                <span className="gcMetaLabel">Version:</span>
                <gux-dropdown ref={versionDropdownRef} disabled={versionPickerDisabled}>
                  <gux-listbox>
                    <gux-option value="latest">
                      Latest{" "}
                      {newestListedRelease
                        ? `(${toReleaseNotesVersion(newestListedRelease)})`
                        : ""}
                    </gux-option>
                    {availableVersions.map((v) => (
                      <gux-option key={v} value={v}>
                        {toReleaseNotesVersion(v)}
                      </gux-option>
                    ))}
                  </gux-listbox>
                </gux-dropdown>
              </div>
              <button
                type="button"
                className="gcClearButton gcClearButton--toolbarEnd"
                onClick={fitGraphToView}
                disabled={loadingData || !graphData.nodeCount}
              >
                Fit view
              </button>
            </div>
          </div>
        </div>

        <div className="gcOrderDialog__body gcOrderDialog__body--dependencyGraph">
          {loadingData ? (
            <div className="gcMuted">Loading dependency data for this version…</div>
          ) : !graphData.nodeCount ? (
            <div className="gcMuted">No dependency relationships to show.</div>
          ) : (
            <div ref={graphHostRef} className="gcDependencyGraph__host">
              {categoryLegend.length ? (
                <div className="gcDependencyGraph__legend" aria-label="Resource categories">
                  {categoryLegend.map((entry) => (
                    <span key={entry.id} className="gcDependencyGraph__legendItem">
                      <span
                        className="gcDependencyGraph__legendSwatch"
                        style={{ backgroundColor: entry.color }}
                        aria-hidden="true"
                      />
                      {entry.label}
                      <span className="gcDependencyGraph__legendCount">({entry.count})</span>
                    </span>
                  ))}
                </div>
              ) : null}
              {graphSize ? (
                <Suspense
                  fallback={
                    <div className="gcMuted gcDependencyGraph__loading">Loading graph…</div>
                  }
                >
                  <ForceGraph2D
                    key={graphInstanceKey}
                    ref={graphRef}
                    width={graphSize.width}
                    height={graphSize.height}
                    graphData={forceGraphData}
                    nodeId="id"
                    linkDirectionalArrowLength={4}
                    linkDirectionalArrowRelPos={1}
                    linkCurvature={0.12}
                    warmupTicks={useRadialLayout ? 0 : 40}
                    cooldownTicks={
                      useRadialLayout ? 0 : graphData.scope === GRAPH_SCOPE_FULL ? 120 : 60
                    }
                    onEngineStop={handleEngineStop}
                    onNodeClick={handleNodeClick}
                    nodeLabel="id"
                    nodeColor={nodeColor}
                    nodeCanvasObject={paintNode}
                    nodeCanvasObjectMode={() => "replace"}
                    nodePointerAreaPaint={nodePointerAreaPaint}
                    linkLabel={linkLabel}
                    linkColor={linkColor}
                  />
                </Suspense>
              ) : (
                <div className="gcMuted gcDependencyGraph__loading">Preparing graph…</div>
              )}
            </div>
          )}
        </div>

        <div className="gcListFooter">
          <p className="gcListCount" aria-live="polite">
            {summaryLabel}
          </p>
        </div>
      </div>
    </dialog>,
    document.body
  );
}
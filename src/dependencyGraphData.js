/**
 * Build node/link data for dependency graph visualization.
 *
 * Directed edge: source = dependent, target = dependency (arrow reads as “source depends on target”).
 */

export const GRAPH_SCOPE_FOCUS = "focus";
export const GRAPH_SCOPE_FULL = "full";

export const GRAPH_EMPHASIS_BOTH = "both";
export const GRAPH_EMPHASIS_DEPENDS_ON = "depends-on";
export const GRAPH_EMPHASIS_DEPENDENCY_FOR = "dependency-for";

function sortTypes(types) {
  return [...types].sort((a, b) => a.localeCompare(b));
}

export function resolveGraphScope(scope, centerType) {
  const center = (centerType || "").trim();
  if (scope === GRAPH_SCOPE_FULL) return GRAPH_SCOPE_FULL;
  return center ? GRAPH_SCOPE_FOCUS : GRAPH_SCOPE_FULL;
}

/**
 * Whether a node should be de-emphasized in a focused graph when highlighting one dependency direction.
 *
 * @param {string} nodeId
 * @param {string} centerType
 * @param {string} emphasis
 * @param {Map<string, Set<string>>} depsMap
 * @param {Map<string, Set<string>>} reverseMap
 */
export function shouldDimDependencyGraphNode(
  nodeId,
  centerType,
  emphasis,
  depsMap,
  reverseMap
) {
  if (emphasis === GRAPH_EMPHASIS_BOTH) return false;

  const center = (centerType || "").trim();
  if (!center || nodeId === center) return false;

  const isDependsOn = (depsMap.get(center) || new Set()).has(nodeId);
  const isDependencyFor = (reverseMap.get(center) || new Set()).has(nodeId);

  if (emphasis === GRAPH_EMPHASIS_DEPENDS_ON) {
    return !isDependsOn;
  }
  if (emphasis === GRAPH_EMPHASIS_DEPENDENCY_FOR) {
    return !isDependencyFor;
  }
  return false;
}

/**
 * @param {Map<string, Set<string>>} depsMap
 * @param {Map<string, Set<string>>} reverseMap
 * @param {{ centerType?: string, scope?: string }} options
 */
export function buildDependencyGraphData(depsMap, reverseMap, { centerType = "", scope = GRAPH_SCOPE_FOCUS } = {}) {
  const center = (centerType || "").trim();
  const effectiveScope = resolveGraphScope(scope, center);

  const nodeIds = new Set();
  if (effectiveScope === GRAPH_SCOPE_FULL) {
    for (const type of depsMap.keys()) nodeIds.add(type);
  } else {
    nodeIds.add(center);
    for (const dep of depsMap.get(center) || []) nodeIds.add(dep);
    for (const dependent of reverseMap.get(center) || []) nodeIds.add(dependent);
  }

  const nodeSet = nodeIds;
  const links = [];

  for (const [dependent, deps] of depsMap) {
    if (!nodeSet.has(dependent)) continue;
    for (const dep of deps) {
      if (typeof dep !== "string" || dep === dependent || !nodeSet.has(dep)) continue;
      links.push({ source: dependent, target: dep });
    }
  }

  const nodes = sortTypes(nodeIds).map((id) => ({ id }));

  return {
    nodes,
    links,
    scope: effectiveScope,
    centerType: effectiveScope === GRAPH_SCOPE_FOCUS ? center : "",
    nodeCount: nodes.length,
    linkCount: links.length,
  };
}
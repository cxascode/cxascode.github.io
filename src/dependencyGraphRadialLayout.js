/**
 * Hub-and-spoke layout for focused dependency graphs.
 * Center is pinned at origin; depends-on types on the left arc; dependency-for on the right.
 *
 * @param {Array<{ id: string, fx?: number, fy?: number }>} nodes
 * @param {string} centerType
 * @param {Map<string, Set<string>>} depsMap
 * @param {Map<string, Set<string>>} reverseMap
 */
export function applyRadialHubLayout(nodes, centerType, depsMap, reverseMap) {
  const center = (centerType || "").trim();
  if (!center) return;

  const nodeIds = new Set(nodes.map((n) => n.id));
  const dependsOn = [...(depsMap.get(center) || [])]
    .filter((id) => nodeIds.has(id) && id !== center)
    .sort((a, b) => a.localeCompare(b));
  const dependencyFor = [...(reverseMap.get(center) || [])]
    .filter((id) => nodeIds.has(id) && id !== center)
    .sort((a, b) => a.localeCompare(b));

  const byId = new Map(nodes.map((n) => [n.id, n]));

  const centerNode = byId.get(center);
  if (centerNode) {
    centerNode.fx = 0;
    centerNode.fy = 0;
  }

  const maxRing = Math.max(dependsOn.length, dependencyFor.length, 1);
  const radius = 70 + Math.min(maxRing, 24) * 10;

  placeOnArc(dependsOn, byId, Math.PI, radius);
  placeOnArc(dependencyFor, byId, 0, radius);

  for (const node of nodes) {
    if (node.id === center) continue;
    if (node.fx === undefined && node.fy === undefined) {
      // Nodes only reachable through non-center paths in focus set (unusual): ring below center.
      const orphanAngle = Math.PI / 2;
      node.fx = radius * 0.65 * Math.cos(orphanAngle);
      node.fy = radius * 0.65 * Math.sin(orphanAngle);
    }
  }
}

function placeOnArc(ids, byId, centerAngle, radius) {
  if (!ids.length) return;

  const spread = Math.min(Math.PI * 0.92, Math.PI * 0.35 + ids.length * 0.11);
  const step = ids.length === 1 ? 0 : spread / (ids.length - 1);
  const start = centerAngle - spread / 2;

  for (let i = 0; i < ids.length; i += 1) {
    const angle = ids.length === 1 ? centerAngle : start + step * i;
    const node = byId.get(ids[i]);
    if (!node) continue;
    node.fx = radius * Math.cos(angle);
    node.fy = radius * Math.sin(angle);
  }
}

export function clearRadialPin(nodes) {
  for (const node of nodes) {
    delete node.fx;
    delete node.fy;
  }
}
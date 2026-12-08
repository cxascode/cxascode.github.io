import { resolveGuiMenuPath } from "./guiMenuPaths.js";

/** @typedef {{ id: string, label: string, color: string }} DependencyGraphCategory */

/** @type {ReadonlyArray<DependencyGraphCategory>} */
export const DEPENDENCY_GRAPH_CATEGORIES = [
  { id: "architect", label: "Architect", color: "#5b4db8" },
  { id: "routing", label: "Routing & ACD", color: "#2a60ff" },
  { id: "outbound", label: "Outbound", color: "#0f766e" },
  { id: "telephony", label: "Telephony", color: "#0369a1" },
  { id: "users", label: "Users & groups", color: "#7c3aed" },
  { id: "auth", label: "Auth & divisions", color: "#9b4a96" },
  { id: "integrations", label: "Integrations", color: "#c2410c" },
  { id: "knowledge", label: "Knowledge", color: "#0891b2" },
  { id: "quality", label: "Quality", color: "#ca8a04" },
  { id: "wfm", label: "Workforce management", color: "#059669" },
  { id: "analytics", label: "Analytics", color: "#4f46e5" },
  { id: "account", label: "Account & admin", color: "#64748b" },
  { id: "other", label: "Other / unmapped", color: "#6b7785" },
];

const CATEGORY_BY_ID = new Map(DEPENDENCY_GRAPH_CATEGORIES.map((c) => [c.id, c]));

const MENU_HEAD_TO_CATEGORY = new Map(
  [
    ["Architect", "architect"],
    ["Routing", "routing"],
    ["Outbound", "outbound"],
    ["Telephony", "telephony"],
    ["User Management", "users"],
    ["Contact Center", "routing"],
    ["Integrations", "integrations"],
    ["Knowledge", "knowledge"],
    ["Quality", "quality"],
    ["Workforce Management", "wfm"],
    ["Analytics", "analytics"],
    ["Account", "account"],
    ["Admin", "account"],
    ["Authorization", "auth"],
    ["Directory", "account"],
    ["Organization", "account"],
    ["Digital", "integrations"],
    ["Messaging", "routing"],
    ["Conversation", "routing"],
  ].map(([head, id]) => [head.toLowerCase(), id])
);

const TYPE_PREFIX_TO_CATEGORY = [
  ["architect", "architect"],
  ["routing", "routing"],
  ["outbound", "outbound"],
  ["telephony", "telephony"],
  ["user", "users"],
  ["users", "users"],
  ["group", "users"],
  ["auth", "auth"],
  ["integration", "integrations"],
  ["knowledge", "knowledge"],
  ["quality", "quality"],
  ["workforcemanagement", "wfm"],
  ["analytics", "analytics"],
  ["flow", "architect"],
  ["script", "architect"],
  ["oauth", "auth"],
  ["conversation", "routing"],
  ["messaging", "routing"],
  ["task_management", "routing"],
  ["recording", "quality"],
  ["responsemanagement", "knowledge"],
  ["webdeployments", "integrations"],
  ["agentic", "architect"],
];

function categoryFromMenuPath(menuPath) {
  const head = (menuPath || "").split(">")[0]?.trim();
  if (!head) return "";
  const mapped = MENU_HEAD_TO_CATEGORY.get(head.toLowerCase());
  if (mapped) return mapped;
  return head
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

function categoryFromResourceType(resourceType) {
  const type = (resourceType || "").trim();
  if (!type.startsWith("genesyscloud_")) return "other";
  const rest = type.slice("genesyscloud_".length);
  for (const [prefix, categoryId] of TYPE_PREFIX_TO_CATEGORY) {
    if (rest === prefix || rest.startsWith(`${prefix}_`)) return categoryId;
  }
  return "other";
}

export function resolveDependencyGraphCategory(resourceType, overrides, guiMenuPaths) {
  const menuPath = resolveGuiMenuPath(resourceType, overrides, guiMenuPaths);
  const fromMenu = categoryFromMenuPath(menuPath);
  const id =
    (fromMenu && CATEGORY_BY_ID.has(fromMenu) ? fromMenu : "") ||
    categoryFromResourceType(resourceType);
  return CATEGORY_BY_ID.get(id) || CATEGORY_BY_ID.get("other");
}

export function dependencyGraphCategoryColor(categoryId) {
  return CATEGORY_BY_ID.get(categoryId)?.color || CATEGORY_BY_ID.get("other").color;
}

/**
 * Legend entries for categories present in the current node set.
 * @param {string[]} resourceTypes
 */
export function buildDependencyGraphLegend(resourceTypes, overrides, guiMenuPaths) {
  const present = new Map();

  for (const type of resourceTypes) {
    const category = resolveDependencyGraphCategory(type, overrides, guiMenuPaths);
    if (!present.has(category.id)) {
      present.set(category.id, { ...category, count: 0 });
    }
    present.get(category.id).count += 1;
  }

  return [...present.values()].sort((a, b) => a.label.localeCompare(b.label));
}
import {
  appRootPathname,
  attributeIndexLocation,
  creationOrderLocation,
  dependencyGraphLocation,
  DIALOG_ATTRIBUTE_INDEX,
  DIALOG_CREATION_ORDER,
  DIALOG_DEPENDENCY_GRAPH,
  DIALOG_DEBUGGING,
  DIALOG_ENV_VARS,
  DIALOG_RELEASE_NOTES,
  DIALOG_RELEASE_MAPPING,
  DIALOG_SITE_UPDATES,
  dialogPathname,
  releaseMappingLocation,
  readDialogFilterFromLocation,
  readAttributeIndexFilterFromLocation,
  readCreationOrderFilterFromLocation,
  readDependencyGraphFilterFromLocation,
  readDialogFromLocation,
  readDialogFromPathname,
  readResourceTypeFromLocation,
  readResourceTypeFromPathname,
  readLegacyAttributeIndexFilterFromPath,
  readSiteUpdatesEntryFromPath,
  readSiteUpdatesEntryFromLocation,
  readVersionFromLocation,
  readVersionFromPathname,
  resourcePathname,
  siteUpdatesLocation,
  toVersionPathSegment,
} from "./appPermalinks.js";

const PRODUCTION_ORIGIN = "https://cxascode.github.io";

const DEFAULT_TITLE = "CX as Code — Genesys Cloud Terraform Explorer";
const DEFAULT_DESCRIPTION =
  "CX as Code reference for Genesys Cloud Terraform. Browse resource types, dependencies, release notes, attribute history, export templates, the Export builder for multi-type genesyscloud_tf_export workflows, and Stagehand for Genesys Cloud admin tools.";

const DIALOG_SEO = {
  [DIALOG_RELEASE_NOTES]: {
    title: "Release notes — CX as Code Explorer",
    description:
      "Genesys Cloud Terraform provider release notes on CX as Code Explorer. Browse version history and resource changes.",
  },
  [DIALOG_SITE_UPDATES]: {
    title: "Site updates — CX as Code Explorer",
    description:
      "What's new on CX as Code Explorer: site improvements, features, and quality-of-life updates.",
  },
  [DIALOG_CREATION_ORDER]: {
    title: "Creation order — CX as Code Explorer",
    description:
      "Suggested Genesys Cloud Terraform resource creation order by dependency tier for CX as Code deployments.",
  },
  [DIALOG_DEPENDENCY_GRAPH]: {
    title: "Dependency graph — CX as Code Explorer",
    description:
      "Interactive graph of Genesys Cloud Terraform resource dependencies from the CX as Code Explorer provider dependency tree.",
  },
  [DIALOG_ATTRIBUTE_INDEX]: {
    title: "Attribute index — CX as Code Explorer",
    description:
      "Genesys Cloud Terraform provider attribute change index: introduced, updated, and removed fields across resources.",
  },
  [DIALOG_ENV_VARS]: {
    title: "Provider environment variables — CX as Code Explorer",
    description:
      "Catalog of Genesys Cloud Terraform provider environment variables used by genesyscloud_tf_export, including export-template mappings.",
  },
  [DIALOG_RELEASE_MAPPING]: {
    title: "Release map — CX as Code Explorer",
    description:
      "Genesys Cloud Terraform provider releases, merged dev pull requests, linked Jira issues, and provider package folders touched per PR.",
  },
  [DIALOG_DEBUGGING]: {
    title: "Debugging — CX as Code Explorer",
    description:
      "Enable Terraform provider logging (TF_LOG) or Genesys Cloud SDK debug output (sdk_debug) when troubleshooting CX as Code deployments.",
  },
};

function pageOrigin() {
  if (typeof window === "undefined") return PRODUCTION_ORIGIN;

  const { hostname } = window.location;
  if (hostname === "cxascode.github.io" || hostname === "www.cxascode.github.io") {
    return PRODUCTION_ORIGIN;
  }

  return window.location.origin;
}

function resolveVersion(version) {
  const trimmed = (version || "").trim();
  if (trimmed && trimmed !== "latest") return trimmed.replace(/^v/i, "");
  return readVersionFromLocation();
}

function versionLabel(version) {
  return toVersionPathSegment(version) || "";
}

function buildResourceDescription(resourceType, version) {
  const label = versionLabel(version);
  const suffix = label ? ` (${label})` : "";
  return `Dependencies, export templates, attribute history, and Export builder entry for ${resourceType}${suffix} in the Genesys Cloud Terraform provider. Also linked: Stagehand admin browser extension.`;
}

function buildResourceTitle(resourceType, version) {
  const label = versionLabel(version);
  const suffix = label ? ` (${label})` : "";
  return `${resourceType}${suffix} — CX as Code Explorer`;
}

function buildDialogTitle(dialogId, version) {
  const label = versionLabel(version);
  const suffix = label ? ` (${label})` : "";
  const base = DIALOG_SEO[dialogId]?.title?.replace(" — CX as Code Explorer", "") || "";
  return `${base}${suffix} — CX as Code Explorer`;
}

export function resolvePageSeo({
  activeType,
  selectedVersion,
  releaseNotesOpen,
  siteUpdatesOpen,
  creationOrderOpen,
  attributeIndexOpen,
  envVarsOpen,
  releaseMappingOpen,
  debuggingOpen,
  attributeIndexFilter = "",
  creationOrderFilter = "",
  dependencyGraphOpen = false,
  dependencyGraphFilter = "",
  releaseMappingFilter = "",
  siteUpdatesEntry = "",
}) {
  const version = resolveVersion(selectedVersion);
  const attributeFilter =
    (attributeIndexFilter || "").trim() || readAttributeIndexFilterFromLocation();
  const orderFilter =
    (creationOrderFilter || "").trim() || readCreationOrderFilterFromLocation();

  if (releaseNotesOpen) {
    return { dialogId: DIALOG_RELEASE_NOTES, resourceType: "", version };
  }
  if (siteUpdatesOpen) {
    return {
      dialogId: DIALOG_SITE_UPDATES,
      resourceType: (siteUpdatesEntry || "").trim() || readSiteUpdatesEntryFromLocation(),
      version: "",
    };
  }
  if (creationOrderOpen) {
    return {
      dialogId: DIALOG_CREATION_ORDER,
      resourceType: orderFilter,
      version,
    };
  }
  if (dependencyGraphOpen) {
    const graphFilter =
      (dependencyGraphFilter || "").trim() || readDependencyGraphFilterFromLocation();
    return {
      dialogId: DIALOG_DEPENDENCY_GRAPH,
      resourceType: graphFilter,
      version,
    };
  }
  if (attributeIndexOpen) {
    return {
      dialogId: DIALOG_ATTRIBUTE_INDEX,
      resourceType: attributeFilter,
      version,
    };
  }
  if (envVarsOpen) {
    return { dialogId: DIALOG_ENV_VARS, resourceType: "", version };
  }
  if (releaseMappingOpen) {
    return {
      dialogId: DIALOG_RELEASE_MAPPING,
      resourceType: (releaseMappingFilter || "").trim() || readDialogFilterFromLocation(),
      version: "",
    };
  }
  if (debuggingOpen) {
    return { dialogId: DIALOG_DEBUGGING, resourceType: "", version: "" };
  }

  const dialogFromUrl = readDialogFromLocation();
  if (dialogFromUrl) {
    return {
      dialogId: dialogFromUrl,
      resourceType:
        dialogFromUrl === DIALOG_ATTRIBUTE_INDEX
          ? readAttributeIndexFilterFromLocation()
          : dialogFromUrl === DIALOG_CREATION_ORDER
            ? readCreationOrderFilterFromLocation()
            : dialogFromUrl === DIALOG_DEPENDENCY_GRAPH
              ? readDependencyGraphFilterFromLocation()
              : "",
      version,
    };
  }

  return {
    dialogId: "",
    resourceType: activeType || readResourceTypeFromLocation(),
    version,
  };
}

function buildAttributeIndexDescription(filter, version) {
  const label = versionLabel(version);
  const suffix = label ? ` (${label})` : "";
  const trimmed = (filter || "").trim();
  if (trimmed) {
    return `Attribute change history matching "${trimmed}"${suffix} in the Genesys Cloud Terraform provider.`;
  }
  return DIALOG_SEO[DIALOG_ATTRIBUTE_INDEX].description;
}

function buildAttributeIndexTitle(filter, version) {
  const label = versionLabel(version);
  const suffix = label ? ` (${label})` : "";
  const trimmed = (filter || "").trim();
  if (trimmed) {
    return `Attribute history: ${trimmed}${suffix} — CX as Code Explorer`;
  }
  return buildDialogTitle(DIALOG_ATTRIBUTE_INDEX, version);
}

function buildCreationOrderDescription(filter, version) {
  const label = versionLabel(version);
  const suffix = label ? ` (${label})` : "";
  const trimmed = (filter || "").trim();
  if (trimmed) {
    return `Creation order for resource types matching "${trimmed}"${suffix} in the Genesys Cloud Terraform provider.`;
  }
  return DIALOG_SEO[DIALOG_CREATION_ORDER].description;
}

function buildCreationOrderTitle(filter, version) {
  const label = versionLabel(version);
  const suffix = label ? ` (${label})` : "";
  const trimmed = (filter || "").trim();
  if (trimmed) {
    return `Creation order: ${trimmed}${suffix} — CX as Code Explorer`;
  }
  return buildDialogTitle(DIALOG_CREATION_ORDER, version);
}

function buildDependencyGraphDescription(filter, version) {
  const label = versionLabel(version);
  const suffix = label ? ` (${label})` : "";
  const trimmed = (filter || "").trim();
  if (trimmed) {
    return `Dependency graph centered on ${trimmed}${suffix}: depends-on and dependency-for relationships in the Genesys Cloud Terraform provider.`;
  }
  return DIALOG_SEO[DIALOG_DEPENDENCY_GRAPH].description;
}

function buildDependencyGraphTitle(filter, version) {
  const label = versionLabel(version);
  const suffix = label ? ` (${label})` : "";
  const trimmed = (filter || "").trim();
  if (trimmed) {
    return `Dependency graph: ${trimmed}${suffix} — CX as Code Explorer`;
  }
  return buildDialogTitle(DIALOG_DEPENDENCY_GRAPH, version);
}

function buildReleaseMappingDescription(filter) {
  const trimmed = (filter || "").trim();
  if (trimmed) {
    return `Release map results for "${trimmed}" — match by provider version, pull request, Jira key, provider package slug, or PR title.`;
  }
  return DIALOG_SEO[DIALOG_RELEASE_MAPPING].description;
}

function buildReleaseMappingTitle(filter) {
  const trimmed = (filter || "").trim();
  if (trimmed) {
    return `Release map: ${trimmed} — CX as Code Explorer`;
  }
  return DIALOG_SEO[DIALOG_RELEASE_MAPPING].title;
}

export function pageSeoStateFromPathname(pathname) {
  const dialogId = readDialogFromPathname(pathname);
  const version = readVersionFromPathname(pathname);

  if (dialogId) {
    if (dialogId === DIALOG_SITE_UPDATES) {
      return {
        dialogId,
        resourceType: readSiteUpdatesEntryFromPath(pathname),
        version: "",
      };
    }
    if (dialogId === DIALOG_ATTRIBUTE_INDEX) {
      return {
        dialogId,
        resourceType: readLegacyAttributeIndexFilterFromPath(pathname),
        version,
      };
    }
    return { dialogId, resourceType: "", version };
  }

  return {
    dialogId: "",
    resourceType: readResourceTypeFromPathname(pathname),
    version,
  };
}

export function pageSeoForState({ dialogId, resourceType, version = "" }) {
  if (dialogId === DIALOG_SITE_UPDATES) {
    const entry = (resourceType || "").trim();
    return {
      title: buildDialogTitle(DIALOG_SITE_UPDATES, ""),
      description: DIALOG_SEO[DIALOG_SITE_UPDATES].description,
      pathname: siteUpdatesLocation(entry),
    };
  }

  if (dialogId === DIALOG_ATTRIBUTE_INDEX) {
    return {
      title: buildAttributeIndexTitle(resourceType, version),
      description: buildAttributeIndexDescription(resourceType, version),
      pathname: attributeIndexLocation(resourceType, version),
    };
  }

  if (dialogId === DIALOG_CREATION_ORDER) {
    return {
      title: buildCreationOrderTitle(resourceType, version),
      description: buildCreationOrderDescription(resourceType, version),
      pathname: creationOrderLocation(resourceType, version),
    };
  }

  if (dialogId === DIALOG_DEPENDENCY_GRAPH) {
    return {
      title: buildDependencyGraphTitle(resourceType, version),
      description: buildDependencyGraphDescription(resourceType, version),
      pathname: dependencyGraphLocation(resourceType, version),
    };
  }

  if (dialogId === DIALOG_RELEASE_MAPPING) {
    return {
      title: buildReleaseMappingTitle(resourceType),
      description: buildReleaseMappingDescription(resourceType),
      pathname: releaseMappingLocation(resourceType),
    };
  }

  if (dialogId && DIALOG_SEO[dialogId]) {
    const { description } = DIALOG_SEO[dialogId];
    return {
      title: buildDialogTitle(dialogId, version),
      description,
      pathname: dialogPathname(dialogId, version),
    };
  }

  const typed = (resourceType || "").trim();
  if (typed) {
    return {
      title: buildResourceTitle(typed, version),
      description: buildResourceDescription(typed, version),
      pathname: resourcePathname(typed, version),
    };
  }

  return {
    title: DEFAULT_TITLE,
    description: DEFAULT_DESCRIPTION,
    pathname: appRootPathname(),
  };
}

function upsertMetaByName(name, content) {
  let el = document.querySelector(`meta[name="${name}"]`);
  if (!el) {
    el = document.createElement("meta");
    el.setAttribute("name", name);
    document.head.appendChild(el);
  }
  el.setAttribute("content", content);
}

function upsertMetaByProperty(property, content) {
  let el = document.querySelector(`meta[property="${property}"]`);
  if (!el) {
    el = document.createElement("meta");
    el.setAttribute("property", property);
    document.head.appendChild(el);
  }
  el.setAttribute("content", content);
}

function upsertCanonical(href) {
  let el = document.querySelector('link[rel="canonical"]');
  if (!el) {
    el = document.createElement("link");
    el.rel = "canonical";
    document.head.appendChild(el);
  }
  el.href = href;
}

export function applyPageSeo(state) {
  if (typeof document === "undefined") return;

  const { title, description, pathname } = pageSeoForState(state);
  const url = new URL(pathname, pageOrigin()).toString();

  document.title = title;
  upsertCanonical(url);
  upsertMetaByName("description", description);
  upsertMetaByProperty("og:title", title);
  upsertMetaByProperty("og:description", description);
  upsertMetaByProperty("og:url", url);
  upsertMetaByName("twitter:title", title);
  upsertMetaByName("twitter:description", description);
}

/**
 * Shape of overrides.json served to customers (GitHub Pages /dist).
 * Maintainer-only keys stay in public/overrides.json in git and are stripped at publish.
 */
export function overridesForPublish(overrides) {
  if (!overrides || typeof overrides !== "object" || Array.isArray(overrides)) {
    return overrides;
  }
  const { by_type: _byType, ...published } = overrides;
  return published;
}
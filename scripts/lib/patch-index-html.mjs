const PRODUCTION_ORIGIN = "https://cxascode.github.io";

function replaceFirst(html, pattern, replacement) {
  if (!pattern.test(html)) return html;
  return html.replace(pattern, replacement);
}

function replaceTitle(html, title) {
  const escaped = escapeHtml(title);
  return replaceFirst(html, /<title>[^<]*<\/title>/, `<title>${escaped}</title>`);
}

function replaceMeta(html, attribute, key, content) {
  const escaped = escapeHtml(content);
  const pattern = new RegExp(
    `<meta\\s+${attribute}="${escapeRegex(key)}"[^>]*content="[^"]*"[^>]*>`,
    "i"
  );
  const replacement = `<meta ${attribute}="${key}" content="${escaped}" />`;
  return replaceFirst(html, pattern, replacement);
}

function replaceCanonical(html, href) {
  const escaped = escapeHtml(href);
  const pattern = /<link\s+rel="canonical"[^>]*href="[^"]*"[^>]*>/i;
  return replaceFirst(html, pattern, `<link rel="canonical" href="${escaped}" />`);
}

function escapeHtml(value) {
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export function patchIndexHtmlSeo(html, { title, description, pathname }) {
  const url = new URL(pathname, PRODUCTION_ORIGIN).toString();
  let out = html;
  out = replaceTitle(out, title);
  out = replaceMeta(out, "name", "description", description);
  out = replaceCanonical(out, url);
  out = replaceMeta(out, "property", "og:title", title);
  out = replaceMeta(out, "property", "og:description", description);
  out = replaceMeta(out, "property", "og:url", url);
  out = replaceMeta(out, "name", "twitter:title", title);
  out = replaceMeta(out, "name", "twitter:description", description);
  return out;
}
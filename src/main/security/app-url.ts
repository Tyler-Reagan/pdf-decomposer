// Where the renderer is legitimately loaded from, and checks against it.
// Pure (no Electron imports): main resolves the two inputs once at startup
// and passes them in, so the comparison logic is unit-testable.

export interface AppOrigin {
  // Dev server URL (electron-vite's ELECTRON_RENDERER_URL), when in dev.
  devServerUrl?: string;
  // file:// URL of the bundled renderer/index.html, used when packaged.
  rendererIndexUrl: string;
}

// Windows and default macOS volumes compare paths case-insensitively, and a
// packaged .app path can differ in case from the URL Electron reports.
const CASE_INSENSITIVE_PATHS =
  process.platform === "win32" || process.platform === "darwin";

function parse(url: string): URL | null {
  try {
    return new URL(url);
  } catch {
    return null;
  }
}

// Percent-encoded paths (e.g. an app installed in "/Applications/My App.app")
// must compare as the same path, not as different strings.
function comparablePathname(u: URL): string | null {
  let decoded: string;
  try {
    decoded = decodeURIComponent(u.pathname);
  } catch {
    decoded = u.pathname;
  }
  return CASE_INSENSITIVE_PATHS ? decoded.toLowerCase() : decoded;
}

// A renderer page must be a local file (no host) so file://localhost/… and
// remote origins never pass. The URL parser normalises file://localhost/… to
// an empty host, so the raw authority is checked too.
function isLocalFileUrl(rawUrl: string, u: URL): boolean {
  if (u.protocol !== "file:" || u.host !== "") return false;
  const authority = /^file:\/\/([^/]*)/i.exec(rawUrl);
  return authority === null || authority[1] === "";
}

// True when `url` is the app's own page: same origin as the dev server in
// dev; otherwise exactly the bundled index.html (ignoring query/hash).
export function isAppPageUrl(url: string, origin: AppOrigin): boolean {
  const u = parse(url);
  if (!u) return false;
  if (origin.devServerUrl) {
    const dev = parse(origin.devServerUrl);
    return dev !== null && u.origin === dev.origin;
  }
  const index = parse(origin.rendererIndexUrl);
  if (
    !index ||
    !isLocalFileUrl(url, u) ||
    !isLocalFileUrl(origin.rendererIndexUrl, index)
  ) {
    return false;
  }
  const pagePath = comparablePathname(u);
  const indexPath = comparablePathname(index);
  return pagePath !== null && indexPath !== null && pagePath === indexPath;
}

// True when an IPC sender frame's URL belongs to the app: the dev server
// origin in dev, or any file under the bundled renderer directory.
export function isTrustedSenderUrl(url: string, origin: AppOrigin): boolean {
  const u = parse(url);
  if (!u) return false;
  if (origin.devServerUrl) {
    const dev = parse(origin.devServerUrl);
    return dev !== null && u.origin === dev.origin;
  }
  const index = parse(origin.rendererIndexUrl);
  if (
    !index ||
    !isLocalFileUrl(url, u) ||
    !isLocalFileUrl(origin.rendererIndexUrl, index)
  ) {
    return false;
  }
  const pagePath = comparablePathname(u);
  const indexPath = comparablePathname(index);
  if (pagePath === null || indexPath === null) return false;
  // Decoding must not smuggle a parent reference past the directory prefix.
  if (pagePath.includes("/../") || pagePath.endsWith("/..")) return false;
  const rendererDir = indexPath.slice(0, indexPath.lastIndexOf("/") + 1);
  return pagePath.startsWith(rendererDir);
}

// Only GitHub pages may be handed to the OS browser (Check for Updates).
export function isAllowedExternalUrl(url: string): boolean {
  const u = parse(url);
  return u !== null && u.protocol === "https:" && u.hostname === "github.com";
}

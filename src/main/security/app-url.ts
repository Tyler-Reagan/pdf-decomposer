// Where the renderer is legitimately loaded from, and checks against it.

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
function comparablePathname(u: URL): string {
  let decoded: string;
  try {
    decoded = decodeURIComponent(u.pathname);
  } catch {
    decoded = u.pathname;
  }
  return CASE_INSENSITIVE_PATHS ? decoded.toLowerCase() : decoded;
}

// The URL parser normalises file://localhost/… to an empty host, so the raw
// authority is checked too.
function isLocalFileUrl(rawUrl: string, u: URL): boolean {
  if (u.protocol !== "file:" || u.host !== "") return false;
  const authority = /^file:\/\/([^/]*)/i.exec(rawUrl);
  return authority === null || authority[1] === "";
}

function isDevServerUrl(u: URL, devServerUrl: string): boolean {
  const dev = parse(devServerUrl);
  return dev !== null && u.origin === dev.origin;
}

// Comparable paths of `u` and the bundled index.html, or null unless both are
// host-less file: URLs.
function localPaths(
  url: string,
  u: URL,
  rendererIndexUrl: string,
): { page: string; index: string } | null {
  const index = parse(rendererIndexUrl);
  if (
    !index ||
    !isLocalFileUrl(url, u) ||
    !isLocalFileUrl(rendererIndexUrl, index)
  ) {
    return null;
  }
  return { page: comparablePathname(u), index: comparablePathname(index) };
}

// True when `url` is the app's own page: same origin as the dev server in
// dev; otherwise exactly the bundled index.html (ignoring query/hash).
export function isAppPageUrl(url: string, origin: AppOrigin): boolean {
  const u = parse(url);
  if (!u) return false;
  if (origin.devServerUrl) return isDevServerUrl(u, origin.devServerUrl);
  const paths = localPaths(url, u, origin.rendererIndexUrl);
  return paths !== null && paths.page === paths.index;
}

// True when an IPC sender frame's URL belongs to the app: the dev server
// origin in dev, or any file under the bundled renderer directory.
export function isTrustedSenderUrl(url: string, origin: AppOrigin): boolean {
  const u = parse(url);
  if (!u) return false;
  if (origin.devServerUrl) return isDevServerUrl(u, origin.devServerUrl);
  const paths = localPaths(url, u, origin.rendererIndexUrl);
  if (!paths) return false;
  // Decoding must not smuggle a parent reference past the directory prefix.
  if (paths.page.includes("/../") || paths.page.endsWith("/..")) return false;
  const rendererDir = paths.index.slice(0, paths.index.lastIndexOf("/") + 1);
  return paths.page.startsWith(rendererDir);
}

// Only GitHub pages may be handed to the OS browser (Check for Updates).
export function isAllowedExternalUrl(url: string): boolean {
  const u = parse(url);
  return u !== null && u.protocol === "https:" && u.hostname === "github.com";
}

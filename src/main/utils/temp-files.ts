import { promises as fs, realpathSync } from "fs";
import * as path from "path";
import { outputFileName, sanitizeOutputBaseName } from "../../shared/filename";

// Drag-dropped files: decide whether a dropped path is the user's real file
// (load and save in place) or something the OS/browser/mail client put in a
// throwaway location (keep a private copy; Save becomes Save As). Electron-
// free so it can be tested; main passes in the temp roots.

const TEMP_DIR_PREFIX = "pdf-decomposer-";
const OWNER_FILE = ".owner.json";

// Display name of the file the user actually dropped, keyed by the temp copy
// it became. A sanitized temp basename (`.._evil name.pdf`) is not a good
// default for the Save As dialog; this keeps the original.
const tempCopyOriginalNames = new Map<string, string>();

function realpathOrSelf(p: string): string {
  try {
    return realpathSync(p);
  } catch {
    return p;
  }
}

// Each root plus its realpath (macOS: /var/folders/… is really
// /private/var/folders/…), de-duplicated.
export function expandTempRoots(roots: string[]): string[] {
  const out = new Set<string>();
  for (const r of roots) {
    if (!r) continue;
    out.add(path.resolve(r));
    out.add(path.resolve(realpathOrSelf(r)));
  }
  return [...out];
}

function isInside(child: string, parent: string): boolean {
  const rel = path.relative(parent, child);
  // `..` must be a whole component: a child literally named "..foo.pdf" has
  // rel "..foo.pdf", which is inside, not a parent reference.
  return (
    rel === "" ||
    (rel !== ".." && !rel.startsWith(".." + path.sep) && !path.isAbsolute(rel))
  );
}

// True if `p` (or what it resolves to) is under any of `roots`. Compared
// case-insensitively: Windows and default macOS volumes are, and erring
// toward "temporary" only means the user gets a Save As dialog.
export function isUnderAnyRoot(p: string, roots: string[]): boolean {
  const lower = (s: string): string => s.toLowerCase();
  const candidates = [path.resolve(p), path.resolve(realpathOrSelf(p))].map(
    lower,
  );
  return roots.some((root) =>
    candidates.some((c) => isInside(c, lower(path.resolve(root)))),
  );
}

export function isPdfBytes(bytes: Uint8Array): boolean {
  const magic = [0x25, 0x50, 0x44, 0x46, 0x2d]; // "%PDF-"
  return bytes.length >= magic.length && magic.every((b, i) => bytes[i] === b);
}

// A live pid means another running instance is still editing its copy.
function isPidAlive(pid: unknown): boolean {
  if (typeof pid !== "number" || !Number.isInteger(pid) || pid <= 0) {
    return false;
  }
  try {
    process.kill(pid, 0);
    return true;
  } catch (err) {
    return (err as NodeJS.ErrnoException)?.code === "EPERM";
  }
}

async function readOwnerPid(dir: string): Promise<number | null> {
  try {
    const raw = await fs.readFile(path.join(dir, OWNER_FILE), "utf8");
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object") return null;
    const pid = (parsed as { pid?: unknown }).pid;
    return typeof pid === "number" ? pid : null;
  } catch {
    return null;
  }
}

// Writes `bytes` into a fresh private dir under `tempBase`; returns the file
// path and the dir (for cleanup). The owner file lets startup cleanup tell a
// crashed session's leftovers from a copy another running instance is using.
// Any write failure removes the whole dir so a half-written copy never leaks.
export async function writeTempCopy(
  tempBase: string,
  name: string,
  bytes: Uint8Array,
): Promise<{ filePath: string; dir: string }> {
  const dir = await fs.mkdtemp(path.join(tempBase, TEMP_DIR_PREFIX));
  const base = sanitizeOutputBaseName(name) || "document";
  const filePath = path.join(dir, outputFileName(base));
  try {
    const owner = JSON.stringify({
      pid: process.pid,
      startedAt: Date.now(),
    });
    await fs.writeFile(path.join(dir, OWNER_FILE), owner);
    await fs.writeFile(filePath, bytes);
    tempCopyOriginalNames.set(path.resolve(filePath), String(name));
    return { filePath, dir };
  } catch (err) {
    await fs.rm(dir, { recursive: true, force: true }).catch(() => {});
    throw err;
  }
}

// The dropped file's own name (not the sanitized temp copy name), for the
// Save As dialog's default. Undefined if this isn't a temp copy from this run.
export function originalTempCopyName(filePath: string): string | undefined {
  try {
    return tempCopyOriginalNames.get(path.resolve(filePath));
  } catch {
    return undefined;
  }
}

// Best-effort removal of copies left behind by earlier sessions (e.g. after
// a crash). Never removes a dir whose owner process is still alive; for the
// rest, skips anything touched within `minAgeMs` (belt and braces for copies
// whose owner file is missing, e.g. an older app version).
export async function removeStaleTempDirs(
  tempBase: string,
  minAgeMs: number,
  now: number = Date.now(),
): Promise<void> {
  let entries: string[];
  try {
    entries = await fs.readdir(tempBase);
  } catch {
    return;
  }
  await Promise.all(
    entries
      .filter((e) => e.startsWith(TEMP_DIR_PREFIX))
      .map(async (e) => {
        const dir = path.join(tempBase, e);
        try {
          const st = await fs.lstat(dir);
          if (!st.isDirectory()) return;
          const ownerPid = await readOwnerPid(dir);
          if (ownerPid !== null && isPidAlive(ownerPid)) return;
          if (now - st.mtimeMs < minAgeMs) return;
          await fs.rm(dir, { recursive: true, force: true });
        } catch {
          // best effort
        }
      }),
  );
}

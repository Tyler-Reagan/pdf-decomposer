// Output file naming, shared by main (which builds the real paths and is the
// authority) and the renderer (which mirrors it to preview names and flag
// conflicts before the user hits Split). Pure string logic — no Node or DOM
// imports — so both layers and the tests can use it.

// eslint-disable-next-line no-control-regex -- control chars are the point
const ILLEGAL_CHARS = /[<>:"/\\|?*\x00-\x1F]/g;
const WINDOWS_RESERVED = /^(CON|PRN|AUX|NUL|COM[1-9]|LPT[1-9])(?=\.|$)/i;

// Turn whatever the user typed into a safe file base name (no extension):
// strips a trailing ".pdf", replaces path separators / reserved characters /
// control characters with "_", trims whitespace and trailing dots, and
// defuses Windows device names (CON, COM1, …). Returns "" when nothing
// usable is left.
export function sanitizeOutputBaseName(name: string): string {
  let base = String(name).trim();
  base = base.replace(/\.pdf$/i, "");
  base = base.replace(ILLEGAL_CHARS, "_");
  base = base.trim().replace(/[. ]+$/, "");
  base = base.replace(WINDOWS_RESERVED, "$1_");
  return base;
}

export function outputFileName(base: string): string {
  return `${base}.pdf`;
}

// Display-only path join that follows the folder's own separator style.
export function previewOutputPath(dir: string, base: string): string {
  const sep = dir.includes("\\") ? "\\" : "/";
  return dir.replace(/[/\\]+$/, "") + sep + outputFileName(base);
}

interface OutputEntry {
  groupId: string;
  dir: string;
  base: string; // already sanitized
}

export interface OutputConflicts {
  duplicates: string[]; // groupIds sharing a folder + name with another output
  matchesSource: string[]; // groupIds that would overwrite the source PDF
  empty: string[]; // groupIds with no usable name
}

// Case-insensitive (Windows and default macOS volumes are), separator-agnostic
// key for comparing paths.
function comparablePath(p: string): string {
  return p.replace(/\\/g, "/").replace(/\/+$/, "").toLowerCase();
}

// Problems that would make a split clobber something: two outputs resolving
// to the same file, an output landing on the source PDF, or a blank name.
// Entries without a folder yet are only checked for a blank name.
export function findOutputConflicts(
  entries: OutputEntry[],
  sourcePath: string,
): OutputConflicts {
  const result: OutputConflicts = {
    duplicates: [],
    matchesSource: [],
    empty: [],
  };
  const source = comparablePath(sourcePath);
  const byPath = new Map<string, string[]>();

  for (const e of entries) {
    if (e.base === "") {
      result.empty.push(e.groupId);
      continue;
    }
    if (e.dir === "") continue;
    const key = comparablePath(previewOutputPath(e.dir, e.base));
    if (key === source) result.matchesSource.push(e.groupId);
    const ids = byPath.get(key) ?? [];
    ids.push(e.groupId);
    byPath.set(key, ids);
  }
  for (const ids of byPath.values()) {
    if (ids.length > 1) result.duplicates.push(...ids);
  }
  return result;
}

export function hasOutputConflicts(c: OutputConflicts): boolean {
  return (
    c.duplicates.length > 0 || c.matchesSource.length > 0 || c.empty.length > 0
  );
}

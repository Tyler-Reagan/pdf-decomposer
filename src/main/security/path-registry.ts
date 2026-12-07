import * as path from "path";

// Allowlist of filesystem locations the renderer is allowed to name in IPC
// calls. Main approves a path only when it came from somewhere the user
// chose (an open/save dialog, a drop, the bundled demo) — so a compromised
// or buggy renderer can't read arbitrary files or write PDFs anywhere.
//
// Pure (no Electron imports) so it's unit-testable; main uses the shared
// `pathRegistry` instance, tests make fresh ones via `createPathRegistry()`.

export interface PathRegistry {
  approveFile(p: string): void;
  approveDir(p: string): void;
  markTemporary(p: string): void;
  isApprovedFile(p: string): boolean;
  isApprovedDir(p: string): boolean;
  isTemporary(p: string): boolean;
  assertApprovedFile(p: string): void;
  assertApprovedOutput(dir: string, filePath: string): void;
}

function normalize(p: string): string {
  if (typeof p !== "string" || p.length === 0 || p.includes("\0")) {
    throw new Error("Invalid path");
  }
  return path.resolve(p);
}

function safeNormalize(p: string): string | null {
  try {
    return normalize(p);
  } catch {
    return null;
  }
}

export function createPathRegistry(): PathRegistry {
  const files = new Set<string>();
  const dirs = new Set<string>();
  const temporary = new Set<string>();

  const registry: PathRegistry = {
    approveFile(p) {
      files.add(normalize(p));
    },
    approveDir(p) {
      dirs.add(normalize(p));
    },
    markTemporary(p) {
      temporary.add(normalize(p));
    },
    isApprovedFile(p) {
      const n = safeNormalize(p);
      return n !== null && files.has(n);
    },
    isApprovedDir(p) {
      const n = safeNormalize(p);
      return n !== null && dirs.has(n);
    },
    isTemporary(p) {
      const n = safeNormalize(p);
      return n !== null && temporary.has(n);
    },
    assertApprovedFile(p) {
      if (!registry.isApprovedFile(p)) {
        throw new Error("Access to this file was not granted");
      }
    },
    assertApprovedOutput(dir, filePath) {
      const d = safeNormalize(dir);
      const f = safeNormalize(filePath);
      if (
        d === null ||
        f === null ||
        !dirs.has(d) ||
        path.dirname(f) !== d ||
        path.basename(f) === ""
      ) {
        throw new Error("Output location was not granted");
      }
    },
  };
  return registry;
}

export const pathRegistry = createPathRegistry();

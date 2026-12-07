import { PDFDocument } from "pdf-lib";
import { promises as fs } from "fs";
import * as path from "path";
import type {
  SplitPdfParams,
  SplitPdfResult,
  SplitProgressEvent,
} from "../../shared/types";
import {
  findOutputConflicts,
  hasOutputConflicts,
  outputFileName,
  sanitizeOutputBaseName,
} from "../../shared/filename";
import { assertSafePdfPath, writeFileAtomic } from "./fs-atomic";

interface SplitOptions {
  onProgress?: (event: SplitProgressEvent) => void;
}

// The file a split group will be written to. Main uses this for the path
// allowlist check before calling splitPdf, so both agree on the path.
export function resolveOutputPath(outputDir: string, baseName: string): string {
  return path.join(outputDir, outputFileName(sanitizeOutputBaseName(baseName)));
}

// Windows and default macOS volumes compare paths case-insensitively.
const CASE_INSENSITIVE_PATHS =
  process.platform === "win32" || process.platform === "darwin";

function collisionKey(p: string): string {
  const resolved = path.resolve(p);
  return CASE_INSENSITIVE_PATHS ? resolved.toLowerCase() : resolved;
}

// Resolve symlinks where the path exists, keeping path.resolve's lexically
// normalised form otherwise (an output file usually doesn't exist yet).
async function realpathOrResolve(p: string): Promise<string> {
  try {
    return await fs.realpath(p);
  } catch {
    return path.resolve(p);
  }
}

// A destroyed window's sender can throw mid-run; progress must never replace
// the result of a split that already succeeded (or failed).
function emitProgress(
  onProgress: SplitOptions["onProgress"],
  event: SplitProgressEvent,
): void {
  if (!onProgress) return;
  try {
    onProgress(event);
  } catch {
    // The renderer is gone; the files are what matter.
  }
}

function assertValidPageIndices(indices: unknown, pageCount: number): void {
  if (!Array.isArray(indices) || indices.length === 0) {
    throw new Error("Each output needs at least one page");
  }
  for (const i of indices) {
    if (!Number.isInteger(i) || i < 0 || i >= pageCount) {
      throw new Error(`Page index ${String(i)} is out of range`);
    }
  }
}

async function exists(p: string): Promise<boolean> {
  try {
    await fs.lstat(p);
    return true;
  } catch {
    return false;
  }
}

// Writes one PDF per group. Everything that can be checked up front (page
// indices, names, collisions, existing files) is checked before the first
// write; a failure after that reports the files already written.
export async function splitPdf(
  params: SplitPdfParams,
  { onProgress }: SplitOptions = {},
): Promise<SplitPdfResult> {
  const { sourcePath, groups, overwrite } = params;
  const total = Array.isArray(groups) ? groups.length : 0;
  const written: string[] = [];
  let currentGroupId: string | undefined;

  try {
    assertSafePdfPath(sourcePath, "source path");
    if (total === 0) throw new Error("Nothing to split");

    const sourcePdf = await PDFDocument.load(await fs.readFile(sourcePath));
    const pageCount = sourcePdf.getPageCount();

    const outputs = groups.map((g) => {
      assertValidPageIndices(g.pageIndices, pageCount);
      return {
        groupId: g.groupId,
        dir: g.outputDir,
        base: sanitizeOutputBaseName(g.baseName),
        outputPath: resolveOutputPath(g.outputDir, g.baseName),
        pageIndices: g.pageIndices,
      };
    });

    const conflicts = findOutputConflicts(outputs, sourcePath);
    if (hasOutputConflicts(conflicts)) {
      if (conflicts.empty.length > 0) throw new Error("Enter a file name");
      if (conflicts.matchesSource.length > 0) {
        throw new Error("An output would overwrite the PDF being split");
      }
      throw new Error("Two outputs have the same name in the same folder");
    }

    // The string checks above can't see through symlinks or `..` in a folder
    // path. Resolve each output's real folder and compare those, so a
    // symlinked folder (or two spellings of one folder) can't write over the
    // source PDF or each other.
    const sourceKey = collisionKey(await realpathOrResolve(sourcePath));
    const realOutputs = new Map<string, string>(); // collision key -> real path
    for (const o of outputs) {
      const realOutput = path.resolve(
        await realpathOrResolve(o.dir),
        path.basename(o.outputPath),
      );
      const key = collisionKey(realOutput);
      if (key === sourceKey) {
        throw new Error("An output would overwrite the PDF being split");
      }
      if (realOutputs.has(key)) {
        throw new Error("Two outputs have the same name in the same folder");
      }
      realOutputs.set(key, realOutput);
    }

    // Same normalisation for the on-disk check: `dir/../dir/x.pdf` must find
    // `dir/x.pdf` rather than write a second file over it.
    for (const realOutput of realOutputs.values()) {
      if (!overwrite && (await exists(realOutput))) {
        throw new Error(`${path.basename(realOutput)} already exists`);
      }
    }

    for (let i = 0; i < outputs.length; i++) {
      const o = outputs[i];
      currentGroupId = o.groupId;
      emitProgress(onProgress, {
        current: i,
        total,
        groupId: o.groupId,
        outputPath: o.outputPath,
      });

      const outPdf = await PDFDocument.create();
      const pages = await outPdf.copyPages(sourcePdf, o.pageIndices);
      pages.forEach((p) => outPdf.addPage(p));

      await writeFileAtomic(o.outputPath, await outPdf.save());
      written.push(o.outputPath);
    }
    currentGroupId = undefined;

    emitProgress(onProgress, { current: total, total, done: true });
    return { success: true, outputPaths: written };
  } catch (err) {
    emitProgress(onProgress, {
      current: written.length,
      total,
      done: true,
    });
    const error = err instanceof Error ? err.message : String(err);
    return {
      success: false,
      outputPaths: written,
      ...(currentGroupId ? { failedGroupId: currentGroupId } : {}),
      error,
    };
  }
}

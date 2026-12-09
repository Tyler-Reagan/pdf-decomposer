import * as path from "path";
import type { OutputTarget } from "../../shared/types";

export interface OutputConflictDeps {
  resolveOutputPath(outputDir: string, baseName: string): string;
  // fs.realpath when the folder exists, path.resolve otherwise — the same
  // normalization splitPdf uses, so a symlinked folder can't hide a file.
  realpathOrResolve(p: string): Promise<string>;
  assertApprovedOutput(outputDir: string, outputPath: string): void;
  fileExists(p: string): Promise<boolean>;
}

export async function findExistingOutputs(
  targets: unknown,
  deps: OutputConflictDeps,
): Promise<string[]> {
  if (!Array.isArray(targets)) throw new Error("Invalid outputs");

  const existing: string[] = [];
  for (const target of targets as OutputTarget[]) {
    const outputDir = target?.outputDir;
    const baseName = target?.baseName;
    if (typeof outputDir !== "string" || typeof baseName !== "string") {
      throw new Error("Invalid outputs");
    }
    const outputPath = deps.resolveOutputPath(outputDir, baseName);
    deps.assertApprovedOutput(outputDir, outputPath);
    const realOutputPath = path.resolve(
      await deps.realpathOrResolve(outputDir),
      path.basename(outputPath),
    );
    if (await deps.fileExists(realOutputPath)) existing.push(outputPath);
  }
  return existing;
}

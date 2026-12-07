import type { OutputTarget } from "../../shared/types";

// Which requested outputs already exist on disk. Injectable so the handler's
// decision logic can be tested without Electron/registry state.

export interface OutputConflictDeps {
  resolveOutputPath(outputDir: string, baseName: string): string;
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
    if (await deps.fileExists(outputPath)) existing.push(outputPath);
  }
  return existing;
}

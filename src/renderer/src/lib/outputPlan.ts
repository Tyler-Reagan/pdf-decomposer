// Pure output-planning helpers for the configuring phase: which groups are
// outputs, where each file goes, what the split call receives, and which cards
// have a problem. No React, store, or DOM imports.

import type { MetaGroupDirConfig, OutputFile, PageGroup } from "../types/pdf";
import type { SplitGroup } from "../../../shared/types";
import {
  findOutputConflicts,
  outputFileName,
  sanitizeOutputBaseName,
} from "../../../shared/filename";

export interface OutputPlanInput {
  groups: readonly PageGroup[];
  outputFiles: readonly OutputFile[];
  sourcePath: string;
  saveDirectory: string;
  outputDirs: Record<string, string>;
  applyDirToAll: boolean;
  dirOverrides: ReadonlySet<string>;
  metaGroupDirs: Record<string, MetaGroupDirConfig>;
}

type OutputDirConfig = Omit<OutputPlanInput, "groups">;

// Groups that will produce a file: only groups with pages assigned.
export function activeOutputGroups(groups: readonly PageGroup[]): PageGroup[] {
  return groups.filter((g) => g.pageIndices.length > 0);
}

export function fileBaseNameFor(
  outputFiles: readonly OutputFile[],
  groupId: string,
): string {
  return outputFiles.find((f) => f.groupId === groupId)?.outputFileName ?? "";
}

// Where a group's file goes. Precedence, matching the previous component:
// a per-card override wins, then a meta group's shared folder, then
// "same location for all", then the group's own folder.
export function effectiveOutputDir(
  config: OutputDirConfig,
  group: PageGroup,
): string {
  if (config.dirOverrides.has(group.id)) {
    return config.outputDirs[group.id] ?? "";
  }

  if (group.metaGroupId) {
    const mgState = config.metaGroupDirs[group.metaGroupId];
    if (mgState?.applyToAll) return mgState.dir;
    return config.outputDirs[group.id] ?? "";
  }

  if (config.applyDirToAll) return config.saveDirectory;

  return config.outputDirs[group.id] ?? "";
}

// Exactly what the split IPC call receives (main sanitizes the base again).
export function buildSplitGroups(input: OutputPlanInput): SplitGroup[] {
  return activeOutputGroups(input.groups).map((g) => ({
    groupId: g.id,
    outputDir: effectiveOutputDir(input, g),
    baseName: fileBaseNameFor(input.outputFiles, g.id),
    pageIndices: g.pageIndices,
  }));
}

interface OutputProblems {
  conflicts: ReturnType<typeof findOutputConflicts>;
  byGroup: Record<string, string | undefined>;
}

// Card-level problem messages plus the raw conflicts used to gate Split.
export function outputProblems(input: OutputPlanInput): OutputProblems {
  const active = activeOutputGroups(input.groups);
  const conflicts = findOutputConflicts(
    active.map((g) => ({
      groupId: g.id,
      dir: effectiveOutputDir(input, g),
      base: sanitizeOutputBaseName(fileBaseNameFor(input.outputFiles, g.id)),
    })),
    input.sourcePath,
  );

  const byGroup: Record<string, string | undefined> = {};
  for (const g of active) {
    if (conflicts.empty.includes(g.id)) {
      byGroup[g.id] = "Enter a file name";
    } else if (conflicts.matchesSource.includes(g.id)) {
      byGroup[g.id] = "This would overwrite the PDF you're splitting";
    } else if (conflicts.duplicates.includes(g.id)) {
      const base = sanitizeOutputBaseName(
        fileBaseNameFor(input.outputFiles, g.id),
      );
      byGroup[g.id] =
        `Two outputs are named '${outputFileName(base)}' in the same folder`;
    }
  }
  return { conflicts, byGroup };
}

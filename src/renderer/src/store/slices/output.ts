import type {
  MetaGroup,
  MetaGroupDirConfig,
  OutputFile,
  PageGroup,
} from "../../types/pdf";
import { sanitizeOutputBaseName } from "../../../../shared/filename";
import type { PdfStoreSlice } from "../usePdfStore";

// The subset of the store the output-config helpers touch. Kept structural so
// document actions can prune the config on their own draft without a
// cross-slice get()/set() round trip.
interface OutputConfigState {
  outputFiles: OutputFile[];
  outputDirs: Record<string, string>;
  dirOverrides: Set<string>;
  metaGroupDirs: Record<string, MetaGroupDirConfig>;
}

// Remove config for groups and meta groups that no longer exist. Output config
// is not part of undo, so this only ever drops keys for removed ids.
export function pruneOutputConfigState(
  s: OutputConfigState,
  groupIds: readonly string[],
  metaGroupIds: readonly string[],
): void {
  const groups = new Set(groupIds);
  const metaGroups = new Set(metaGroupIds);

  for (const id of Object.keys(s.outputDirs)) {
    if (!groups.has(id)) delete s.outputDirs[id];
  }
  for (const id of Object.keys(s.metaGroupDirs)) {
    if (!metaGroups.has(id)) delete s.metaGroupDirs[id];
  }
  s.outputFiles = s.outputFiles.filter((f) => groups.has(f.groupId));
  for (const id of [...s.dirOverrides]) {
    if (!groups.has(id)) s.dirOverrides.delete(id);
  }
}

export interface OutputSlice {
  outputFiles: OutputFile[];
  setOutputFiles: (files: OutputFile[]) => void;
  updateOutputFile: (
    groupId: string,
    updates: Partial<Omit<OutputFile, "groupId">>,
  ) => void;
  saveDirectory: string;
  setSaveDirectory: (dir: string) => void;

  // Per-group output config. Lives in the store so backing out of the
  // configuring phase and returning keeps names and folders.
  outputDirs: Record<string, string>;
  applyDirToAll: boolean;
  dirOverrides: Set<string>;
  metaGroupDirs: Record<string, MetaGroupDirConfig>;

  // Seed entries that don't exist yet; never overwrite an edited one.
  ensureOutputConfig: (
    groups: readonly PageGroup[],
    metaGroups: readonly MetaGroup[],
    saveDirectory: string,
  ) => void;
  setGroupOutputDir: (groupId: string, dir: string) => void;
  setAllOutputDirs: (groupIds: readonly string[], dir: string) => void;
  setApplyDirToAll: (apply: boolean) => void;
  toggleDirOverride: (groupId: string) => void;
  clearDirOverrides: () => void;
  setMetaGroupDir: (metaGroupId: string, dir: string) => void;
  setMetaGroupApplyToAll: (metaGroupId: string, applyToAll: boolean) => void;
}

export const createOutputSlice: PdfStoreSlice<OutputSlice> = (set) => ({
  outputFiles: [],
  saveDirectory: "",
  outputDirs: {},
  applyDirToAll: false,
  dirOverrides: new Set<string>(),
  metaGroupDirs: {},

  setOutputFiles: (files) =>
    set((s) => {
      s.outputFiles = files;
    }),

  updateOutputFile: (groupId, updates) =>
    set((s) => {
      const f = s.outputFiles.find((f) => f.groupId === groupId);
      if (f) Object.assign(f, updates);
    }),

  setSaveDirectory: (dir) =>
    set((s) => {
      s.saveDirectory = dir;
    }),

  ensureOutputConfig: (groups, metaGroups, saveDirectory) =>
    set((s) => {
      for (const g of groups) {
        if (g.pageIndices.length === 0) continue;
        // An empty folder counts as unset: it adopts the latest chosen
        // default; an explicit folder is never overwritten.
        if (!s.outputDirs[g.id]) s.outputDirs[g.id] = saveDirectory;
        if (!s.outputFiles.some((f) => f.groupId === g.id)) {
          s.outputFiles.push({
            groupId: g.id,
            outputFileName: sanitizeOutputBaseName(g.name),
          });
        }
      }
      for (const mg of metaGroups) {
        const current = s.metaGroupDirs[mg.id];
        if (!current) {
          s.metaGroupDirs[mg.id] = { applyToAll: false, dir: saveDirectory };
        } else if (!current.dir) {
          // Fill the folder without losing an explicit "same location" choice.
          current.dir = saveDirectory;
        }
      }
    }),

  setGroupOutputDir: (groupId, dir) =>
    set((s) => {
      s.outputDirs[groupId] = dir;
      s.saveDirectory = dir;
    }),

  setAllOutputDirs: (groupIds, dir) =>
    set((s) => {
      for (const id of groupIds) s.outputDirs[id] = dir;
      s.saveDirectory = dir;
    }),

  setApplyDirToAll: (apply) =>
    set((s) => {
      s.applyDirToAll = apply;
    }),

  toggleDirOverride: (groupId) =>
    set((s) => {
      if (s.dirOverrides.has(groupId)) s.dirOverrides.delete(groupId);
      else s.dirOverrides.add(groupId);
    }),

  clearDirOverrides: () =>
    set((s) => {
      s.dirOverrides = new Set<string>();
    }),

  setMetaGroupDir: (metaGroupId, dir) =>
    set((s) => {
      const current = s.metaGroupDirs[metaGroupId];
      s.metaGroupDirs[metaGroupId] = {
        applyToAll: current?.applyToAll ?? false,
        dir,
      };
      s.saveDirectory = dir;
    }),

  setMetaGroupApplyToAll: (metaGroupId, applyToAll) =>
    set((s) => {
      const current = s.metaGroupDirs[metaGroupId];
      s.metaGroupDirs[metaGroupId] = {
        applyToAll,
        dir: current?.dir ?? "",
      };
    }),
});

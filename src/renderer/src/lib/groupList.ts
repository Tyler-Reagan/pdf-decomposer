// Derived lists and scans over page groups, shared by the group panel and the
// floating action bar.

import type { PageGroup } from "../types/pdf";

// Groups not inside a meta group ("group" in the UI sense).
export function ungroupedGroups(groups: readonly PageGroup[]): PageGroup[] {
  return groups.filter((g) => g.metaGroupId === null);
}

// The single group containing every selected page, if one does.
export function commonGroupFor(
  selected: readonly number[],
  groups: readonly PageGroup[],
): PageGroup | undefined {
  if (selected.length === 0) return undefined;
  return groups.find((g) => selected.every((p) => g.pageIndices.includes(p)));
}

// Whether any selected page is already assigned to an output file.
export function hasAssignedPages(
  selected: ReadonlySet<number>,
  groups: readonly PageGroup[],
): boolean {
  return groups.some((g) => g.pageIndices.some((p) => selected.has(p)));
}

// Files that can be added to a meta group: its current members plus any
// ungrouped file. Files in other meta groups are excluded.
export function metaGroupCandidates(
  groups: readonly PageGroup[],
  metaGroupId: string,
): PageGroup[] {
  // Current members first, then ungrouped files — the order the checklist
  // has always shown.
  return [
    ...groups.filter((g) => g.metaGroupId === metaGroupId),
    ...groups.filter((g) => g.metaGroupId === null),
  ];
}

import { describe, it, expect } from "vitest";
import type { PageGroup } from "../types/pdf";
import {
  commonGroupFor,
  hasAssignedPages,
  metaGroupCandidates,
  ungroupedGroups,
} from "./groupList";

function group(
  id: string,
  pageIndices: number[],
  metaGroupId: string | null = null,
): PageGroup {
  return { id, name: id, color: "#000000", pageIndices, metaGroupId };
}

describe("ungroupedGroups", () => {
  it("keeps only groups with no meta group", () => {
    expect(
      ungroupedGroups([group("a", [0]), group("b", [1], "mg")]).map(
        (g) => g.id,
      ),
    ).toEqual(["a"]);
  });
});

describe("commonGroupFor", () => {
  const groups = [group("a", [0, 1, 2]), group("b", [3])];

  it("finds the group containing every selected page", () => {
    expect(commonGroupFor([1, 2], groups)?.id).toBe("a");
  });

  it("returns undefined when the selection spans groups", () => {
    expect(commonGroupFor([1, 3], groups)).toBeUndefined();
  });

  it("returns undefined for an empty selection", () => {
    expect(commonGroupFor([], groups)).toBeUndefined();
  });
});

describe("hasAssignedPages", () => {
  const groups = [group("a", [0, 1]), group("b", [2])];

  it("is true when any selected page is assigned", () => {
    expect(hasAssignedPages(new Set([1, 5]), groups)).toBe(true);
  });

  it("is false when no selected page is assigned", () => {
    expect(hasAssignedPages(new Set([4, 5]), groups)).toBe(false);
  });
});

describe("metaGroupCandidates", () => {
  const groups = [
    group("free-1", [0]),
    group("member-1", [1], "mg"),
    group("other", [2], "mg-2"),
    group("free-2", [3]),
    group("member-2", [4], "mg"),
  ];

  it("lists current members first, then ungrouped files", () => {
    expect(metaGroupCandidates(groups, "mg").map((g) => g.id)).toEqual([
      "member-1",
      "member-2",
      "free-1",
      "free-2",
    ]);
  });

  it("excludes files in other meta groups", () => {
    expect(
      metaGroupCandidates(groups, "mg").some((g) => g.id === "other"),
    ).toBe(false);
  });
});

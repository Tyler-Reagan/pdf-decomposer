import { describe, it, expect } from "vitest";
import type { OutputFile, PageGroup } from "../types/pdf";
import {
  activeOutputGroups,
  buildSplitGroups,
  effectiveOutputDir,
  fileBaseNameFor,
  outputProblems,
  type OutputPlanInput,
} from "./outputPlan";

function group(
  id: string,
  pageIndices: number[],
  metaGroupId: string | null = null,
): PageGroup {
  return {
    id,
    name: id,
    color: "#000000",
    pageIndices,
    metaGroupId,
  };
}

function baseInput(overrides: Partial<OutputPlanInput> = {}): OutputPlanInput {
  return {
    groups: [],
    outputFiles: [],
    sourcePath: "/src/doc.pdf",
    saveDirectory: "/save",
    outputDirs: {},
    applyDirToAll: false,
    dirOverrides: new Set<string>(),
    metaGroupDirs: {},
    ...overrides,
  };
}

describe("activeOutputGroups", () => {
  it("keeps only groups with pages assigned", () => {
    const groups = [group("a", [0]), group("b", []), group("c", [2, 3])];
    expect(activeOutputGroups(groups).map((g) => g.id)).toEqual(["a", "c"]);
  });
});

describe("fileBaseNameFor", () => {
  const files: OutputFile[] = [{ groupId: "a", outputFileName: "Report" }];

  it("returns the stored name", () => {
    expect(fileBaseNameFor(files, "a")).toBe("Report");
  });

  it("returns an empty string for a group with no row", () => {
    expect(fileBaseNameFor(files, "missing")).toBe("");
  });
});

describe("effectiveOutputDir", () => {
  const config = (overrides: Partial<OutputPlanInput> = {}) =>
    baseInput({
      outputDirs: { a: "/group-a", b: "/group-b" },
      saveDirectory: "/all",
      ...overrides,
    });

  it("uses the group's own folder by default", () => {
    expect(effectiveOutputDir(config(), group("a", [0]))).toBe("/group-a");
  });

  it("uses the shared folder when 'same location for all' is on", () => {
    expect(
      effectiveOutputDir(config({ applyDirToAll: true }), group("a", [0])),
    ).toBe("/all");
  });

  it("uses the meta group's shared folder for its members", () => {
    expect(
      effectiveOutputDir(
        config({
          applyDirToAll: true,
          metaGroupDirs: { mg: { applyToAll: true, dir: "/meta" } },
        }),
        group("a", [0], "mg"),
      ),
    ).toBe("/meta");
  });

  it("ignores 'same location for all' for a meta group without a shared folder", () => {
    expect(
      effectiveOutputDir(
        config({
          applyDirToAll: true,
          metaGroupDirs: { mg: { applyToAll: false, dir: "/meta" } },
        }),
        group("a", [0], "mg"),
      ),
    ).toBe("/group-a");
  });

  it("lets a per-card override win over everything", () => {
    expect(
      effectiveOutputDir(
        config({
          applyDirToAll: true,
          dirOverrides: new Set(["a"]),
          metaGroupDirs: { mg: { applyToAll: true, dir: "/meta" } },
        }),
        group("a", [0], "mg"),
      ),
    ).toBe("/group-a");
  });

  it("returns an empty string when nothing is configured", () => {
    expect(effectiveOutputDir(baseInput(), group("a", [0]))).toBe("");
  });
});

describe("buildSplitGroups", () => {
  it("maps active groups to their folder, file name and pages", () => {
    const input = baseInput({
      groups: [group("a", [0, 2]), group("b", []), group("c", [1])],
      outputFiles: [
        { groupId: "a", outputFileName: "first" },
        { groupId: "c", outputFileName: "third" },
      ],
      outputDirs: { a: "/out", c: "/other" },
    });

    expect(buildSplitGroups(input)).toEqual([
      {
        groupId: "a",
        outputDir: "/out",
        baseName: "first",
        pageIndices: [0, 2],
      },
      {
        groupId: "c",
        outputDir: "/other",
        baseName: "third",
        pageIndices: [1],
      },
    ]);
  });

  it("keeps the raw name (main sanitizes it again) and an empty one when unset", () => {
    const input = baseInput({
      groups: [group("a", [0]), group("b", [1])],
      outputFiles: [{ groupId: "a", outputFileName: "  Report  " }],
      outputDirs: { a: "/out", b: "/out" },
    });

    expect(buildSplitGroups(input).map((g) => g.baseName)).toEqual([
      "  Report  ",
      "",
    ]);
  });
});

describe("outputProblems", () => {
  const input = (overrides: Partial<OutputPlanInput> = {}) =>
    baseInput({
      groups: [group("a", [0]), group("b", [1]), group("c", [2])],
      outputFiles: [
        { groupId: "a", outputFileName: "same" },
        { groupId: "b", outputFileName: "same" },
        { groupId: "c", outputFileName: "doc" },
      ],
      outputDirs: { a: "/out", b: "/out", c: "/src" },
      ...overrides,
    });

  it("flags blank names", () => {
    const problems = outputProblems(
      input({
        outputFiles: [
          { groupId: "a", outputFileName: "   " },
          { groupId: "b", outputFileName: "same" },
          { groupId: "c", outputFileName: "doc" },
        ],
      }),
    );
    expect(problems.byGroup.a).toBe("Enter a file name");
    expect(problems.conflicts.empty).toEqual(["a"]);
  });

  it("flags two outputs sharing a folder and name", () => {
    const problems = outputProblems(input());
    expect(problems.byGroup.a).toContain("'same.pdf'");
    expect(problems.byGroup.b).toContain("'same.pdf'");
    expect(problems.conflicts.duplicates.sort()).toEqual(["a", "b"]);
  });

  it("flags an output that would overwrite the source", () => {
    const problems = outputProblems(input());
    expect(problems.byGroup.c).toBe(
      "This would overwrite the PDF you're splitting",
    );
    expect(problems.conflicts.matchesSource).toEqual(["c"]);
  });

  it("reports nothing when the plan is clean", () => {
    const problems = outputProblems(
      baseInput({
        groups: [group("a", [0])],
        outputFiles: [{ groupId: "a", outputFileName: "unique" }],
        outputDirs: { a: "/out" },
      }),
    );
    expect(problems.byGroup).toEqual({});
    expect(problems.conflicts.duplicates).toEqual([]);
    expect(problems.conflicts.matchesSource).toEqual([]);
    expect(problems.conflicts.empty).toEqual([]);
  });
});

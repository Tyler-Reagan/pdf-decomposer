import { describe, it, expect } from "vitest";
import {
  sanitizeOutputBaseName,
  outputFileName,
  previewOutputPath,
  findOutputConflicts,
  hasOutputConflicts,
} from "./filename";

describe("sanitizeOutputBaseName", () => {
  it.each([
    ["../x", ".._x"],
    ["a/b", "a_b"],
    ["a\\b", "a_b"],
    ["CON", "CON_"],
    ["con.pdf", "con_"],
    ["Lpt1", "Lpt1_"],
    ["COM1.txt", "COM1_.txt"],
    ["CONSOLE", "CONSOLE"],
    ["X.PDF", "X"],
    ["report.pdf.pdf", "report.pdf"],
    ["report.pdf.", "report"],
    ["report.pdf ", "report"],
    ["  name. ", "name"],
    ['a<b>c:d"e|f?g*h', "a_b_c_d_e_f_g_h"],
    ["tab\there\x00nul\x1Fend", "tab_here_nul_end"],
    ["", ""],
    ["   ", ""],
    ["...", ""],
    [".pdf", ""],
  ])("%j → %j", (input, expected) => {
    expect(sanitizeOutputBaseName(input)).toBe(expected);
  });
});

describe("outputFileName / previewOutputPath", () => {
  it("appends .pdf", () => {
    expect(outputFileName("a")).toBe("a.pdf");
  });

  it("joins with the folder's own separator and drops trailing ones", () => {
    expect(previewOutputPath("/Users/me/out/", "a")).toBe(
      "/Users/me/out/a.pdf",
    );
    expect(previewOutputPath("C:\\Users\\me\\out", "a")).toBe(
      "C:\\Users\\me\\out\\a.pdf",
    );
    expect(previewOutputPath("C:\\", "a")).toBe("C:\\a.pdf");
  });
});

describe("findOutputConflicts", () => {
  const source = "/Users/me/in/Source.pdf";

  it("finds no conflicts for distinct names", () => {
    const c = findOutputConflicts(
      [
        { groupId: "a", dir: "/out", base: "one" },
        { groupId: "b", dir: "/out", base: "two" },
        { groupId: "c", dir: "/other", base: "one" },
      ],
      source,
    );
    expect(hasOutputConflicts(c)).toBe(false);
  });

  it("flags duplicates case-insensitively and across trailing separators", () => {
    const c = findOutputConflicts(
      [
        { groupId: "a", dir: "/out", base: "Report" },
        { groupId: "b", dir: "/out/", base: "report" },
        { groupId: "c", dir: "/out", base: "other" },
      ],
      source,
    );
    expect(c.duplicates.sort()).toEqual(["a", "b"]);
    expect(hasOutputConflicts(c)).toBe(true);
  });

  it("flags an output that would overwrite the source", () => {
    const c = findOutputConflicts(
      [{ groupId: "a", dir: "/Users/me/in", base: "source" }],
      source,
    );
    expect(c.matchesSource).toEqual(["a"]);
  });

  it("matches Windows-style source paths", () => {
    const c = findOutputConflicts(
      [{ groupId: "a", dir: "C:\\In", base: "doc" }],
      "c:\\in\\DOC.pdf",
    );
    expect(c.matchesSource).toEqual(["a"]);
  });

  it("flags empty names and skips folder checks for outputs without a folder", () => {
    const c = findOutputConflicts(
      [
        { groupId: "a", dir: "/out", base: "" },
        { groupId: "b", dir: "", base: "same" },
        { groupId: "c", dir: "", base: "same" },
      ],
      source,
    );
    expect(c).toEqual({ duplicates: [], matchesSource: [], empty: ["a"] });
  });
});

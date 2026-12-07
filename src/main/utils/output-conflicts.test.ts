import { describe, it, expect } from "vitest";
import * as path from "path";
import {
  findExistingOutputs,
  type OutputConflictDeps,
} from "./output-conflicts";

const dir = "/Users/me/out";

function makeDeps(existing: string[]) {
  const checked: string[] = [];
  const deps: OutputConflictDeps = {
    resolveOutputPath: (outputDir, baseName) =>
      path.join(outputDir, `${baseName}.pdf`),
    assertApprovedOutput: (outputDir, outputPath) => {
      checked.push(`${outputDir}|${outputPath}`);
    },
    fileExists: async (p) => existing.includes(p),
  };
  return { deps, checked };
}

describe("findExistingOutputs", () => {
  it("returns the outputs that already exist", async () => {
    const { deps, checked } = makeDeps([path.join(dir, "b.pdf")]);

    const result = await findExistingOutputs(
      [
        { outputDir: dir, baseName: "a" },
        { outputDir: dir, baseName: "b" },
      ],
      deps,
    );

    expect(result).toEqual([path.join(dir, "b.pdf")]);
    expect(checked).toEqual([
      `${dir}|${path.join(dir, "a.pdf")}`,
      `${dir}|${path.join(dir, "b.pdf")}`,
    ]);
  });

  it("checks the allowlist for every target before looking at the disk", async () => {
    const { deps } = makeDeps([]);
    const checked: string[] = [];
    deps.assertApprovedOutput = (_d, p) => {
      if (p.includes("denied"))
        throw new Error("Output location was not granted");
      checked.push(p);
    };

    await expect(
      findExistingOutputs(
        [
          { outputDir: dir, baseName: "ok" },
          { outputDir: dir, baseName: "denied" },
        ],
        deps,
      ),
    ).rejects.toThrow(/not granted/);
    expect(checked).toEqual([path.join(dir, "ok.pdf")]);
  });

  it("rejects a non-array or malformed target list", async () => {
    const { deps } = makeDeps([]);
    await expect(findExistingOutputs(null, deps)).rejects.toThrow(
      "Invalid outputs",
    );
    await expect(
      findExistingOutputs([{ outputDir: dir }], deps),
    ).rejects.toThrow("Invalid outputs");
  });
});

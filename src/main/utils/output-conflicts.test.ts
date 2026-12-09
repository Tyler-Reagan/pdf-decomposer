import { describe, it, expect } from "vitest";
import * as path from "path";
import { promises as fs } from "fs";
import * as os from "os";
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
    realpathOrResolve: async (p) => path.resolve(p),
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

  it("finds a file through a symlinked folder, like splitPdf does", async () => {
    const root = await fs.mkdtemp(
      path.join(os.tmpdir(), "pdf-decomposer-conflicts-"),
    );
    const realDir = path.join(root, "real");
    const linkDir = path.join(root, "link");
    await fs.mkdir(realDir);
    await fs.writeFile(path.join(realDir, "out.pdf"), "x");
    try {
      await fs.symlink(realDir, linkDir, "dir");
    } catch (error) {
      // Some platforms forbid symlinks; skip rather than fail the suite.
      console.warn("skipping symlink test:", error);
      await fs.rm(root, { recursive: true, force: true });
      return;
    }

    try {
      const resolvedRealDir = await fs.realpath(realDir);
      const deps: OutputConflictDeps = {
        resolveOutputPath: (outputDir, baseName) =>
          path.join(outputDir, `${baseName}.pdf`),
        realpathOrResolve: async (p) => {
          try {
            return await fs.realpath(p);
          } catch {
            return path.resolve(p);
          }
        },
        assertApprovedOutput: () => {},
        // Only the realpath-joined file counts, the same path splitPdf would
        // write to. A lexical join (`link/out.pdf`) would miss it here.
        fileExists: async (p) => p === path.join(resolvedRealDir, "out.pdf"),
      };

      const result = await findExistingOutputs(
        [{ outputDir: linkDir, baseName: "out" }],
        deps,
      );

      expect(result).toEqual([path.join(linkDir, "out.pdf")]);
    } finally {
      await fs.rm(root, { recursive: true, force: true });
    }
  });

  it("falls back to a lexical resolve when the folder does not exist yet", async () => {
    const missing = path.join(os.tmpdir(), "pdf-decomposer-not-there");
    let askedFor = "";
    const deps: OutputConflictDeps = {
      resolveOutputPath: (outputDir, baseName) =>
        path.join(outputDir, `${baseName}.pdf`),
      realpathOrResolve: async (p) => {
        askedFor = p;
        try {
          return await fs.realpath(p);
        } catch {
          return path.resolve(p);
        }
      },
      assertApprovedOutput: () => {},
      fileExists: async () => false,
    };

    const result = await findExistingOutputs(
      [{ outputDir: missing, baseName: "a" }],
      deps,
    );

    expect(result).toEqual([]);
    expect(askedFor).toBe(missing);
  });
});

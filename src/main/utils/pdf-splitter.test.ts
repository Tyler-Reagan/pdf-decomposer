import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { promises as fs } from "fs";
import * as os from "os";
import * as path from "path";
import { PDFDocument } from "pdf-lib";
import { splitPdf } from "./pdf-splitter";
import type { SplitProgressEvent } from "../../shared/types";

let dir: string;
let sourcePath: string;

async function makeSourcePdf(pageCount: number): Promise<void> {
  const pdf = await PDFDocument.create();
  for (let i = 0; i < pageCount; i++) pdf.addPage([100 + i, 100]);
  await fs.writeFile(sourcePath, await pdf.save());
}

async function pageCountOf(p: string): Promise<number> {
  return (await PDFDocument.load(await fs.readFile(p))).getPageCount();
}

beforeEach(async () => {
  dir = await fs.mkdtemp(path.join(os.tmpdir(), "pdf-splitter-test-"));
  sourcePath = path.join(dir, "source.pdf");
  await makeSourcePdf(5);
});

afterEach(async () => {
  await fs.rm(dir, { recursive: true, force: true });
});

describe("splitPdf", () => {
  it("writes one PDF per group with the right pages", async () => {
    const result = await splitPdf({
      sourcePath,
      overwrite: false,
      groups: [
        {
          groupId: "a",
          outputDir: dir,
          baseName: "first",
          pageIndices: [0, 1],
        },
        {
          groupId: "b",
          outputDir: dir,
          baseName: "second",
          pageIndices: [4, 2, 3],
        },
      ],
    });

    expect(result.success).toBe(true);
    expect(result.outputPaths).toEqual([
      path.join(dir, "first.pdf"),
      path.join(dir, "second.pdf"),
    ]);
    expect(await pageCountOf(path.join(dir, "first.pdf"))).toBe(2);
    const second = await PDFDocument.load(
      await fs.readFile(path.join(dir, "second.pdf")),
    );
    expect(second.getPages().map((p) => p.getWidth())).toEqual([104, 102, 103]);
  });

  it("sanitizes the base name in main", async () => {
    const result = await splitPdf({
      sourcePath,
      overwrite: false,
      groups: [
        { groupId: "a", outputDir: dir, baseName: "../x", pageIndices: [0] },
      ],
    });
    expect(result.success).toBe(true);
    expect(result.outputPaths).toEqual([path.join(dir, ".._x.pdf")]);
  });

  it("refuses to replace an existing file without overwrite", async () => {
    const existing = path.join(dir, "taken.pdf");
    await fs.writeFile(existing, "keep me");

    const result = await splitPdf({
      sourcePath,
      overwrite: false,
      groups: [
        { groupId: "a", outputDir: dir, baseName: "fresh", pageIndices: [0] },
        { groupId: "b", outputDir: dir, baseName: "taken", pageIndices: [1] },
      ],
    });

    expect(result.success).toBe(false);
    expect(result.error).toMatch(/already exists/);
    expect(await fs.readFile(existing, "utf8")).toBe("keep me");
    // checked up front: nothing was written
    expect(result.outputPaths).toEqual([]);
    await expect(fs.access(path.join(dir, "fresh.pdf"))).rejects.toThrow();
  });

  it("replaces an existing file when overwrite is set", async () => {
    const existing = path.join(dir, "taken.pdf");
    await fs.writeFile(existing, "old");

    const result = await splitPdf({
      sourcePath,
      overwrite: true,
      groups: [
        {
          groupId: "a",
          outputDir: dir,
          baseName: "taken",
          pageIndices: [0, 1, 2],
        },
      ],
    });

    expect(result.success).toBe(true);
    expect(await pageCountOf(existing)).toBe(3);
  });

  it("reports the files already written when a later write fails", async () => {
    const missingDir = path.join(dir, "does-not-exist");
    const events: SplitProgressEvent[] = [];

    const result = await splitPdf(
      {
        sourcePath,
        overwrite: false,
        groups: [
          { groupId: "a", outputDir: dir, baseName: "ok", pageIndices: [0] },
          {
            groupId: "b",
            outputDir: missingDir,
            baseName: "boom",
            pageIndices: [1],
          },
          { groupId: "c", outputDir: dir, baseName: "never", pageIndices: [2] },
        ],
      },
      { onProgress: (e) => events.push(e) },
    );

    expect(result.success).toBe(false);
    expect(result.outputPaths).toEqual([path.join(dir, "ok.pdf")]);
    expect(result.failedGroupId).toBe("b");
    expect(events.at(-1)).toEqual({ current: 1, total: 3, done: true });
    // no stray temp files left behind
    expect((await fs.readdir(dir)).sort()).toEqual(["ok.pdf", "source.pdf"]);
  });

  it("rejects out-of-range, non-integer, and empty page lists", async () => {
    for (const pageIndices of [[5], [-1], [1.5], []]) {
      const result = await splitPdf({
        sourcePath,
        overwrite: false,
        groups: [{ groupId: "a", outputDir: dir, baseName: "x", pageIndices }],
      });
      expect(result.success).toBe(false);
      expect(result.outputPaths).toEqual([]);
    }
    await expect(fs.access(path.join(dir, "x.pdf"))).rejects.toThrow();
  });

  it("rejects duplicate names (case-insensitive) and the source path", async () => {
    const dup = await splitPdf({
      sourcePath,
      overwrite: true,
      groups: [
        { groupId: "a", outputDir: dir, baseName: "Same", pageIndices: [0] },
        {
          groupId: "b",
          outputDir: dir,
          baseName: "same.pdf",
          pageIndices: [1],
        },
      ],
    });
    expect(dup.success).toBe(false);
    expect(dup.error).toMatch(/same name/);

    const src = await splitPdf({
      sourcePath,
      overwrite: true,
      groups: [
        { groupId: "a", outputDir: dir, baseName: "source", pageIndices: [0] },
      ],
    });
    expect(src.success).toBe(false);
    expect(src.error).toMatch(/overwrite the PDF being split/);
    expect(await pageCountOf(sourcePath)).toBe(5);
  });

  it("calls onProgress for each group and once when done", async () => {
    const events: SplitProgressEvent[] = [];
    await splitPdf(
      {
        sourcePath,
        overwrite: false,
        groups: [
          { groupId: "a", outputDir: dir, baseName: "one", pageIndices: [0] },
          { groupId: "b", outputDir: dir, baseName: "two", pageIndices: [1] },
        ],
      },
      { onProgress: (e) => events.push(e) },
    );

    expect(events).toEqual([
      {
        current: 0,
        total: 2,
        groupId: "a",
        outputPath: path.join(dir, "one.pdf"),
      },
      {
        current: 1,
        total: 2,
        groupId: "b",
        outputPath: path.join(dir, "two.pdf"),
      },
      { current: 2, total: 2, done: true },
    ]);
  });

  it("still returns the result when onProgress throws (sender destroyed)", async () => {
    const result = await splitPdf(
      {
        sourcePath,
        overwrite: false,
        groups: [
          { groupId: "a", outputDir: dir, baseName: "kept", pageIndices: [0] },
        ],
      },
      {
        onProgress: () => {
          throw new Error("renderer gone");
        },
      },
    );

    expect(result.success).toBe(true);
    expect(result.outputPaths).toEqual([path.join(dir, "kept.pdf")]);
    expect(await pageCountOf(path.join(dir, "kept.pdf"))).toBe(1);
  });

  it("rejects two folder spellings that resolve to the same output", async () => {
    await fs.mkdir(path.join(dir, "sub"));
    const result = await splitPdf({
      sourcePath,
      overwrite: true,
      groups: [
        { groupId: "a", outputDir: dir, baseName: "same", pageIndices: [0] },
        {
          groupId: "b",
          outputDir: path.join(dir, "sub", ".."),
          baseName: "same",
          pageIndices: [1],
        },
      ],
    });

    expect(result.success).toBe(false);
    expect(result.error).toMatch(/same name/);
    await expect(fs.access(path.join(dir, "same.pdf"))).rejects.toThrow();
  });

  it("finds an existing file through a '..' spelling without overwrite", async () => {
    await fs.mkdir(path.join(dir, "sub"));
    const existing = path.join(dir, "taken.pdf");
    await fs.writeFile(existing, "keep me");

    const result = await splitPdf({
      sourcePath,
      overwrite: false,
      groups: [
        {
          groupId: "a",
          outputDir: path.join(dir, "sub", ".."),
          baseName: "taken",
          pageIndices: [0],
        },
      ],
    });

    expect(result.success).toBe(false);
    expect(result.error).toMatch(/already exists/);
    expect(await fs.readFile(existing, "utf8")).toBe("keep me");
  });

  it("rejects a symlinked folder that resolves to another output's folder", async () => {
    const link = path.join(dir, "link");
    try {
      await fs.symlink(dir, link, "dir");
    } catch (err) {
      // Windows without Developer Mode/symlink privilege.
      console.warn("skipping symlink test: symlinks unavailable", err);
      return;
    }

    const result = await splitPdf({
      sourcePath,
      overwrite: true,
      groups: [
        { groupId: "a", outputDir: dir, baseName: "one", pageIndices: [0] },
        { groupId: "b", outputDir: link, baseName: "one", pageIndices: [1] },
      ],
    });

    expect(result.success).toBe(false);
    expect(result.error).toMatch(/same name/);
    await expect(fs.access(path.join(dir, "one.pdf"))).rejects.toThrow();
  });

  it("rejects a symlinked source folder + source name, leaving the source alone", async () => {
    const link = path.join(dir, "srclink");
    try {
      await fs.symlink(dir, link, "dir");
    } catch (err) {
      console.warn("skipping symlink test: symlinks unavailable", err);
      return;
    }
    const before = await fs.readFile(sourcePath);

    const result = await splitPdf({
      sourcePath,
      overwrite: true,
      groups: [
        {
          groupId: "a",
          outputDir: link,
          baseName: "source",
          pageIndices: [0],
        },
      ],
    });

    expect(result.success).toBe(false);
    expect(result.error).toMatch(/overwrite the PDF being split/);
    expect(await fs.readFile(sourcePath)).toEqual(before);
    expect(await pageCountOf(sourcePath)).toBe(5);
  });
});

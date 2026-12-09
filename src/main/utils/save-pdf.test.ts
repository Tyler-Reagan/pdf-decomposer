import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { promises as fs } from "fs";
import * as os from "os";
import * as path from "path";
import { PDFDocument } from "pdf-lib";
import { savePdf } from "./save-pdf";

let dir: string;
let sourcePath: string;

async function makeSourcePdf(pageCount: number): Promise<void> {
  const pdf = await PDFDocument.create();
  for (let i = 0; i < pageCount; i++) pdf.addPage([100, 100]);
  const bytes = await pdf.save();
  await fs.writeFile(sourcePath, bytes);
}

beforeEach(async () => {
  dir = await fs.mkdtemp(path.join(os.tmpdir(), "save-pdf-test-"));
  sourcePath = path.join(dir, "source.pdf");
});

afterEach(async () => {
  await fs.rm(dir, { recursive: true, force: true });
});

describe("savePdf", () => {
  it("writes only the specified pages, in order, back to sourcePath", async () => {
    await makeSourcePdf(3);

    const result = await savePdf({
      sourcePath,
      pages: [
        { originalIndex: 2, rotationDelta: 0 },
        { originalIndex: 0, rotationDelta: 0 },
      ],
    });

    expect(result).toEqual({
      success: true,
      savedPath: sourcePath,
      savedSizeBytes: expect.any(Number),
    });
    const saved = await PDFDocument.load(await fs.readFile(sourcePath));
    expect(saved.getPageCount()).toBe(2);
  });

  it("writes to destPath instead of the source when given (Save As)", async () => {
    await makeSourcePdf(2);
    const dest = path.join(dir, "copy.pdf");

    const result = await savePdf(
      { sourcePath, pages: [{ originalIndex: 1, rotationDelta: 0 }] },
      dest,
    );

    expect(result).toEqual({
      success: true,
      savedPath: dest,
      savedSizeBytes: expect.any(Number),
    });
    expect(
      (await PDFDocument.load(await fs.readFile(dest))).getPageCount(),
    ).toBe(1);
    expect(
      (await PDFDocument.load(await fs.readFile(sourcePath))).getPageCount(),
    ).toBe(2);
  });

  it("saves through a symlinked source to its target, keeping the link", async () => {
    await makeSourcePdf(2);
    const link = path.join(dir, "link.pdf");
    try {
      await fs.symlink(sourcePath, link);
    } catch (err) {
      console.warn("skipping symlink test: symlinks unavailable", err);
      return;
    }

    const result = await savePdf({
      sourcePath: link,
      pages: [{ originalIndex: 0, rotationDelta: 0 }],
    });

    expect(result.success).toBe(true);
    expect((await fs.lstat(link)).isSymbolicLink()).toBe(true);
    expect(
      (await PDFDocument.load(await fs.readFile(sourcePath))).getPageCount(),
    ).toBe(1);
  });

  it("rejects an empty page list without touching the file", async () => {
    await makeSourcePdf(2);
    const before = await fs.readFile(sourcePath);

    const result = await savePdf({ sourcePath, pages: [] });

    expect(result.success).toBe(false);
    expect(await fs.readFile(sourcePath)).toEqual(before);
  });

  it("rejects out-of-range or non-integer page indices", async () => {
    await makeSourcePdf(2);
    for (const originalIndex of [2, -1, 0.5]) {
      const result = await savePdf({
        sourcePath,
        pages: [{ originalIndex, rotationDelta: 0 }],
      });
      expect(result).toEqual({ success: false, error: "Invalid page index" });
    }
  });

  it("rejects a rotation that isn't a quarter turn", async () => {
    await makeSourcePdf(1);
    const result = await savePdf({
      sourcePath,
      pages: [{ originalIndex: 0, rotationDelta: 45 as 90 }],
    });
    expect(result).toEqual({ success: false, error: "Invalid page rotation" });
  });

  it("adds rotationDelta on top of the page's existing rotation", async () => {
    await makeSourcePdf(1);

    await savePdf({
      sourcePath,
      pages: [{ originalIndex: 0, rotationDelta: 90 }],
    });

    const saved = await PDFDocument.load(await fs.readFile(sourcePath));
    expect(saved.getPage(0).getRotation().angle).toBe(90);
  });

  it("leaves no temp file behind on success", async () => {
    await makeSourcePdf(1);
    await savePdf({
      sourcePath,
      pages: [{ originalIndex: 0, rotationDelta: 0 }],
    });

    const entries = await fs.readdir(dir);
    expect(entries).toEqual(["source.pdf"]);
  });

  it("returns a failure result and cleans up the temp file when the source can't be read", async () => {
    const result = await savePdf({
      sourcePath: path.join(dir, "does-not-exist.pdf"),
      pages: [],
    });

    expect(result.success).toBe(false);
    expect(result.error).toBeTruthy();
    const entries = await fs.readdir(dir);
    expect(entries).toEqual([]);
  });

  it("rejects a sourcePath that isn't a .pdf file", async () => {
    const result = await savePdf({
      sourcePath: path.join(dir, "source.txt"),
      pages: [],
    });

    expect(result).toEqual({
      success: false,
      error: "source path must be a .pdf file",
    });
  });
});

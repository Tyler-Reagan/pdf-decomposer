#!/usr/bin/env node
// Synthetic large-PDF benchmark for the main-process split/save paths.
// Run with `pnpm bench:pdf` (or `node scripts/bench-large-pdf.mjs`).
// Fixtures are generated in a temp dir and removed afterwards; no large PDF
// binaries are committed. Renderer behaviour (time-to-first-thumbnail, scroll
// smoothness, heap) is not measured here; see PR 2 notes for the limits.

import { promises as fs } from "node:fs";
import os from "node:os";
import path from "node:path";
import zlib from "node:zlib";
import { performance } from "node:perf_hooks";
import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import { createServer } from "vite";

async function makeTextPdf(filePath, pageCount) {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  for (let i = 0; i < pageCount; i++) {
    const page = doc.addPage([612, 792]);
    page.drawText(`Large PDF benchmark — page ${i + 1} of ${pageCount}`, {
      x: 40,
      y: 720,
      size: 14,
      font,
      color: rgb(0.1, 0.1, 0.12),
    });
    page.drawText("Synthetic text content for timing splitPdf and savePdf.", {
      x: 40,
      y: 690,
      size: 10,
      font,
      color: rgb(0.25, 0.25, 0.3),
    });
  }
  await fs.writeFile(filePath, await doc.save());
}

function makePng(width, height, seed = 0) {
  const table = Array.from({ length: 256 }, (_, n) => {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    return c >>> 0;
  });
  const crc32 = (buf) => {
    let c = 0xffffffff;
    for (const b of buf) c = table[(c ^ b) & 0xff] ^ (c >>> 8);
    return (c ^ 0xffffffff) >>> 0;
  };
  const chunk = (type, data) => {
    const td = Buffer.concat([Buffer.from(type), data]);
    const out = Buffer.alloc(8 + data.length + 4);
    out.writeUInt32BE(data.length, 0);
    td.copy(out, 4);
    out.writeUInt32BE(crc32(td), 8 + data.length);
    return out;
  };
  const raw = Buffer.alloc((width * 3 + 1) * height);
  let off = 0;
  for (let y = 0; y < height; y++) {
    raw[off++] = 0;
    for (let x = 0; x < width; x++) {
      raw[off++] = (x * 2 + seed * 17) & 255;
      raw[off++] = (y * 2 + seed * 29) & 255;
      raw[off++] = ((x + y) * 3 + seed * 43) & 255;
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // truecolor RGB
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", ihdr),
    chunk("IDAT", zlib.deflateSync(raw, { level: 9 })),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

async function makeImagePdf(filePath, pageCount) {
  const doc = await PDFDocument.create();
  for (let i = 0; i < pageCount; i++) {
    const image = await doc.embedPng(makePng(128, 128, i));
    const page = doc.addPage([612, 792]);
    page.drawImage(image, { x: 0, y: 0, width: 612, height: 792 });
  }
  await fs.writeFile(filePath, await doc.save());
}

async function timed(fn) {
  const start = performance.now();
  const value = await fn();
  return { value, ms: performance.now() - start };
}

async function runBenchmark({
  name,
  pages,
  filePath,
  splitPdf,
  savePdf,
  workDir,
}) {
  const size = (await fs.stat(filePath)).size;
  const half = Math.ceil(pages / 2);
  const outDir = path.join(workDir, `${name}-split`);
  await fs.mkdir(outDir, { recursive: true });

  // Same work as the `get-pdf-info` IPC handler: read the file, parse it.
  const info = await timed(() =>
    fs.readFile(filePath).then((bytes) => PDFDocument.load(bytes)),
  );

  const split = await timed(() =>
    splitPdf({
      sourcePath: filePath,
      groups: [
        {
          groupId: "part-a",
          outputDir: outDir,
          baseName: "part-a",
          pageIndices: Array.from({ length: half }, (_, i) => i),
        },
        {
          groupId: "part-b",
          outputDir: outDir,
          baseName: "part-b",
          pageIndices: Array.from({ length: pages - half }, (_, i) => i + half),
        },
      ],
      overwrite: true,
    }),
  );
  if (!split.value.success) {
    throw new Error(`splitPdf failed for ${name}: ${split.value.error}`);
  }

  const savedPath = path.join(workDir, `${name}-saved.pdf`);
  const save = await timed(() =>
    savePdf(
      {
        sourcePath: filePath,
        pages: Array.from({ length: pages }, (_, i) => ({
          originalIndex: i,
          rotationDelta: i === 0 ? 90 : 0,
        })),
      },
      savedPath,
    ),
  );
  if (!save.value.success) {
    throw new Error(`savePdf failed for ${name}: ${save.value.error}`);
  }

  console.log(
    `${name}: ${pages} pages, source ${(size / 1048576).toFixed(1)} MB`,
  );
  console.log(
    `  get-pdf-info load: ${info.ms.toFixed(0)} ms (${info.value.getPageCount()} pages)`,
  );
  console.log(
    `  splitPdf: ${split.ms.toFixed(0)} ms -> ${split.value.outputPaths.length} files`,
  );
  console.log(
    `  savePdf:  ${save.ms.toFixed(0)} ms -> ${(save.value.savedSizeBytes / 1048576).toFixed(1)} MB`,
  );
}

async function main() {
  const workDir = await fs.mkdtemp(
    path.join(os.tmpdir(), "pdf-decomposer-bench-"),
  );
  let server;
  try {
    server = await createServer({
      configFile: false,
      root: process.cwd(),
      appType: "custom",
      logLevel: "error",
      server: { middlewareMode: true },
    });
    const { splitPdf } = await server.ssrLoadModule(
      "/src/main/utils/pdf-splitter.ts",
    );
    const { savePdf } = await server.ssrLoadModule(
      "/src/main/utils/save-pdf.ts",
    );

    const fixtures = [
      { name: "text-500", pages: 500, kind: "text" },
      { name: "text-2000", pages: 2000, kind: "text" },
      { name: "images-200", pages: 200, kind: "images" },
    ];
    for (const fixture of fixtures) {
      const filePath = path.join(workDir, `${fixture.name}.pdf`);
      if (fixture.kind === "text") {
        await makeTextPdf(filePath, fixture.pages);
      } else {
        await makeImagePdf(filePath, fixture.pages);
      }
      await runBenchmark({
        ...fixture,
        filePath,
        splitPdf,
        savePdf,
        workDir,
      });
    }
  } finally {
    await server?.close();
    await fs.rm(workDir, { recursive: true, force: true });
  }
}

main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});

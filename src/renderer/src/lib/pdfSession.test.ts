import { describe, it, expect } from "vitest";
import { fileNameFromPath, toLoadedPdf } from "./pdfSession";

describe("fileNameFromPath", () => {
  it("takes the last segment of a POSIX path", () => {
    expect(fileNameFromPath("/Users/me/Documents/report.pdf")).toBe(
      "report.pdf",
    );
  });

  it("takes the last segment of a Windows path", () => {
    expect(fileNameFromPath("C:\\Users\\me\\Report.PDF")).toBe("Report.PDF");
  });

  it("keeps a bare file name", () => {
    expect(fileNameFromPath("report.pdf")).toBe("report.pdf");
  });
});

describe("toLoadedPdf", () => {
  const info = { pageCount: 12, fileSizeBytes: 4096 };

  it("builds a LoadedPdf from file info and derives the name", () => {
    expect(
      toLoadedPdf({
        filePath: "/tmp/a/doc.pdf",
        info,
        temporary: true,
      }),
    ).toEqual({
      filePath: "/tmp/a/doc.pdf",
      fileName: "doc.pdf",
      totalPages: 12,
      fileSizeBytes: 4096,
      isTemporaryCopy: true,
    });
  });

  it("prefers an explicit file name (the tour's demo.pdf)", () => {
    expect(
      toLoadedPdf({
        filePath: "/app/resources/demo.pdf",
        fileName: "demo.pdf",
        info,
        temporary: false,
      }),
    ).toEqual({
      filePath: "/app/resources/demo.pdf",
      fileName: "demo.pdf",
      totalPages: 12,
      fileSizeBytes: 4096,
      isTemporaryCopy: false,
    });
  });
});

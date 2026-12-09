import { describe, it, expect } from "vitest";
import { shouldOpenDroppedFileInPlace } from "./dropped-file";

const deps = (realPdf: boolean, underTemp: boolean) => ({
  isRealPdfFile: async () => realPdf,
  isUnderTempRoot: () => underTemp,
});

describe("shouldOpenDroppedFileInPlace", () => {
  it("opens a real file outside the temp roots in place", async () => {
    expect(
      await shouldOpenDroppedFileInPlace(
        "/Users/me/Report.pdf",
        deps(true, false),
      ),
    ).toBe(true);
  });

  it("copies a real file found under a temp root", async () => {
    expect(
      await shouldOpenDroppedFileInPlace(
        "/tmp/download/Report.pdf",
        deps(true, true),
      ),
    ).toBe(false);
  });

  it("copies a path that is not a real PDF file", async () => {
    expect(
      await shouldOpenDroppedFileInPlace(
        "/Users/me/file.txt",
        deps(false, false),
      ),
    ).toBe(false);
    expect(await shouldOpenDroppedFileInPlace("", deps(true, false))).toBe(
      false,
    );
    expect(
      await shouldOpenDroppedFileInPlace(undefined, deps(true, false)),
    ).toBe(false);
  });
});

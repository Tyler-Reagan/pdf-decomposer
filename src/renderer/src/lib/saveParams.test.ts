import { describe, it, expect } from "vitest";
import { toSavePdfParams } from "./saveParams";
import type { PageState } from "../types/pdf";

describe("toSavePdfParams", () => {
  it("maps page order and rotation deltas and carries the source path", () => {
    const pages: PageState[] = [
      { pageId: "page-2", originalIndex: 2, rotation: 90 },
      { pageId: "page-0", originalIndex: 0, rotation: 0 },
      { pageId: "page-1", originalIndex: 1, rotation: 270 },
    ];

    expect(toSavePdfParams("/tmp/a.pdf", pages)).toEqual({
      sourcePath: "/tmp/a.pdf",
      pages: [
        { originalIndex: 2, rotationDelta: 90 },
        { originalIndex: 0, rotationDelta: 0 },
        { originalIndex: 1, rotationDelta: 270 },
      ],
    });
  });

  it("handles an empty page list", () => {
    expect(toSavePdfParams("/tmp/a.pdf", [])).toEqual({
      sourcePath: "/tmp/a.pdf",
      pages: [],
    });
  });
});

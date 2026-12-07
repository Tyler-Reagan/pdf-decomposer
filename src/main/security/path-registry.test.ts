import { describe, it, expect, beforeEach } from "vitest";
import * as path from "path";
import { createPathRegistry, type PathRegistry } from "./path-registry";

let reg: PathRegistry;
const root = path.resolve("/work");

beforeEach(() => {
  reg = createPathRegistry();
});

describe("path registry — files", () => {
  it("denies a file until it is approved", () => {
    const f = path.join(root, "a.pdf");
    expect(reg.isApprovedFile(f)).toBe(false);
    expect(() => reg.assertApprovedFile(f)).toThrow();
    reg.approveFile(f);
    expect(reg.isApprovedFile(f)).toBe(true);
    expect(() => reg.assertApprovedFile(f)).not.toThrow();
  });

  it("normalizes paths so '..' segments can't dodge or fake approval", () => {
    reg.approveFile(path.join(root, "docs", "a.pdf"));
    expect(
      reg.isApprovedFile(path.join(root, "x", "..", "docs", "a.pdf")),
    ).toBe(true);
    expect(reg.isApprovedFile(path.join(root, "docs", "..", "a.pdf"))).toBe(
      false,
    );
  });

  it("does not treat an approved file's directory or siblings as approved", () => {
    reg.approveFile(path.join(root, "a.pdf"));
    expect(reg.isApprovedFile(path.join(root, "b.pdf"))).toBe(false);
    expect(reg.isApprovedDir(root)).toBe(false);
  });

  it("rejects empty and null-byte paths", () => {
    expect(reg.isApprovedFile("")).toBe(false);
    expect(() => reg.approveFile("")).toThrow();
    expect(() => reg.approveFile(`${root}/a\0.pdf`)).toThrow();
    expect(reg.isApprovedFile(`${root}/a\0.pdf`)).toBe(false);
  });

  it("keeps fresh registries independent", () => {
    reg.approveFile(path.join(root, "a.pdf"));
    expect(createPathRegistry().isApprovedFile(path.join(root, "a.pdf"))).toBe(
      false,
    );
  });
});

describe("path registry — temporary marking", () => {
  it("tracks temporary copies separately from approval", () => {
    const f = path.join(root, "tmp", "copy.pdf");
    reg.approveFile(f);
    expect(reg.isTemporary(f)).toBe(false);
    reg.markTemporary(f);
    expect(reg.isTemporary(f)).toBe(true);
    expect(reg.isTemporary(path.join(root, "other.pdf"))).toBe(false);
  });
});

describe("path registry — output directories", () => {
  it("allows a file directly inside an approved dir", () => {
    const dir = path.join(root, "out");
    reg.approveDir(dir);
    expect(() =>
      reg.assertApprovedOutput(dir, path.join(dir, "a.pdf")),
    ).not.toThrow();
    // trailing separator on the dir is normalized away
    expect(() =>
      reg.assertApprovedOutput(dir + path.sep, path.join(dir, "a.pdf")),
    ).not.toThrow();
  });

  it("rejects outputs in an unapproved dir", () => {
    const dir = path.join(root, "out");
    expect(() =>
      reg.assertApprovedOutput(dir, path.join(dir, "a.pdf")),
    ).toThrow();
  });

  it("rejects outputs that escape the approved dir or sit in a subfolder", () => {
    const dir = path.join(root, "out");
    reg.approveDir(dir);
    expect(() =>
      reg.assertApprovedOutput(dir, path.join(dir, "..", "a.pdf")),
    ).toThrow();
    expect(() =>
      reg.assertApprovedOutput(dir, path.join(dir, "sub", "a.pdf")),
    ).toThrow();
    expect(() =>
      reg.assertApprovedOutput(dir, path.join(root, "elsewhere", "a.pdf")),
    ).toThrow();
  });

  it("rejects a file whose dir matches but where the stated dir is unapproved", () => {
    const approved = path.join(root, "out");
    reg.approveDir(approved);
    const other = path.join(root, "other");
    expect(() =>
      reg.assertApprovedOutput(other, path.join(other, "a.pdf")),
    ).toThrow();
  });
});

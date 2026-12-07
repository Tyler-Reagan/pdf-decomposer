import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { promises as fs, realpathSync } from "fs";
import { spawnSync } from "child_process";
import * as os from "os";
import * as path from "path";
import {
  expandTempRoots,
  isPdfBytes,
  isUnderAnyRoot,
  originalTempCopyName,
  removeStaleTempDirs,
  writeTempCopy,
} from "./temp-files";

let base: string;

beforeEach(async () => {
  base = await fs.mkdtemp(path.join(os.tmpdir(), "temp-files-test-"));
});

afterEach(async () => {
  await fs.rm(base, { recursive: true, force: true });
});

describe("isUnderAnyRoot", () => {
  it("matches files under a temp root, by raw path or realpath", async () => {
    const roots = expandTempRoots([os.tmpdir()]);
    const file = path.join(base, "x.pdf");
    await fs.writeFile(file, "");
    expect(isUnderAnyRoot(file, roots)).toBe(true);
    // e.g. macOS: /var/folders/… vs /private/var/folders/…
    expect(isUnderAnyRoot(realpathSync(file), roots)).toBe(true);
  });

  it("does not match siblings that merely share a prefix", () => {
    const root = path.resolve("/data/tmp");
    expect(isUnderAnyRoot(path.resolve("/data/tmp2/a.pdf"), [root])).toBe(
      false,
    );
    expect(isUnderAnyRoot(path.resolve("/data/tmp/a.pdf"), [root])).toBe(true);
    expect(isUnderAnyRoot(path.resolve("/home/me/a.pdf"), [root])).toBe(false);
  });

  it("treats a child literally named '..foo.pdf' as inside", () => {
    const root = path.resolve("/data/tmp");
    expect(isUnderAnyRoot(path.resolve("/data/tmp/..foo.pdf"), [root])).toBe(
      true,
    );
    // An actual parent reference is still outside.
    expect(isUnderAnyRoot(path.resolve("/data/foo.pdf"), [root])).toBe(false);
  });

  it("compares case-insensitively", () => {
    const root = path.resolve("/Data/Temp");
    expect(isUnderAnyRoot(path.resolve("/data/temp/a.pdf"), [root])).toBe(true);
  });
});

describe("isPdfBytes", () => {
  it("requires the %PDF- header", () => {
    expect(isPdfBytes(new TextEncoder().encode("%PDF-1.7\n"))).toBe(true);
    expect(isPdfBytes(new TextEncoder().encode("<html>"))).toBe(false);
    expect(isPdfBytes(new Uint8Array())).toBe(false);
  });
});

describe("writeTempCopy / removeStaleTempDirs", () => {
  it("writes a sanitized copy into its own private dir", async () => {
    const bytes = new TextEncoder().encode("%PDF-1.7");
    const copy = await writeTempCopy(base, "../evil name.PDF", bytes);
    expect(path.dirname(copy.filePath)).toBe(copy.dir);
    expect(path.dirname(copy.dir)).toBe(base);
    expect(path.basename(copy.filePath)).toBe(".._evil name.pdf");
    expect(await fs.readFile(copy.filePath)).toEqual(Buffer.from(bytes));
    expect(originalTempCopyName(copy.filePath)).toBe("../evil name.PDF");
  });

  it("removes only old pdf-decomposer-* dirs", async () => {
    const old = await writeTempCopy(base, "a.pdf", new Uint8Array([1]));
    const fresh = await writeTempCopy(base, "b.pdf", new Uint8Array([1]));
    const unrelated = path.join(base, "something-else");
    await fs.mkdir(unrelated);
    const dayAgo = new Date(Date.now() - 2 * 24 * 60 * 60 * 1000);
    // Simulate a leftover from a build that predates the owner file.
    await fs.rm(path.join(old.dir, ".owner.json"));
    await fs.utimes(old.dir, dayAgo, dayAgo);

    await removeStaleTempDirs(base, 24 * 60 * 60 * 1000);

    await expect(fs.access(old.dir)).rejects.toThrow();
    await expect(fs.access(fresh.dir)).resolves.toBeUndefined();
    await expect(fs.access(unrelated)).resolves.toBeUndefined();
  });

  it("removes an old dir whose owner pid is dead", async () => {
    const dead = await writeTempCopy(base, "dead.pdf", new Uint8Array([1]));
    // A child that has already exited: its pid is definitely not alive.
    const child = spawnSync(process.execPath, ["-e", ""]);
    await fs.writeFile(
      path.join(dead.dir, ".owner.json"),
      JSON.stringify({ pid: child.pid, startedAt: Date.now() }),
    );
    const dayAgo = new Date(Date.now() - 2 * 24 * 60 * 60 * 1000);
    await fs.utimes(dead.dir, dayAgo, dayAgo);

    await removeStaleTempDirs(base, 24 * 60 * 60 * 1000);

    await expect(fs.access(dead.dir)).rejects.toThrow();
  });

  it("keeps a dir owned by a live pid even when it is old", async () => {
    const live = await writeTempCopy(base, "live.pdf", new Uint8Array([1]));
    await fs.writeFile(
      path.join(live.dir, ".owner.json"),
      JSON.stringify({ pid: process.pid, startedAt: 0 }),
    );
    const dayAgo = new Date(Date.now() - 2 * 24 * 60 * 60 * 1000);
    await fs.utimes(live.dir, dayAgo, dayAgo);

    await removeStaleTempDirs(base, 24 * 60 * 60 * 1000);

    await expect(fs.access(live.dir)).resolves.toBeUndefined();
    await expect(fs.access(live.filePath)).resolves.toBeUndefined();
  });
});

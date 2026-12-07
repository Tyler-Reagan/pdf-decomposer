import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { promises as fs } from "fs";
import * as os from "os";
import * as path from "path";
import { writeFileAtomic } from "./fs-atomic";

let dir: string;

beforeEach(async () => {
  dir = await fs.mkdtemp(path.join(os.tmpdir(), "fs-atomic-test-"));
});

afterEach(async () => {
  await fs.rm(dir, { recursive: true, force: true });
});

describe("writeFileAtomic", () => {
  it("keeps a 0600 target's mode when replacing it", async () => {
    const target = path.join(dir, "secret.pdf");
    await fs.writeFile(target, "old");
    await fs.chmod(target, 0o600);

    await writeFileAtomic(target, new TextEncoder().encode("new"));

    expect(await fs.readFile(target, "utf8")).toBe("new");
    expect((await fs.stat(target)).mode & 0o777).toBe(0o600);
    expect((await fs.readdir(dir)).sort()).toEqual(["secret.pdf"]);
  });

  it("creates a new file when the target does not exist", async () => {
    const target = path.join(dir, "new.pdf");
    await writeFileAtomic(target, new TextEncoder().encode("bytes"));
    expect(await fs.readFile(target, "utf8")).toBe("bytes");
  });
});

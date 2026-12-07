import { promises as fs } from "fs";
import * as path from "path";

// Reject null bytes (path truncation on some systems) and non-.pdf targets.
export function assertSafePdfPath(filePath: string, label: string): void {
  if (typeof filePath !== "string" || filePath.includes("\0")) {
    throw new Error(`Invalid ${label}`);
  }
  if (path.extname(filePath).toLowerCase() !== ".pdf") {
    throw new Error(`${label} must be a .pdf file`);
  }
}

// Write to a sibling temp file, then rename over the target, so a crash or
// full disk mid-write never leaves a truncated file where the real one was.
// The replace keeps the target's permission bits; the temp file is removed if
// anything fails.
export async function writeFileAtomic(
  filePath: string,
  bytes: Uint8Array,
): Promise<void> {
  const random = Math.random().toString(36).slice(2);
  const tempPath = path.join(
    path.dirname(filePath),
    `${path.basename(filePath)}.tmp-${random}`,
  );
  try {
    // Replacing an existing file would otherwise give it the temp file's
    // default mode (e.g. a user's 0600 PDF becoming 0644).
    let existingMode: number | undefined;
    try {
      existingMode = (await fs.stat(filePath)).mode & 0o7777;
    } catch {
      existingMode = undefined;
    }

    await fs.writeFile(tempPath, bytes);
    if (existingMode !== undefined) {
      await fs.chmod(tempPath, existingMode).catch(() => {
        // Filesystems/platforms without chmod support: keep going.
      });
    }
    await fs.rename(tempPath, filePath);
  } catch (err) {
    await fs.unlink(tempPath).catch(() => {});
    throw err;
  }
}

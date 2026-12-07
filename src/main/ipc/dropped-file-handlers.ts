import { app } from "electron";
import { promises as fs, rmSync } from "fs";
import * as os from "os";
import * as path from "path";
import { handleTrusted } from "../security/ipc-guard";
import { pathRegistry } from "../security/path-registry";
import {
  expandTempRoots,
  isPdfBytes,
  isUnderAnyRoot,
  removeStaleTempDirs,
  writeTempCopy,
} from "../utils/temp-files";
import { shouldOpenDroppedFileInPlace } from "../utils/dropped-file";
import type { OpenedFile, RegisterDroppedFileParams } from "../../shared/types";

const STALE_TEMP_DIR_AGE_MS = 24 * 60 * 60 * 1000;

// Private temp dirs created this session, removed on quit.
const sessionTempDirs = new Set<string>();

async function isRealPdfFile(p: string): Promise<boolean> {
  if (!p || p.includes("\0") || path.extname(p).toLowerCase() !== ".pdf") {
    return false;
  }
  try {
    return (await fs.stat(p)).isFile();
  } catch {
    return false;
  }
}

export function registerDroppedFileHandlers(): void {
  const tempBase = app.getPath("temp");
  const tempRoots = expandTempRoots([os.tmpdir(), tempBase]);

  void removeStaleTempDirs(tempBase, STALE_TEMP_DIR_AGE_MS);
  app.on("will-quit", () => {
    for (const dir of sessionTempDirs) {
      try {
        rmSync(dir, { recursive: true, force: true });
      } catch {
        // best effort
      }
    }
  });

  // A drop is the user's own file when it has a real path outside the OS
  // temp dirs: load it and save edits in place. Anything else (dragged from
  // a browser download bar, an email, …) lives somewhere that may vanish, so
  // keep a private copy and make Save a Save As.
  handleTrusted(
    "register-dropped-file",
    async (
      _event,
      { path: droppedPath, bytes, name }: RegisterDroppedFileParams,
    ): Promise<OpenedFile> => {
      if (
        await shouldOpenDroppedFileInPlace(droppedPath, {
          isRealPdfFile,
          isUnderTempRoot: (p) => isUnderAnyRoot(p, tempRoots),
        })
      ) {
        pathRegistry.approveFile(droppedPath);
        return {
          filePath: droppedPath,
          fileName: path.basename(droppedPath),
          temporary: false,
        };
      }

      if (!(bytes instanceof Uint8Array) || !isPdfBytes(bytes)) {
        throw new Error("That file isn't a PDF.");
      }
      const copy = await writeTempCopy(tempBase, String(name ?? ""), bytes);
      sessionTempDirs.add(copy.dir);
      pathRegistry.approveFile(copy.filePath);
      pathRegistry.markTemporary(copy.filePath);
      return {
        filePath: copy.filePath,
        fileName: String(name ?? path.basename(copy.filePath)),
        temporary: true,
      };
    },
  );
}

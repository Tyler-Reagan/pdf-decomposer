import { app } from "electron";
import { join } from "path";
import { handleTrusted } from "../security/ipc-guard";
import { pathRegistry } from "../security/path-registry";
import { showOpenDialogFor } from "./dialogs";

export function registerFsHandlers(): void {
  handleTrusted("get-app-version", () => app.getVersion());

  handleTrusted("get-demo-pdf-path", () => {
    const base = app.isPackaged
      ? process.resourcesPath
      : join(app.getAppPath(), "resources");
    const demoPath = join(base, "demo.pdf");
    pathRegistry.approveFile(demoPath);
    return demoPath;
  });

  handleTrusted(
    "choose-save-directory",
    async (event, defaultPath?: string) => {
      // Only hint at a folder the user already picked; anything else could
      // be used to probe the filesystem layout through the dialog.
      const hint =
        typeof defaultPath === "string" &&
        pathRegistry.isApprovedDir(defaultPath)
          ? defaultPath
          : app.getPath("documents");
      const result = await showOpenDialogFor(event, {
        title: "Choose Output Folder",
        defaultPath: hint,
        properties: ["openDirectory", "createDirectory"],
      });

      if (result.canceled || result.filePaths.length === 0) {
        return null;
      }
      const dir = result.filePaths[0];
      pathRegistry.approveDir(dir);
      return dir;
    },
  );
}

import { ipcMain, type IpcMainInvokeEvent } from "electron";
import { join } from "path";
import { pathToFileURL } from "url";
import { is } from "@electron-toolkit/utils";
import { isTrustedSenderUrl, type AppOrigin } from "./app-url";

// Resolved once: where this build's renderer lives. All main-process modules
// are bundled into out/main/index.js, so __dirname is out/main here too.
export const appOrigin: AppOrigin = {
  devServerUrl:
    is.dev && process.env["ELECTRON_RENDERER_URL"]
      ? process.env["ELECTRON_RENDERER_URL"]
      : undefined,
  rendererIndexUrl: pathToFileURL(join(__dirname, "../renderer/index.html"))
    .href,
};

function assertTrustedSender(event: IpcMainInvokeEvent): void {
  const frame = event.senderFrame;
  // Identity first: the call must come from this window's own top-level frame.
  // Comparing the frame object avoids depending on URL string equality, which
  // can diverge when packaged (symlinked/percent-encoded app paths) and was the
  // only check when a packaged build rejected every IPC call once.
  if (!frame || frame !== event.sender.mainFrame) {
    console.warn("[ipc] rejected a non-main-frame sender", {
      frameUrl: frame?.url,
      mainFrameUrl: event.sender.mainFrame?.url,
      rendererIndexUrl: appOrigin.rendererIndexUrl,
    });
    throw new Error("IPC call from an untrusted frame was rejected");
  }
  if (!isTrustedSenderUrl(frame.url, appOrigin)) {
    // Log both URLs so a packaged-app rejection is diagnosable from the
    // terminal instead of being an opaque "untrusted frame" error.
    console.warn("[ipc] rejected a sender outside the app URL", {
      frameUrl: frame.url,
      rendererIndexUrl: appOrigin.rendererIndexUrl,
      devServerUrl: appOrigin.devServerUrl,
    });
    throw new Error("IPC call from an untrusted frame was rejected");
  }
}

// ipcMain.handle, but every call is first checked to come from the app's own
// renderer page.
export function handleTrusted<Args extends unknown[], R>(
  channel: string,
  listener: (event: IpcMainInvokeEvent, ...args: Args) => R | Promise<R>,
): void {
  ipcMain.handle(channel, (event, ...args) => {
    assertTrustedSender(event);
    return listener(event, ...(args as Args));
  });
}

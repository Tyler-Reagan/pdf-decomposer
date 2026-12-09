import { ipcMain, type IpcMainInvokeEvent } from "electron";
import { join } from "path";
import { pathToFileURL } from "url";
import { is } from "@electron-toolkit/utils";
import { isTrustedSenderUrl, type AppOrigin } from "./app-url";

// All main-process modules are bundled into out/main/index.js, so __dirname
// is out/main here too.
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
  // Compare frame ids, not URL strings (which can diverge when packaged) or
  // WebFrameMain wrapper objects (which aren't guaranteed to be identical).
  const main = event.sender.mainFrame;
  if (
    !frame ||
    frame.parent !== null ||
    frame.processId !== main.processId ||
    frame.routingId !== main.routingId
  ) {
    console.warn("[ipc] rejected a non-main-frame sender", {
      frameUrl: frame?.url,
      mainFrameUrl: event.sender.mainFrame?.url,
      rendererIndexUrl: appOrigin.rendererIndexUrl,
    });
    throw new Error("IPC call from an untrusted frame was rejected");
  }
  if (!isTrustedSenderUrl(frame.url, appOrigin)) {
    console.warn("[ipc] rejected a sender outside the app URL", {
      frameUrl: frame.url,
      rendererIndexUrl: appOrigin.rendererIndexUrl,
      devServerUrl: appOrigin.devServerUrl,
    });
    throw new Error("IPC call from an untrusted frame was rejected");
  }
}

// ipcMain.handle, but only for calls from the app's own renderer page.
export function handleTrusted<Args extends unknown[], R>(
  channel: string,
  listener: (event: IpcMainInvokeEvent, ...args: Args) => R | Promise<R>,
): void {
  ipcMain.handle(channel, (event, ...args) => {
    assertTrustedSender(event);
    return listener(event, ...(args as Args));
  });
}

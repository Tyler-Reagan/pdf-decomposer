import {
  BrowserWindow,
  dialog,
  type IpcMainInvokeEvent,
  type OpenDialogOptions,
  type OpenDialogReturnValue,
  type SaveDialogOptions,
  type SaveDialogReturnValue,
} from "electron";

// Native dialogs parented to the window that asked for them, so they're
// modal to it (sheet on macOS) instead of floating free.

export function showOpenDialogFor(
  event: IpcMainInvokeEvent,
  options: OpenDialogOptions,
): Promise<OpenDialogReturnValue> {
  const parent = BrowserWindow.fromWebContents(event.sender);
  return parent
    ? dialog.showOpenDialog(parent, options)
    : dialog.showOpenDialog(options);
}

export function showSaveDialogFor(
  event: IpcMainInvokeEvent,
  options: SaveDialogOptions,
): Promise<SaveDialogReturnValue> {
  const parent = BrowserWindow.fromWebContents(event.sender);
  return parent
    ? dialog.showSaveDialog(parent, options)
    : dialog.showSaveDialog(options);
}

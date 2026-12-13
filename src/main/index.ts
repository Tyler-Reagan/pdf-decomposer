import { app, shell, BrowserWindow, nativeTheme } from "electron";
import { join } from "path";
import { electronApp, optimizer } from "@electron-toolkit/utils";
import windowStateKeeper from "electron-window-state";
import { registerIpcHandlers } from "./ipc";
import { TITLE_BAR_HEIGHT } from "../shared/window-chrome";
import { appOrigin } from "./security/ipc-guard";
import { isAllowedExternalUrl, isAppPageUrl } from "./security/app-url";

const INITIAL_WINDOW_WIDTH = 1440;
const INITIAL_WINDOW_HEIGHT = 960;
const MIN_WINDOW_WIDTH = 960;
const MIN_WINDOW_HEIGHT = 640;

// resources/ is not inside app.asar: packaged builds ship icon.png through
// extraResources (like demo.pdf). PNG works on every platform's window icon.
function windowIconPath(): string {
  const base = app.isPackaged
    ? process.resourcesPath
    : join(app.getAppPath(), "resources");
  return join(base, "icon.png");
}

function createWindow(): void {
  // Persists size/position to userData/window-state.json and restores it on
  // the next launch; falls back to the defaults below on first run.
  const windowState = windowStateKeeper({
    defaultWidth: INITIAL_WINDOW_WIDTH,
    defaultHeight: INITIAL_WINDOW_HEIGHT,
  });

  const mainWindow = new BrowserWindow({
    x: windowState.x,
    y: windowState.y,
    width: windowState.width,
    height: windowState.height,
    minWidth: MIN_WINDOW_WIDTH,
    minHeight: MIN_WINDOW_HEIGHT,
    show: false,
    autoHideMenuBar: true,
    icon: windowIconPath(),
    backgroundColor: "#0f172a",
    titleBarStyle: "hidden",
    titleBarOverlay: {
      color: "#0f172a",
      symbolColor: "#94a3b8",
      height: TITLE_BAR_HEIGHT,
    },
    webPreferences: {
      preload: join(__dirname, "../preload/index.js"),
      // The preload only needs `electron`; file access goes through IPC
      // handlers in main, which check the path allowlist.
      sandbox: true,
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  windowState.manage(mainWindow);

  mainWindow.on("ready-to-show", () => {
    mainWindow.show();
  });

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (isAllowedExternalUrl(url)) void shell.openExternal(url);
    return { action: "deny" };
  });

  // e.g. a file dropped outside the drop zone must not navigate to file://.
  mainWindow.webContents.on("will-navigate", (event, url) => {
    if (!isAppPageUrl(url, appOrigin)) event.preventDefault();
  });

  if (appOrigin.devServerUrl) {
    mainWindow.loadURL(appOrigin.devServerUrl);
  } else {
    mainWindow.loadFile(join(__dirname, "../renderer/index.html"));
  }
}

// Force dark theme so native OS dialogs (file/folder pickers) use dark styling
nativeTheme.themeSource = "dark";

app.whenReady().then(() => {
  electronApp.setAppUserModelId("com.pdfdecomposer.app");

  app.on("browser-window-created", (_, window) => {
    optimizer.watchWindowShortcuts(window);
  });

  registerIpcHandlers();
  createWindow();

  app.on("activate", function () {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") {
    app.quit();
  }
});

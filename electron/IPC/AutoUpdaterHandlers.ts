import { autoUpdater } from "electron-updater";
import { BrowserWindow, ipcMain } from "electron";
import Store from "electron-store";
import { IPC_ACTIONS } from "./IPCActions";

const store = new Store();

const { CHECK_FOR_UPDATES, DOWNLOAD_UPDATE, INSTALL_UPDATE, POSTPONE_UPDATE } =
  IPC_ACTIONS.Window;

export function setupAutoUpdater(mainWindow: BrowserWindow) {
  // Configure autoUpdater
  autoUpdater.autoDownload = false;
  autoUpdater.autoInstallOnAppQuit = true;
  autoUpdater.logger = null;

  // Handle update events
  autoUpdater.on("update-available", (info) => {
    const postponedUntil = store.get("updatePostponedUntil", 0) as number;
    if (Date.now() > postponedUntil) {
      mainWindow.webContents.send("update-available", info);
    }
  });

  autoUpdater.on("update-downloaded", () => {
    mainWindow.webContents.send("update-downloaded");
  });

  autoUpdater.on("error", (error) => {
    // Only send error to renderer for non-404 errors
    if (!error.message.includes('status code 404') && 
        !error.message.includes('No published versions')) {
      mainWindow.webContents.send("update-error", error.message);
    }
  });

  // IPC Handlers
  ipcMain.handle(CHECK_FOR_UPDATES, async () => {
    try {
      const result = await autoUpdater.checkForUpdates();
      return result;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    } catch (error: any) {
      // Don't throw error for expected scenarios
      if (error.message.includes('status code 404') || 
          error.message.includes('No published versions')) {
        // console.log('No updates available yet');
        return null;
      }
      console.error("Error checking for updates:", error);
      throw error;
    }
  });

  ipcMain.handle(DOWNLOAD_UPDATE, async () => {
    try {
      return await autoUpdater.downloadUpdate();
    } catch (error) {
      console.error("Error downloading update:", error);
      throw error;
    }
  });

  ipcMain.handle(INSTALL_UPDATE, () => {
    autoUpdater.quitAndInstall();
  });

  ipcMain.handle(POSTPONE_UPDATE, (_, hours: number) => {
    const postponeUntil = Date.now() + hours * 60 * 60 * 1000;
    store.set("updatePostponedUntil", postponeUntil);
  });
}

import { protectAppNavigation } from './master/preview-security';
import './profile';
import { app, BrowserWindow, ipcMain, shell, IpcMainEvent } from "electron";
import path from "node:path";
import { writeFileSync } from "node:fs";
import electronStore from "electron-store";
import { registerIPCHandlers } from "./IPC/IPCHandlers";
import { registerMissions } from "./mission/runtime";
import { registerMaster } from './master/runtime';
import { personalFileOutput } from './creator/personal-file';
import { runPersonalLineCount } from './creator/personal-text';
import { startCreatorPilot } from './creator/pilot';
import { importSandboxHandoff } from './creator/sandbox-handoff';
import type { MasterState } from '../src/master/types';

// import Store from "electron-store";

electronStore.initRenderer();

// The built directory structure
//
// ├─┬─┬ dist
// │ │ └── index.html
// │ │
// │ ├─┬ dist-electron
// │ │ ├── main.js
// │ │ └── preload.js
// │
process.env.DIST = path.join(__dirname, "../dist");
process.env.VITE_PUBLIC = app.isPackaged
  ? process.env.DIST
  : path.join(process.env.DIST, "../public");

let win: BrowserWindow | null;

// 🚧 Use ['ENV_NAME'] avoid vite:define plugin - Vite@2.x
const VITE_DEV_SERVER_URL = process.env["VITE_DEV_SERVER_URL"];
const probeFile = process.env.TABINETAI_BOOT_PROBE_FILE;
const probeNonce = process.env.TABINETAI_BOOT_PROBE_NONCE;
const bootProbe = app.isPackaged && !!probeFile && path.isAbsolute(probeFile)
  && !!probeNonce && /^[a-f0-9]{64}$/.test(probeNonce);
if (bootProbe) app.disableHardwareAcceleration();
const launchMarker = process.env.TABINETAI_CREATOR_LAUNCH_FILE;
const launchNonce = process.env.TABINETAI_CREATOR_LAUNCH_NONCE;
const managedLaunch = app.isPackaged && process.env.TABINETAI_MANAGED_INSTANCE === '1'
  && launchMarker === 'C:\\TabinetLaunchResult\\ready' && !!launchNonce && /^[a-f0-9]{64}$/.test(launchNonce);

function createWindow(transferredGoal?: MasterState) {
  win = new BrowserWindow({
    show: !bootProbe,
    width: 1380,
    height: 900,
    minWidth: 860,
    minHeight: 620,
    center: true,
    title: app.isPackaged ? "TabinetAI" : "TabinetAI · Development",
    icon: path.join(
      __dirname,
      "../build",
      process.platform === "win32"
        ? "icon.ico"
        : process.platform === "darwin"
        ? "icon.icns"
        : "icon.png"
    ),
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      contextIsolation: true,
      sandbox: false,
      webviewTag: true,
      nodeIntegration: false,
      webgl: true,
    },
  });

  protectAppNavigation(win.webContents);
  registerMissions(win);
  const master = registerMaster(win, transferredGoal);
  if (managedLaunch) win.once('ready-to-show', () => {
    try { writeFileSync(launchMarker, launchNonce, { flag: 'wx', flush: true }); }
    catch (error) { console.error('Could not report isolated launch readiness:', error); }
  });
  if (bootProbe) {
    win.webContents.once('render-process-gone', () => app.exit(1));
    const contents = win.webContents;
    win.once('ready-to-show', async () => {
      try {
        const mounted = await contents.executeJavaScript(
          'new Promise(resolve => { const root = document.querySelector("#root"); '
          + 'if (!root || root.firstElementChild) { resolve(!!root?.firstElementChild); return; } '
          + 'const watch = new MutationObserver(() => { if (root.firstElementChild) { watch.disconnect(); resolve(true); } }); '
          + 'watch.observe(root, { childList: true }); setTimeout(() => { watch.disconnect(); resolve(false); }, 5000); })',
        );
        if (!mounted) throw new Error('The browser workspace did not render.');
        const sample = process.env.TABINETAI_CREATOR_PROBE_TEXT;
        const binary = process.env.TABINETAI_CREATOR_PROBE_ADLER32;
        let result = probeNonce;
        if (binary !== undefined) result += ':' + personalFileOutput('Adler-32 checksum', Buffer.from(binary, 'base64')).content.trim();
        else if (sample !== undefined) result += ':' + runPersonalLineCount(Buffer.from(sample));
        writeFileSync(probeFile, result, { flag: 'wx', flush: true });
        app.quit();
      } catch (error) {
        console.error('Could not report personal build readiness:', error);
        app.exit(1);
      }
    });
  }

  win.webContents.on('did-attach-webview', (_event, guest) => {
    const keepWebNavigationInside=(event:Electron.Event,url:string)=>{
      try{if(!['https:','http:','tabinet-example:','about:'].includes(new URL(url).protocol))event.preventDefault();}catch{event.preventDefault();}
    };
    guest.on('will-navigate',keepWebNavigationInside);
    guest.on('will-redirect',keepWebNavigationInside);
    guest.setWindowOpenHandler(({ url }) => {
      try { master.workspace.openLink(guest.id, url); } catch { /* Unsupported popup URL. */ }
      return { action: 'deny' };
    });
  });

  win.webContents.on("will-attach-webview", (event, webPreferences, params) => {
    // Strip away preload scripts if unused or verify their location is legitimate
    delete webPreferences.preload;

    // Disable Node.js integration
    webPreferences.nodeIntegration = false;

    // Verify URL being loaded - allow localhost in development
    if (params.src.startsWith('tabinet-example://catalog/')) {
      // Built-in example pages use the same visible browser panes as real work.
    } else if (process.env.NODE_ENV === "development") {
      if (
        !params.src.startsWith("https://") &&
        !params.src.startsWith("http://")
      ) {
        event.preventDefault();
        console.error("Blocked loading insecure URL in webview:", params.src);
        return;
      }
    } else {
      if (!params.src.startsWith("https://") && !params.src.startsWith('http://')) {
        event.preventDefault();
        console.error("Blocked loading insecure URL in webview:", params.src);
        return;
      }
    }

    // Enable contextIsolation
    webPreferences.contextIsolation = true;

    // Enable sandbox
    webPreferences.sandbox = true;

    webPreferences.webSecurity = true;
    webPreferences.allowRunningInsecureContent = false;
  });

  //Always On Top
  win.setAlwaysOnTop(false, "floating");

  // Test active push message to Renderer-process.
  win.webContents.on("did-finish-load", () => {
    win?.webContents.send("main-process-message", new Date().toLocaleString());
  });

  if (VITE_DEV_SERVER_URL) {
    win.loadURL(VITE_DEV_SERVER_URL);
  } else {
    // win.loadFile('dist/index.html')
    void win.loadFile(path.join(process.env.DIST, "index.html")).catch((error) => {
      console.error('Could not load the browser workspace:', error);
      if (bootProbe) app.exit(1);
    });
  }

  win.on("closed", () => {
    win = null;
  });

  // Consolidated IPC handlers
  const browserActions: {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    [key: string]: (event: IpcMainEvent, ...args: any[]) => void;
  } = {
    "browser-back": () => win?.webContents.goBack(),
    "browser-forward": () => win?.webContents.goForward(),
    "browser-refresh": () => win?.webContents.reload(),
    "browser-navigate": (_: IpcMainEvent, url: string) => { void master.open(url).catch(error=>console.error('Could not open browser tab:',error.message)); },
  };

  Object.entries(browserActions).forEach(([channel, handler]) => {
    ipcMain.on(channel, (event, ...args) => {
      if(event.sender!==win?.webContents||event.senderFrame!==win.webContents.mainFrame)return;
      try {
        handler(event, ...args);
      } catch (error) {
        console.error(`Error in ${channel}:`, error);
      }
    });
  });

  ipcMain.on("webview-ready", (event, webContentsId) => {
    if(event.sender!==win?.webContents||event.senderFrame!==win.webContents.mainFrame)return;
    try {
      // console.log(`WebView with ID ${webContentsId} is ready`);
      win?.webContents.send("webview-ready-acknowledged", webContentsId);
    } catch (error) {
      console.error("Error in webview-ready handler:", error);
    }
  });

  ipcMain.on("open-url", (event, url) => {
    if(event.sender!==win?.webContents||event.senderFrame!==win.webContents.mainFrame)return;
    try {
      if(typeof url!=='string'||!['https:','http:'].includes(new URL(url).protocol))return;
      shell.openExternal(url);
    } catch (error) {
      console.error("Error opening external URL:", error);
    }
  });

  // Lab builds are distributed separately and do not use the legacy update feed.
}

const managedInstance = process.env.TABINETAI_MANAGED_INSTANCE === '1';
if (managedInstance && !app.requestSingleInstanceLock()) app.quit();
else app
  .whenReady()
  .then(async () => {
    try {
      if (!bootProbe && !await startCreatorPilot()) return;
      registerIPCHandlers();
      createWindow(await importSandboxHandoff((id) => {
        const goals = new electronStore({ name: 'master-goals-v1' }).get('goals', []) as MasterState[];
        if (goals.some(goal => goal.id === id)) throw new Error('Open the active version to continue the goal already there.');
        if (goals.length >= 40) throw new Error('Remove an older goal before transferring a checkpoint.');
      }));
    } catch (error) {
      console.error("Error during app initialization:", error);
      if (managedLaunch) {
        try { writeFileSync(launchMarker, 'failed', { flag: 'wx', flush: true }); }
        catch { /* The launcher times out if the result mapping is unavailable. */ }
      }
      app.quit();
    }
  })
  .catch((error) => {
    console.error("Failed to initialize app:", error);
    app.quit();
  });

// Quit when all windows are closed, except on macOS. There, it's common
// for applications and their menu bar to stay active until the user quits
// explicitly with Cmd + Q.
app.on("window-all-closed", () => {
  if (process.platform !== "darwin") {
    app.quit();
    // win = null;
  }
});

app.on("activate", () => {
  // On OS X it's common to re-create a window in the app when the
  // dock icon is clicked and there are no other windows open.
  if (BrowserWindow.getAllWindows().length === 0) {
    createWindow();
  }
});

// const store = new Store();
// console.log("Electron Store path:", store.path);

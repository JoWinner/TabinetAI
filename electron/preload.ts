import { contextBridge, ipcRenderer } from "electron";
import { IPC_ACTIONS } from "./IPC/IPCActions";
import { Column, Task, TaskColumn, TabColumnBoard } from "@/types/tabinet";
import { UpdateInfo } from '../src/types/auto-updater';
import type { Mission, MissionAPI } from '../src/mission/types';
import type { MasterAPI, MasterState, Minion } from '../src/master/types';

const masterCall = (method: string, ...args: unknown[]) => ipcRenderer.invoke(`master:${method}`, ...args);
const master: MasterAPI = {
  state: () => masterCall('state'), send: (text, attachments, page) => masterCall('send', text, attachments, page),
  previewArtifact: (goalId, id) => masterCall('previewArtifact', goalId, id),
  downloadArtifact: (goalId, id) => masterCall('downloadArtifact', goalId, id),
  prepareAttachment: (name, bytes) => masterCall('prepareAttachment', name, bytes),
  setApprovalMode: mode => masterCall('setApprovalMode', mode),
  models: (provider, baseUrl) => masterCall('models', provider, baseUrl),
  start: () => masterCall('start'), control: action => masterCall('control', action),
  answer: (id, allow) => masterCall('answer', id, allow), focus: id => masterCall('focus', id),
  example: () => masterCall('example'),
  open: url => masterCall('open', url),
  updatePlan: plan => masterCall('updatePlan', plan),
  retry: ids => masterCall('retry', ids),
  takeover: (id, resume) => masterCall('takeover', id, resume),
  configure: (limits, policy) => masterCall('configure', limits, policy),
  history: () => masterCall('history'),
  selectGoal: id => masterCall('selectGoal', id),
  replayGoal: id => masterCall('replayGoal', id),
  newGoal: (text, attachments) => masterCall('newGoal', text, attachments),
  deleteGoal: id => masterCall('deleteGoal', id),
  export: format => masterCall('export', format),
  tabs: () => masterCall('tabs'),
  desktopWindows: () => masterCall('desktopWindows'),
  attach: (columnId, id, viewport) => ipcRenderer.send('master:attach', columnId, id, viewport),
  onState: callback => {
    const listener = (_event: Electron.IpcRendererEvent, state: Partial<MasterState>) => callback(state);
    ipcRenderer.on('master:update', listener);
    return () => { ipcRenderer.removeListener('master:update', listener); };
  },
  onMinions: callback => {
    const listener = (_event: Electron.IpcRendererEvent, minions: Minion[]) => callback(minions);
    ipcRenderer.on('master:minions', listener);
    return () => { ipcRenderer.removeListener('master:minions', listener); };
  },
  onWorkspace: (callback, scope) => {
    const listener = (_event: Electron.IpcRendererEvent, changed: string) => { if (!scope || changed === scope) callback(); };
    ipcRenderer.on('master:workspace', listener);
    return () => { ipcRenderer.removeListener('master:workspace', listener); };
  },
  onFocus: callback => {
    const listener = (_event: Electron.IpcRendererEvent, id: string) => callback(id);
    ipcRenderer.on('master:focus', listener);
    return () => { ipcRenderer.removeListener('master:focus', listener); };
  },
};
contextBridge.exposeInMainWorld('master', master);
contextBridge.exposeInMainWorld('creatorBrowser', {
  openYard: (reportId?: string) => ipcRenderer.invoke('creator-yard:open', reportId),
});

const missionCall = (method: string, ...args: unknown[]) => ipcRenderer.invoke(`missions:${method}`, ...args);
const missions: MissionAPI = {
  list: () => missionCall('list'), create: input => missionCall('create', input),
  plan: id => missionCall('plan', id), updatePlan: (id, plan) => missionCall('updatePlan', id, plan),
  run: id => missionCall('run', id), control: (id, action) => missionCall('control', id, action),
  summarize: id => missionCall('summarize', id), settings: () => missionCall('settings'),
  saveSettings: settings => missionCall('saveSettings', settings), tabs: () => missionCall('tabs'),
  inspect: (id, item) => missionCall('inspect', id, item), export: (id, format) => missionCall('export', id, format),
  example: () => missionCall('example'),
  onUpdate: callback => {
    const listener = (_event: Electron.IpcRendererEvent, mission: Mission) => callback(mission);
    ipcRenderer.on('missions:update', listener);
    return () => { ipcRenderer.removeListener('missions:update', listener); };
  },
};
contextBridge.exposeInMainWorld('missions', missions);

const {
  SET_LICENSE_KEY,
  GET_LICENSE_KEY,

  SAVE_COLUMN,
  UPDATE_COLUMN,
  DELETE_COLUMN,

  SAVE_TASK_COLUMN,
  DELETE_TASK_COLUMN,
  UPDATE_TASK_COLUMN,
  GET_TASK_COLUMNS,

  SAVE_TASK,
  DELETE_TASK,
  UPDATE_TASK,
  UPDATE_TASK_ORDER,
  GET_TASKS,

  CLEAR_INCOGNITO_SESSION,

  SAVE_HISTORY,
  GET_HISTORY,
  CLEAR_ALL_HISTORY,
  DELETE_HISTORY_URL,

  SET_USER_AGENT,
  GET_CUSTOM_USER_AGENTS,
  SAVE_CUSTOM_USER_AGENTS,

  RELOAD_APP,
  CLEAR_CACHE,

  UPDATE_TAB_COLUMN_ORDER,
  UPDATE_KANBAN_BOARD_ORDER,

  SAVE_TAB_COLUMN_BOARD,
  UPDATE_TAB_COLUMN_BOARD,
  DELETE_TAB_COLUMN_BOARD,
  GET_TAB_COLUMN_BOARDS,

  CHECK_FOR_UPDATES,
  DOWNLOAD_UPDATE,
  INSTALL_UPDATE,
  POSTPONE_UPDATE,
} = IPC_ACTIONS.Window;

contextBridge.exposeInMainWorld("api", {
  openUrl: (url: string) => ipcRenderer.send("open-url", url),
  send: (channel: string, data: unknown) => {
    const validChannels = [
      "browser-back",
      "browser-forward",
      "browser-refresh",
      "browser-navigate",
      "open-url",
    ];
    if (validChannels.includes(channel)) {
      ipcRenderer.send(channel, data);
    }
  },

  navigate: (url: string) => ipcRenderer.send("navigate", url),
  goBack: () => ipcRenderer.send("goBack"),
  goForward: () => ipcRenderer.send("goForward"),
  refresh: () => ipcRenderer.send("refresh"),

  onNavigate: (callback: (url: string) => void) => {
    ipcRenderer.on("did-navigate", (_, url) => callback(url));
  },

  openPopup: (url: string, options: string) =>
    ipcRenderer.invoke("open-popup", url, options),
});
// --------- Expose some API to the Renderer process ---------

// Adjusting the approach to expose ipcRenderer with its prototype methods
contextBridge.exposeInMainWorld(
  "ipcRenderer",
  withPrototype(ipcRenderer as unknown as Record<string, unknown>)
);

// Adjusted `withPrototype` function to handle the type mismatch issue.
function withPrototype<T extends Record<string, unknown>>(obj: T): T {
  const protoTypes = Object.getPrototypeOf(obj);
  for (const [key, value] of Object.entries(protoTypes)) {
    if (Object.prototype.hasOwnProperty.call(obj, key)) continue;

    if (typeof value === "function") {
      // Some native APIs, like `NodeJS.EventEmitter['on']`, don't work in the Renderer process. Wrapping them into a function.
      obj[key as keyof T] = ((...args: unknown[]) => {
        return value.apply(obj, args);
      }) as unknown as T[keyof T];
    } else {
      obj[key as keyof T] = value as T[keyof T];
    }
  }
  return obj;
}

// --------- Preload scripts loading ---------
function domReady(
  condition: DocumentReadyState[] = ["complete", "interactive"]
) {
  return new Promise((resolve) => {
    if (condition.includes(document.readyState)) {
      resolve(true);
    } else {
      document.addEventListener("readystatechange", () => {
        if (condition.includes(document.readyState)) {
          resolve(true);
        }
      });
    }
  });
}

const safeDOM = {
  append(parent: HTMLElement, child: HTMLElement) {
    if (!Array.from(parent.children).find((e) => e === child)) {
      parent.appendChild(child);
    }
  },
  remove(parent: HTMLElement, child: HTMLElement) {
    if (Array.from(parent.children).find((e) => e === child)) {
      parent.removeChild(child);
    }
  },
};

/**
 * https://tobiasahlin.com/spinkit
 * https://connoratherton.com/loaders
 * https://projects.lukehaas.me/css-loaders
 * https://matejkustec.github.io/SpinThatShit
 */
function useLoading() {
  const colors = [
    "bg-blue-400",
    "bg-blue-500",
    "bg-blue-600",
    "bg-indigo-400",
    "bg-indigo-500",
    "bg-indigo-600",
    "bg-cyan-400",
    "bg-cyan-500",
    "bg-cyan-600",
  ];

  const oStyle = document.createElement("style");
  const oDiv = document.createElement("div");

  oStyle.id = "app-loading-style";
  oStyle.innerHTML = `
    @keyframes gridSpinnerAnimation {
      0%, 100% {
        transform: scale(0.5) rotate(0deg);
        opacity: 0.3;
      }
      25% {
        transform: scale(0.75) rotate(90deg);
        opacity: 0.6;
      }
      50% {
        transform: scale(1) rotate(180deg);
        opacity: 1;
      }
      75% {
        transform: scale(0.75) rotate(270deg);
        opacity: 0.6;
      }
 }
    .app-loading-wrap {
      position: fixed;
      top: 0;
      left: 0;
      width: 100vw;
      height: 100vh;
      display: flex;
      align-items: center;
      justify-content: center;
      background: #282c34;
      z-index: 10;
    }
    .grid-spinner {
      display: grid;
      grid-template-columns: repeat(3, 1fr);
      grid-template-rows: repeat(3, 1fr);
      gap: 0.3rem;
      width: 8rem;
      height: 10.5rem;
    }
    .grid-spinner > div {
      width: 100%;
      height: 100%;
      border-radius: 0.375rem;
      opacity: 0;
    }
  `;
  oDiv.className = "app-loading-wrap";
  oDiv.innerHTML = `
    <div class="grid-spinner">
      ${colors
        .map(
          (color, index) => `
        <div class="${color}" style="animation: gridSpinnerAnimation 3s ease-in-out ${
            index * 0.2
          }s infinite;"></div>
      `
        )
        .join("")}
    </div>
  `;

  return {
    appendLoading() {
      safeDOM.append(document.head, oStyle);
      safeDOM.append(document.body, oDiv);
    },
    removeLoading() {
      safeDOM.remove(document.head, oStyle);
      safeDOM.remove(document.body, oDiv);
    },
  };
}
// ----------------------------------------------------------------------

// eslint-disable-next-line react-hooks/rules-of-hooks
const { appendLoading, removeLoading } = useLoading();
domReady().then(appendLoading);

window.onmessage = (ev) => {
  ev.data.payload === "removeLoading" && removeLoading();
};

setTimeout(removeLoading, 4999);

contextBridge.exposeInMainWorld("ipcAPI", {
  setLicenseKey: (key: string) => ipcRenderer.send(SET_LICENSE_KEY, key),
  getLicenseKey: () => ipcRenderer.invoke(GET_LICENSE_KEY),

  saveColumn: (column: Column) => ipcRenderer.send(SAVE_COLUMN, column),
  updateColumn: (column: Column) => ipcRenderer.send(UPDATE_COLUMN, column),
  deleteColumn: (columnId: string) => ipcRenderer.send(DELETE_COLUMN, columnId),

  saveTaskColumn: (taskColumn: TaskColumn) =>
    ipcRenderer.invoke(SAVE_TASK_COLUMN, taskColumn),
  updateTaskColumn: (taskColumn: TaskColumn) =>
    ipcRenderer.invoke(UPDATE_TASK_COLUMN, taskColumn),
  deleteTaskColumn: (taskColumnId: string, goalId?: string | null) =>
    ipcRenderer.invoke(DELETE_TASK_COLUMN, taskColumnId, goalId),
  getTaskColumns: (goalId?: string | null) => ipcRenderer.invoke(GET_TASK_COLUMNS, goalId),

  saveTask: (task: Task) => ipcRenderer.invoke(SAVE_TASK, task),
  updateTask: (task: Task) => ipcRenderer.invoke(UPDATE_TASK, task),
  updateTaskOrder: (ids: string[], goalId?: string | null) => ipcRenderer.invoke(UPDATE_TASK_ORDER, ids, goalId),
  deleteTask: (taskId: string, goalId?: string | null) => ipcRenderer.invoke(DELETE_TASK, taskId, goalId),
  getTasks: (goalId?: string | null) => ipcRenderer.invoke(GET_TASKS, goalId),

  clearIncognitoSession: (columnId: string) =>
    ipcRenderer.invoke(CLEAR_INCOGNITO_SESSION, columnId),

  saveHistory: (url: string) => ipcRenderer.send(SAVE_HISTORY, url),
  getHistory: () => ipcRenderer.invoke(GET_HISTORY),
  clearAllHistory: () => ipcRenderer.invoke(CLEAR_ALL_HISTORY),
  deleteHistoryUrl: (url: string) =>
    ipcRenderer.invoke(DELETE_HISTORY_URL, url),

  setUserAgent: (userAgentString: string, webContentsId: number) =>
    ipcRenderer.send(SET_USER_AGENT, { userAgentString, webContentsId }),
  getCustomUserAgents: () => ipcRenderer.invoke(GET_CUSTOM_USER_AGENTS),
  saveCustomUserAgents: (
    userAgents: Record<
      string,
      { agents: Array<{ name: string; useragent: string; icon: string }> }
    >
  ) => ipcRenderer.invoke(SAVE_CUSTOM_USER_AGENTS, userAgents),

  reloadApp: () => ipcRenderer.invoke(RELOAD_APP),
  clearCache: () => ipcRenderer.invoke(CLEAR_CACHE),

  updateTabColumnOrder: (columns: Column[]) =>
    ipcRenderer.invoke(UPDATE_TAB_COLUMN_ORDER, columns),
  updateKanbanBoardOrder: (columns: TaskColumn[], goalId?: string | null) =>
    ipcRenderer.invoke(UPDATE_KANBAN_BOARD_ORDER, columns, goalId),

  saveTabColumnBoard: (board: TabColumnBoard) =>
    ipcRenderer.send(SAVE_TAB_COLUMN_BOARD, board),
  updateTabColumnBoard: (board: TabColumnBoard) =>
    ipcRenderer.send(UPDATE_TAB_COLUMN_BOARD, board),
  deleteTabColumnBoard: (boardId: string) =>
    ipcRenderer.send(DELETE_TAB_COLUMN_BOARD, boardId),
  getTabColumnBoards: () => ipcRenderer.invoke(GET_TAB_COLUMN_BOARDS),

  notifyWebViewReady: (webContentsId: number) =>
    ipcRenderer.send("webview-ready", webContentsId),
  onWebViewReady: (callback: (webContentsId: number) => void) =>
    ipcRenderer.on("webview-ready-acknowledged", (_, webContentsId) =>
      callback(webContentsId)
    ),
  onCreateNewTab: (callback: (url: string) => void) => {
    const listener = (_event: Electron.IpcRendererEvent, url: string) => callback(url);
    ipcRenderer.on("create-new-tab", listener);
    return () => { ipcRenderer.removeListener('create-new-tab', listener); };
  },
  checkForUpdates: () => ipcRenderer.invoke(CHECK_FOR_UPDATES),
  downloadUpdate: () => ipcRenderer.invoke(DOWNLOAD_UPDATE),
  installUpdate: () => ipcRenderer.invoke(INSTALL_UPDATE),
  postponeUpdate: (hours: number) => ipcRenderer.invoke(POSTPONE_UPDATE, hours),
  onUpdateAvailable: (callback: (info: UpdateInfo) => void) =>
    ipcRenderer.on("update-available", (_, info) => callback(info)),
  onUpdateDownloaded: (callback: () => void) =>
    ipcRenderer.on("update-downloaded", () => callback()),
  onUpdateError: (callback: (error: string) => void) =>
    ipcRenderer.on("update-error", (_, error) => callback(error)),
});

declare global {
  interface Window {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    ipcAPI: any;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    api: any;
  }
}

const ipcAPI = (typeof window !== "undefined" && window.ipcAPI) || {};
const api = (typeof window !== "undefined" && window.api) || {};

const {
  setLicenseKey,
  getLicenseKey,

  saveColumn,
  updateColumn,
  deleteColumn,

  saveTaskColumn,
  updateTaskColumn,
  deleteTaskColumn,
  getTaskColumns,

  saveTask,
  deleteTask,
  updateTask,
  updateTaskOrder,
  getTasks,

  clearIncognitoSession,

  setUserAgent,
  getCustomUserAgents,
  saveCustomUserAgents,

  saveHistory,
  getHistory,
  deleteHistoryUrl,
  clearAllHistory,

  reloadApp,
  clearCache,

  updateTabColumnOrder,
  updateKanbanBoardOrder,
  saveTabColumnBoard,
  updateTabColumnBoard,
  deleteTabColumnBoard,
  getTabColumnBoards,

  notifyWebViewReady,
  onWebViewReady,
  onCreateNewTab,

  checkForUpdates,
  downloadUpdate,
  installUpdate,
  postponeUpdate,
  onUpdateAvailable,
  onUpdateDownloaded,
  onUpdateError,
} = ipcAPI;

export {
  setLicenseKey,
  getLicenseKey,
  saveColumn,
  updateColumn,
  deleteColumn,
  saveTaskColumn,
  updateTaskColumn,
  deleteTaskColumn,
  getTaskColumns,
  saveTask,
  deleteTask,
  updateTask,
  updateTaskOrder,
  getTasks,
  clearIncognitoSession,
  setUserAgent,
  getCustomUserAgents,
  saveCustomUserAgents,
  saveHistory,
  getHistory,
  deleteHistoryUrl,
  clearAllHistory,
  reloadApp,
  clearCache,
  updateTabColumnOrder,
  updateKanbanBoardOrder,
  saveTabColumnBoard,
  updateTabColumnBoard,
  deleteTabColumnBoard,
  getTabColumnBoards,
  notifyWebViewReady,
  onWebViewReady,
  onCreateNewTab,
  checkForUpdates,
  downloadUpdate,
  installUpdate,
  postponeUpdate,
  onUpdateAvailable,
  onUpdateDownloaded,
  onUpdateError,
};

export const openUrl = (url: string) => {
  if (api && api.openUrl) {
    api.openUrl(url);
  } else {
    // Fallback for environments where window.api is not available
    window.open(url, "_blank");
  }
};

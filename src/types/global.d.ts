/// <reference types="node" />

import { Column, Task, TabColumnBoard } from "./tabinet";
import {UpdateInfo} from "./auto-updater"
interface Window {
  api: {
    openUrl: (url: string) => void;
    send: (channel: string, data?: unknown) => void;
    navigate: (url: string) => void;
    goBack: () => void;
    goForward: () => void;
    refresh: () => void;
    onNavigate: (callback: (url: string) => void) => void;
    openPopup: (url: string, options: string) => Promise<void>;
  };
  ipcAPI: {
    setLicenseKey: (key: string) => void;
    getLicenseKey: () => Promise<string | undefined>;

    saveColumn: (column: Column) => void;
    updateColumn: (column: Column) => void;
    deleteColumn: (columnId: string) => void;

    saveTaskColumn: (column: Column) => void;
    updateTaskColumn: (column: Column) => void;
    deleteTaskColumn: (columnId: string) => void;

    saveTask: (task: Task) => void;
    updateTask: (task: Task) => void;
    deleteTask: (id: string) => void;

    clearIncognitoSession: (columnId: string) => Promise<void>;

    saveHistory: (url: string) => void;
    getHistory: () => Promise<{ url: string; timestamp: string }[]>;
    clearAllHistory: () => Promise<void>;
    deleteHistoryUrl: (url: string) => Promise<void>;

    clearCache: () => Promise<void>;
    // setHardwareAcceleration: (enabled: boolean) => void;

    setUserAgent(useragent: string, webContentsId: number): void;
    getCustomUserAgents: () => Promise<
      Record<string, Array<{ name: string; useragent: string }>>
    >;
    saveCustomUserAgents: (
      userAgents: Record<string, Array<{ name: string; useragent: string }>>
    ) => Promise<void>;

    updateTabColumnOrder: (columns: Column[]) => Promise<void>;

    updateKanbanBoardOrder: (columns: Column[]) => Promise<void>;

    saveTabColumnBoard: (board: TabColumnBoard) => void;
    updateTabColumnBoard: (board: TabColumnBoard) => void;
    deleteTabColumnBoard: (boardId: string) => void;
    getTabColumnBoards: () => Promise<TabColumnBoard[]>;

    notifyWebViewReady: (webContentsId: number) => void;
    onWebViewReady: (callback: (webContentsId: number) => void) => void;
    onCreateNewTab: (callback: (url: string) => void) => void;

    checkForUpdates: () => Promise<void>;
    downloadUpdate: () => Promise<void>;
    installUpdate: () => void;
    postponeUpdate: (hours: number) => void;
    onUpdateAvailable: (callback: (info: UpdateInfo) => void) => void;
    onUpdateDownloaded: (callback: () => void) => void;
    onUpdateError: (callback: (error: string) => void) => void;
  };
}

export {};

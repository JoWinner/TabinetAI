import {
  BrowserWindow,
  app,
  IpcMainEvent,
  // IpcMainInvokeEvent,
  ipcMain,
  session,
  webContents,
} from "electron";
import { IPC_ACTIONS } from "./IPCActions";
import electronStore from "electron-store";
import { Column, Task, TaskColumn, TabColumnBoard } from "@/types/tabinet";
import { disposeSpace } from '../master/spaces';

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
  DELETE_HISTORY_URL,
  CLEAR_ALL_HISTORY,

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
} = IPC_ACTIONS.Window;

const store = new electronStore();
const historyStore = new electronStore({ name: 'browser-history-v1' });
type HistoryEntry = { url: string; timestamp: string };
const historyLimit = 5000;
if (!historyStore.has('entries')) {
  historyStore.set('entries', (store.get('history', []) as HistoryEntry[]).slice(-historyLimit));
  store.delete('history');
}
let pendingHistory: HistoryEntry[] = [];
let historyTimer: ReturnType<typeof setTimeout> | undefined;
function flushHistory() {
  if (historyTimer) clearTimeout(historyTimer);
  historyTimer = undefined;
  if (!pendingHistory.length) return;
  historyStore.set('entries', [...historyStore.get('entries', []) as HistoryEntry[], ...pendingHistory].slice(-historyLimit));
  pendingHistory = [];
}
app.on('before-quit', flushHistory);
const pendingColumns = new Map<string, Partial<Column> & { id: string; boardId: string }>();
let columnTimer: ReturnType<typeof setTimeout> | undefined;
function flushColumns() {
  if (columnTimer) clearTimeout(columnTimer);
  columnTimer = undefined;
  if (!pendingColumns.size) return;
  const boards = store.get('tabColumnBoards', []) as TabColumnBoard[];
  for (const board of boards) board.columns = board.columns.map(column => pendingColumns.has(column.id) ? { ...column, ...pendingColumns.get(column.id) } : column);
  pendingColumns.clear(); store.set('tabColumnBoards', boards);
  for (const window of BrowserWindow.getAllWindows()) window.webContents.send('master:workspace', 'browser');
}
app.on('before-quit', flushColumns);

const handleSetLicenseKey = (_event: IpcMainEvent, key: string) => {
  try {
    //console.log("Setting license key in store : " + key);
    store.set("licenseKey", key);
  } catch (e: unknown) {
    if (e instanceof Error) {
      console.log("Error setting license:" + e.message);
    } else {
      console.log("An unknown error occurred while setting license key");
    }
  }
};

const handleGetLicenseKey = (): // _event: IpcMainInvokeEvent,
// _key: string
string | undefined => {
  try {
    //console.log("Getting license key in store");
    return store.get("licenseKey") as string;
  } catch (e: unknown) {
    if (e instanceof Error) {
      console.log("Error getting license:" + e.message);
    } else {
      console.log("An unknown error occurred while getting license key");
    }
  }
  return "";
};

type GoalScope = string | null | undefined;
function matchesGoal(value: {goalId?: string}, scope: GoalScope): boolean {
  if(scope !== undefined && scope !== null && (typeof scope !== 'string' || !scope || scope.length > 150)) throw Error('Choose a valid goal board.');
  return scope === undefined || (value.goalId || null) === scope;
}
function notifyBoard(): void { for(const window of BrowserWindow.getAllWindows()) if(!window.isDestroyed()) window.webContents.send('master:workspace','board'); }
function taskColumns(): TaskColumn[] { return store.get('taskColumns',[]) as TaskColumn[]; }
function tasks(): Task[] { return store.get('tasks',[]) as Task[]; }
function checkedColumn(id: string): TaskColumn {
  const column=taskColumns().find(column=>column.id===id);if(!column)throw Error('That board column no longer exists.');return column;
}
function checkedScope(value:{goalId?:string},scope:GoalScope):void {if(!matchesGoal(value,scope))throw Error('That item belongs to another goal board.');}
const handleSaveTaskColumn = async (column: TaskColumn) => {
  if(!column || typeof column.id!=='string'||!column.id||typeof column.title!=='string'||!column.title.trim())throw Error('A board column needs a name.');
  matchesGoal(column,column.goalId??null);
  const columns=taskColumns();if(columns.some(item=>item.id===column.id))throw Error('That board column already exists.');
  store.set('taskColumns',[...columns,column]);notifyBoard();
};
const handleUpdateTaskColumn = async (patch: TaskColumn) => {
  const current=checkedColumn(patch.id);if(patch.goalId!==undefined&&patch.goalId!==current.goalId)throw Error('A column cannot move between goal boards.');
  if(typeof patch.title!=='string'||!patch.title.trim())throw Error('A board column needs a name.');
  store.set('taskColumns',taskColumns().map(column=>column.id===patch.id?{...column,title:patch.title}:column));notifyBoard();
};
const handleDeleteTaskColumn = async (id: string,scope?:GoalScope) => {
  const column=checkedColumn(id);checkedScope(column,scope);
  store.set({taskColumns:taskColumns().filter(column=>column.id!==id),tasks:tasks().filter(task=>task.taskColumnId!==id)});notifyBoard();
};
const handleGetTaskColumns = async (scope?:GoalScope):Promise<TaskColumn[]> => taskColumns().filter(column=>matchesGoal(column,scope));
const handleSaveTask = async (task:Task) => {
  if(!task||typeof task.id!=='string'||!task.id||typeof task.content!=='string')throw Error('A task needs a description.');
  const column=checkedColumn(task.taskColumnId);
  if(task.goalId!==undefined&&task.goalId!==column.goalId)throw Error('The task and column must belong to the same goal.');
  const existing=tasks();if(existing.some(item=>item.id===task.id))throw Error('That task already exists.');
  store.set('tasks',[...existing,{...task,goalId:column.goalId}]);notifyBoard();
};
const handleUpdateTask = async (patch:Task) => {
  const existing=tasks(),current=existing.find(task=>task.id===patch.id);if(!current)throw Error('That task no longer exists.');
  const column=checkedColumn(patch.taskColumnId??current.taskColumnId);
  if(column.goalId!==current.goalId||patch.goalId!==undefined&&patch.goalId!==current.goalId)throw Error('A task cannot move between goal boards.');
  if(patch.content!==undefined&&typeof patch.content!=='string')throw Error('A task needs a description.');
  store.set('tasks',existing.map(task=>task.id===patch.id?{...current,...patch,goalId:current.goalId}:task));notifyBoard();
};
function scopedOrder<T extends {id:string;goalId?:string}>(existing:T[],ids:string[],scope?:GoalScope):T[] {
  if(!Array.isArray(ids)||ids.some(id=>typeof id!=='string')||new Set(ids).size!==ids.length)throw Error('Choose a valid board order.');
  const selected=existing.filter(item=>matchesGoal(item,scope));
  if(ids.some(id=>!selected.some(item=>item.id===id)))throw Error('The order contains an item from another board.');
  const positions=new Map(ids.map((id,index)=>[id,index]));selected.sort((a,b)=>(positions.get(a.id)??ids.length)-(positions.get(b.id)??ids.length));
  let index=0;return existing.map(item=>matchesGoal(item,scope)?selected[index++]:item);
}
const handleUpdateTaskOrder = async (ids:string[],scope?:GoalScope) => {store.set('tasks',scopedOrder(tasks(),ids,scope));notifyBoard();};
const handleDeleteTask = async (id:string,scope?:GoalScope) => {
  const task=tasks().find(task=>task.id===id);if(!task)return;checkedScope(task,scope);store.set('tasks',tasks().filter(task=>task.id!==id));notifyBoard();
};
const handleGetTasks = async (scope?:GoalScope):Promise<Task[]> => tasks().filter(task=>matchesGoal(task,scope));

const handleSaveColumn = async (column: Column) => {
  try {
    const boards = store.get("tabColumnBoards", []) as TabColumnBoard[];
    const boardIndex = boards.findIndex((board) => board.id === column.boardId);

    if (boardIndex !== -1) {
      boards[boardIndex].columns.push(column);
      store.set("tabColumnBoards", boards);
      for (const window of BrowserWindow.getAllWindows()) window.webContents.send('master:workspace', 'browser');
    }
  } catch (e: unknown) {
    if (e instanceof Error) {
      console.log("Error saving tab:" + e.message);
    } else {
      console.log("An unknown error occurred while saving tab");
    }
  }
};

const handleUpdateColumn = async (updatedColumn: Column) => {
  pendingColumns.set(updatedColumn.id, { ...pendingColumns.get(updatedColumn.id), ...updatedColumn });
  if (!columnTimer) columnTimer = setTimeout(flushColumns, 100);
};

const handleDeleteColumn = async (columnId: string) => {
  flushColumns();
  try {
    const boards = store.get("tabColumnBoards", []) as TabColumnBoard[];

    // Find the board containing this column
    for (let i = 0; i < boards.length; i++) {
      const columnIndex = boards[i].columns.findIndex(
        (col) => col.id === columnId
      );
      if (columnIndex !== -1) {
        const [removed] = boards[i].columns.splice(columnIndex, 1);
        store.set("tabColumnBoards", boards);
        for (const window of BrowserWindow.getAllWindows()) window.webContents.send('master:workspace', 'browser');
        if (removed.incognito) await handleClearIncognitoSession(removed.id);
        await disposeUnusedSpaces([removed]);
        break;
      }
    }
  } catch (e: unknown) {
    if (e instanceof Error) {
      console.log("Error deleting tab:" + e.message);
    } else {
      console.log("An unknown error occurred while deleting tab");
    }
  }
};

async function disposeUnusedSpaces(removed: Column[]): Promise<void> {
  const referenced = new Set((store.get('tabColumnBoards', []) as TabColumnBoard[]).flatMap(board => board.columns.map(column => column.spaceId)));
  const unused = [...new Set(removed.map(column => column.spaceId))].filter((id): id is string => !!id && !referenced.has(id));
  await Promise.all(unused.map(id => disposeSpace(id)));
}

const handleClearIncognitoSession = async (columnId: string) => {
  try {
    const incognitoSession = session.fromPartition(`incognito-${columnId}`, {
      cache: false,
    });

    await incognitoSession.clearCache();
    await incognitoSession.clearStorageData({
      storages: [
        "cookies",
        "filesystem",
        "localstorage",
        "shadercache",
        "websql",
        "serviceworkers",
        "cachestorage",
        "indexdb",
      ],
    });
    await incognitoSession.clearHostResolverCache();
    await incognitoSession.clearAuthCache();

    // console.log(`Successfully cleared incognito tab: ${columnId}`);
  } catch (e: unknown) {
    if (e instanceof Error) {
      console.error("Error clearing incognito session:", e.message);
    } else {
      console.error(
        "An unknown error occurred while clearing incognito session"
      );
    }
  }
};

const handleSetUserAgent = async ({
  userAgentString,
  webContentsId,
}: {
  userAgentString: string;
  webContentsId: number;
}) => {
  const contents = webContents.fromId(webContentsId);
  if (contents) {
    contents.setUserAgent(userAgentString || app.userAgentFallback);
  } else {
    console.error("Invalid webContentsId:" + webContentsId);
  }
};

// const handleSaveCustomUserAgents = async ( userAgents:string[]) => {
//   store.set("customUserAgents", userAgents);
// };
const handleSaveCustomUserAgents = async (
  // _event: IpcMainEvent,
  userAgents: Record<string, Array<{ name: string; useragent: string }>>
) => {
  try {
    store.set("customUserAgents", userAgents);
    for (const window of BrowserWindow.getAllWindows()) window.webContents.send('master:workspace', 'browser');
    //console.log("Saved custom user agents:", userAgents);
  } catch (e: unknown) {
    if (e instanceof Error) {
      console.log("Error saving custom user agents:" + e.message);
    } else {
      console.log("An unknown error occurred while saving custom user agents");
    }
  }
};

const handleGetCustomUserAgents = async (): Promise<
  Record<string, Array<{ name: string; useragent: string }>>
> => {
  try {
    const userAgents = store.get("customUserAgents", {}) as Record<
      string,
      Array<{ name: string; useragent: string }>
    >;
    //console.log("Retrieved custom user agents:", userAgents);
    return userAgents;
  } catch (e: unknown) {
    if (e instanceof Error) {
      console.log("Error getting custom user agents:" + e.message);
    } else {
      console.log(
        "An unknown error occurred while retrieving custom user agents"
      );
    }
    return {};
  }
};

const handleSaveHistory = async (url: string) => {
  if (typeof url !== 'string' || url.length > 4000 || !/^https?:\/\//i.test(url)) return;
  const history = historyStore.get("entries", []) as {
    url: string;
    timestamp: string;
  }[];
  
  // Check if this URL is already the last entry
  const lastEntry = pendingHistory[pendingHistory.length - 1] ?? history[history.length - 1];
  if (lastEntry && lastEntry.url === url) {
    return; // Skip if it's a duplicate of the last entry
  }

  const timestamp = new Date().toISOString();
  pendingHistory.push({ url, timestamp });
  if (pendingHistory.length > historyLimit) pendingHistory.splice(0, pendingHistory.length - historyLimit);
  if (!historyTimer) historyTimer = setTimeout(flushHistory, 500);
};

const handleGetHistory = async (): Promise<
  { url: string; timestamp: string }[]
> => {
  try {
    flushHistory();
    return historyStore.get("entries", []) as { url: string; timestamp: string }[];
  } catch (e: unknown) {
    if (e instanceof Error) {
      console.log("Error getting history:" + e.message);
    } else {
      console.log("An unknown error occurred while retrieving history");
    }
  }
  return [];
};

const handleDeleteHistoryUrl = async (urlId: string) => {
  flushHistory();
  const history = historyStore.get("entries", []) as {
    url: string;
    timestamp: string;
  }[];
  const updatedHistory = history.filter((item) => item.url !== urlId);
  historyStore.set("entries", updatedHistory);
};

const handleClearAllHistory = async () => {
  pendingHistory = [];
  if (historyTimer) clearTimeout(historyTimer);
  historyTimer = undefined;
  historyStore.set("entries", []);
};

const handleClearCache = async () => {
  try {
    // Cache cleanup must preserve tabs, tasks, history, and website sign-ins.
    const sessions = new Set([session.defaultSession, ...webContents.getAllWebContents().map(contents => contents.session)]);
    await Promise.all([...sessions].map(browserSession => browserSession.clearCache()));

    // console.log("Cache and session data cleared successfully");
  } catch (error) {
    console.error("Error clearing cache and session data:", error);
  }
};

const handleUpdateTabColumnOrder = async (columns: Column[]) => {
  try {
    if (columns.length === 0) return;

    const boards = store.get("tabColumnBoards", []) as TabColumnBoard[];
    const boardId = columns[0].boardId; // Get boardId from first column
    const boardIndex = boards.findIndex((board) => board.id === boardId);

    if (boardIndex !== -1) {
      const existing = boards[boardIndex].columns;
      const order = new Set(columns.map(c => c.id));
      boards[boardIndex].columns = [...columns.map(c => existing.find(saved => saved.id === c.id)).filter((c): c is Column => !!c), ...existing.filter(c => !order.has(c.id))];
      store.set("tabColumnBoards", boards);
    }
  } catch (e: unknown) {
    if (e instanceof Error) {
      console.log("Error updating tab column order:" + e.message);
    } else {
      console.log("An unknown error occurred while updating tab column order");
    }
  }
};

const handleUpdateKanbanBoardOrder = async (columns: TaskColumn[],scope?:GoalScope) => {
  store.set('taskColumns',scopedOrder(taskColumns(),columns.map(column=>column.id),scope));notifyBoard();
};

const handleSaveTabColumnBoard = async (tabColumnBoard: TabColumnBoard) => {
  try {
    const tabColumnBoards = store.get(
      "tabColumnBoards",
      []
    ) as TabColumnBoard[];
    store.set("tabColumnBoards", [...tabColumnBoards, tabColumnBoard]);
    //console.log("Saving TabColumnBoard: ", tabColumnBoard);
  } catch (e: unknown) {
    if (e instanceof Error) {
      console.log("Error saving TabColumnBoard:" + e.message);
    } else {
      console.log("An unknown error occurred while saving TabColumnBoard");
    }
  }
};

const handleUpdateTabColumnBoard = async (
  updatedTabColumnBoard: TabColumnBoard
) => {
  try {
    const tabColumnBoards = store.get(
      "tabColumnBoards",
      []
    ) as TabColumnBoard[];
    const updatedBoards = tabColumnBoards.map((board) =>
      board.id === updatedTabColumnBoard.id ? { ...board, name: updatedTabColumnBoard.name } : board
    );
    store.set("tabColumnBoards", updatedBoards);
    //console.log("Updated TabColumnBoard:", updatedTabColumnBoard);
  } catch (e: unknown) {
    if (e instanceof Error) {
      console.log("Error updating TabColumnBoard:" + e.message);
    } else {
      console.log("An unknown error occurred while updating TabColumnBoard");
    }
  }
};

const handleDeleteTabColumnBoard = async (tabColumnBoardId: string) => {
  flushColumns();
  try {
    const tabColumnBoards = store.get(
      "tabColumnBoards",
      []
    ) as TabColumnBoard[];
    const filteredBoards = tabColumnBoards.filter(
      (board) => board.id !== tabColumnBoardId
    );
    store.set("tabColumnBoards", filteredBoards);
    for (const window of BrowserWindow.getAllWindows()) window.webContents.send('master:workspace', 'browser');
    const removed = tabColumnBoards.find(board => board.id === tabColumnBoardId);
    await Promise.all((removed?.columns ?? []).filter(column => column.incognito).map(column => handleClearIncognitoSession(column.id)));
    await disposeUnusedSpaces(removed?.columns ?? []);
    //console.log("Deleted TabColumnBoard: ", tabColumnBoardId);
  } catch (e: unknown) {
    if (e instanceof Error) {
      console.log("Error deleting TabColumnBoard:" + e.message);
    } else {
      console.log("An unknown error occurred while deleting TabColumnBoard");
    }
  }
};

const handleGetTabColumnBoards = async (): Promise<TabColumnBoard[]> => {
  flushColumns();
  try {
    const tabColumnBoards = store.get(
      "tabColumnBoards",
      []
    ) as TabColumnBoard[];
    return tabColumnBoards;
  } catch (e: unknown) {
    if (e instanceof Error) {
      console.log("Error getting TabColumnBoards:" + e.message);
    } else {
      console.log("An unknown error occurred while retrieving TabColumnBoards");
    }
  }
  return [];
};

export const registerIPCHandlers = () => {
  // App controls belong to the owning window's main frame. Website guests and
  // embedded frames must never read local data or mutate the workspace.
  const trusted = (event: { sender: Electron.WebContents; senderFrame: Electron.WebFrameMain | null }) => {
    const owner = BrowserWindow.fromWebContents(event.sender);
    const frame = event.senderFrame;
    return !!owner && owner.webContents === event.sender && !!frame &&
      frame.processId === event.sender.mainFrame.processId && frame.routingId === event.sender.mainFrame.routingId;
  };
  const on = (channel: string, listener: Parameters<typeof ipcMain.on>[1]) => ipcMain.on(channel, (event, ...args) => {
    if (trusted(event)) listener(event, ...args);
  });
  const handle = (channel: string, listener: Parameters<typeof ipcMain.handle>[1]) => ipcMain.handle(channel, (event, ...args) => {
    if (!trusted(event)) throw Error('Only the Tabinet window can use workspace controls.');
    return listener(event, ...args);
  });
  on(SET_LICENSE_KEY, (_, key) => handleSetLicenseKey(_, key));
  handle(GET_LICENSE_KEY, handleGetLicenseKey);

  on(SAVE_COLUMN, (_, column) => handleSaveColumn(column));
  on(UPDATE_COLUMN, (_, column) => handleUpdateColumn(column));
  on(DELETE_COLUMN, (_, columnId) => handleDeleteColumn(columnId));

  on(SAVE_TASK_COLUMN, (_, taskColumn) =>
    handleSaveTaskColumn(taskColumn)
  );
  on(UPDATE_TASK_COLUMN, (_, taskColumn) =>
    handleUpdateTaskColumn(taskColumn)
  );
  on(DELETE_TASK_COLUMN, (_, taskColumnId) =>
    handleDeleteTaskColumn(taskColumnId)
  );
  handle(SAVE_TASK_COLUMN, (_, value) => handleSaveTaskColumn(value));
  handle(UPDATE_TASK_COLUMN, (_, value) => handleUpdateTaskColumn(value));
  handle(SAVE_TASK, (_, value) => handleSaveTask(value));
  handle(UPDATE_TASK, (_, value) => handleUpdateTask(value));
  handle(DELETE_TASK_COLUMN, (_, id, scope) => handleDeleteTaskColumn(id, scope));
  handle(DELETE_TASK, (_, id, scope) => handleDeleteTask(id, scope));
  handle(GET_TASK_COLUMNS, (_, scope) => handleGetTaskColumns(scope));

  on(SAVE_TASK, (_, task) => handleSaveTask(task));
  on(UPDATE_TASK, (_, task) => handleUpdateTask(task));
  handle(UPDATE_TASK_ORDER, (_, ids, scope) => handleUpdateTaskOrder(ids, scope));
  on(DELETE_TASK, (_, taskId) => handleDeleteTask(taskId));
  handle(GET_TASKS, (_, scope) => handleGetTasks(scope));

  handle(CLEAR_INCOGNITO_SESSION, (_, columnId) =>
    handleClearIncognitoSession(columnId)
  );

  on(SAVE_HISTORY, (_, url) => handleSaveHistory(url));
  handle(DELETE_HISTORY_URL, (_, urlId) =>
    handleDeleteHistoryUrl(urlId)
  );
  handle(GET_HISTORY, handleGetHistory);
  handle(CLEAR_ALL_HISTORY, handleClearAllHistory);

  on(SET_USER_AGENT, (_, data) => handleSetUserAgent(data));
  handle(GET_CUSTOM_USER_AGENTS, handleGetCustomUserAgents);
  handle(SAVE_CUSTOM_USER_AGENTS, (_, userAgents) =>
    handleSaveCustomUserAgents(userAgents)
  );

  handle(CLEAR_CACHE, handleClearCache);

  handle(UPDATE_TAB_COLUMN_ORDER, (_, columns) =>
    handleUpdateTabColumnOrder(columns)
  );
  handle(UPDATE_KANBAN_BOARD_ORDER, (_, columns, scope) =>
    handleUpdateKanbanBoardOrder(columns, scope)
  );

  on(SAVE_TAB_COLUMN_BOARD, (_, board) =>
    handleSaveTabColumnBoard(board)
  );
  on(UPDATE_TAB_COLUMN_BOARD, (_, board) =>
    handleUpdateTabColumnBoard(board)
  );
  on(DELETE_TAB_COLUMN_BOARD, (_, boardId) =>
    handleDeleteTabColumnBoard(boardId)
  );
  handle(GET_TAB_COLUMN_BOARDS, handleGetTabColumnBoards);

  handle(RELOAD_APP, () => {
    BrowserWindow.getFocusedWindow()?.reload();
  });
};

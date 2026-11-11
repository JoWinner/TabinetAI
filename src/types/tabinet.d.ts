export type Column = {
  id: string;
  title: string;
  columnUrl: string;
  incognito: boolean;
  boardId: string;
  goalId?: string;
  navigationHistory: string[];
  currentHistoryIndex: number;
  minionId?: string;
  spaceId?: string;
  sourceTabId?: string;
  deviceView?: 'desktop' | 'laptop' | 'tablet' | 'mobile';
  agentUserAgent?: string;
  restAfterWork?: boolean;
  width?: number;
  height?: number;
  minionSnapshot?: { number: number; status: string; activity: string; result: string };
};

export type TaskColumn = {
  id: string;
  title: string;
  goalId?: string;
};

export type Task = {
  id: string;
  taskColumnId: string;
  content: string;
  goalId?: string;
};

export interface TabColumnBoard {
  id: string;
  name: string;
  goalId?: string;
  columns: Column[];
}

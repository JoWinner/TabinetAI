import Store from 'electron-store';
import { webContents, session, type BrowserWindow, type WebContents } from 'electron';
import { randomUUID } from 'node:crypto';
import type { Column, TabColumnBoard, Task, TaskColumn } from '../../src/types/tabinet';
import type { BrowserAction, DeviceView, Minion } from '../../src/master/types';
import { spacePartition, disposeSpace } from './spaces';
import { setPreviewScale, clearActionPointer } from './page';

const trackingLanes:Record<Minion['status'],string>={waiting:'Working',opening:'Working',working:'Working',asking:'Working',manual:'Your turn',done:'Done',attention:'Attention',stopped:'Stopped'};

export class AgentWorkspace {
  private store = new Store();
  private tabs = new Map<string, number>();
  private viewports = new Map<string, { width: number; height: number }>();
  private newColumns: Column[] = [];
  private patches = new Map<string, Partial<Column>>();
  private pendingTasks = new Map<string, { title: string; lane: string }>();
  private minions = new Map<string, Minion>();
  private pendingBoard?: TabColumnBoard;
  private timer?: ReturnType<typeof setTimeout>;
  private transport:{popupPolicy?:(sourceId:number,url:string)=>Promise<boolean>}={};
  private goalId?:string;
  private shared=false;
  constructor(private owner: BrowserWindow, shared?:AgentWorkspace) {if(shared){this.tabs=shared.tabs;this.viewports=shared.viewports;this.transport=shared.transport;this.shared=true;}}
  forGoal(id:string,title='New goal',minions:Minion[]=[]):AgentWorkspace {
    const workspace=new AgentWorkspace(this.owner,this);workspace.bindGoal(id,title,minions);return workspace;
  }
  bindGoal(id:string,title='New goal',minions:Minion[]=[]):void {
    if(!id||id.length>150||this.goalId&&this.goalId!==id)throw Error('This workspace belongs to a different goal.');
    this.flush();this.goalId=id;
    const boards=this.boards();let board=boards.find(item=>item.goalId===id);
    if(!board){board={id:randomUUID(),goalId:id,name:title.slice(0,120)||'New goal',columns:[]};boards.unshift(board);}
    else if(title.trim())board.name=title.slice(0,120);
    const owned=new Set(minions.filter(minion=>!minion.intent.workspaceOnly&&!minion.intent.desktopOnly).map(minion=>minion.id));
    const knownColumns=new Set(minions.filter(minion=>owned.has(minion.id)).map(minion=>minion.columnId).filter(Boolean));
    for(const source of boards){
      const moving=source.columns.filter(column=>!column.goalId&&(owned.has(column.minionId??'')||knownColumns.has(column.id)&&owned.has(column.spaceId??'')));
      for(const column of moving){column.goalId=id;column.boardId=board.id;if(source!==board)board.columns.push(column);}
      if(source!==board)source.columns=source.columns.filter(column=>!moving.includes(column));
    }
    this.store.set('tabColumnBoards',boards);
    const tasks=this.store.get('tasks',[]) as Task[],columns=this.store.get('taskColumns',[]) as TaskColumn[];
    const trackingIds=new Set(minions.map(minion=>minion.id));
    for(const task of tasks.filter(task=>!task.goalId&&trackingIds.has(task.id))){
      const lane=columns.find(column=>column.id===task.taskColumnId)?.title??'To do';
      let column=columns.find(column=>column.goalId===id&&column.title===lane);
      if(!column){column={id:randomUUID(),title:lane,goalId:id};columns.push(column);}
      task.goalId=id;task.taskColumnId=column.id;
    }
    this.store.set({tasks,taskColumns:columns});this.notify('browser');this.notify('board');
  }
  setPopupPolicy(policy:(sourceId:number,url:string)=>Promise<boolean>):void {this.transport.popupPolicy=policy;}
  private schedule() { if (!this.timer) this.timer = setTimeout(() => this.flush(), 80); }
  notify(scope: 'browser' | 'board' = 'browser'): void {
    if (!this.owner.isDestroyed()) this.owner.webContents.send('master:workspace', scope);
  }
  flush(): void {
    if (this.timer) clearTimeout(this.timer);
    this.timer = undefined;
    if (this.newColumns.length || this.patches.size) {
      const boards = this.boards();
      if (this.pendingBoard && !boards.some(b => b.id === this.pendingBoard!.id)) boards.push(this.pendingBoard);
      for (const column of this.newColumns) {
        const board = boards.find(b => b.id === column.boardId);
        if (board && !board.columns.some(c => c.id === column.id)) board.columns.push(column);
      }
      for (const board of boards) board.columns = board.columns.map(c => this.patches.has(c.id) ? { ...c, ...this.patches.get(c.id) } : c);
      this.store.set('tabColumnBoards', boards);
      this.newColumns = []; this.patches.clear(); this.pendingBoard = undefined;
      this.notify('browser');
    }
    if (this.pendingTasks.size) {
      const columns = this.store.get('taskColumns', []) as TaskColumn[];
      const tasks = this.store.get('tasks', []) as Task[];
      for (const [id, pending] of this.pendingTasks) {
        let column = columns.find(c => c.goalId===this.goalId&&c.title.toLowerCase() === pending.lane.toLowerCase());
        if (!column) { column = { id: randomUUID(), title: pending.lane,goalId:this.goalId }; columns.push(column); }
        const existing = tasks.find(t => t.id === id);
        if (existing&&existing.goalId!==this.goalId)continue;
        if (existing) { existing.content = pending.title; existing.taskColumnId = column.id; }
        else tasks.push({ id, taskColumnId: column.id, content: pending.title,goalId:this.goalId });
      }
      this.store.set({ taskColumns: columns, tasks }); this.pendingTasks.clear(); this.notify('board');
    }
    if (this.minions.size && !this.owner.isDestroyed()) this.owner.webContents.send('master:minions', [...this.minions.values()]);
    this.minions.clear();
  }
  boards(): TabColumnBoard[] { return this.store.get('tabColumnBoards', []) as TabColumnBoard[]; }
  inventory() { this.flush(); return this.boards().flatMap(b => b.columns.filter(c => !c.incognito).map(c => ({ id: c.id, title: c.title, url: c.columnUrl, boardId: b.id, group: b.name, spaceId:c.spaceId, deviceView:c.deviceView, pane:{width:c.width,height:c.height,preview:this.viewports.get(c.id)},availableWindow:this.owner.getContentBounds(), userAgent:c.agentUserAgent }))); }
  groups() { this.flush();return this.boards().map(board=>({id:board.id,name:board.name,tabs:board.columns.length})); }
  manage(action: Extract<BrowserAction, { type: 'workspace' }>, spaceId?: string): string {
    this.flush();
    const boards = this.boards();
    const group = boards.find(b => b.id === (action.boardId || action.id));
    const source = boards.find(b => b.columns.some(c => c.id === action.id));
    const column = source?.columns.find(c => c.id === action.id);
    if (column?.incognito) throw Error('Private tabs must be managed manually.');
    let result = '';
    switch (action.operation) {
      case 'createGroup': { const id = randomUUID(); boards.push({ id, name: action.title || 'New column', columns: [] }); result = id; break; }
      case 'renameGroup': if (!group) throw Error('That column no longer exists.'); group.name = action.title || group.name; break;
      case 'moveGroup': if (!group) throw Error('That column no longer exists.'); boards.splice(boards.indexOf(group),1);boards.splice(Math.min(action.index??boards.length,boards.length),0,group);break;
      case 'deleteGroup': if (!group) throw Error('That column no longer exists.'); boards.splice(boards.indexOf(group), 1); break;
      case 'createTab': { if (!group) throw Error('Choose an existing column.'); return this.newTab(action.title || 'New tab', action.url || '', spaceId, false, group.id).id; }
      case 'renameTab': if (!column) throw Error('That tab no longer exists.'); column.title = action.title || column.title; break;
      case 'closeTab': if (!column || !source) throw Error('That tab no longer exists.'); source.columns = source.columns.filter(c => c.id !== column.id); this.tabs.delete(column.id); break;
      case 'moveTab': if (!column || !source || !group) throw Error('The tab or destination column no longer exists.'); source.columns = source.columns.filter(c => c.id !== column.id); column.boardId = group.id; group.columns.splice(Math.min(action.index ?? group.columns.length, group.columns.length), 0, column); break;
    }
    this.store.set('tabColumnBoards', boards);
    if(['closeTab','deleteGroup'].includes(action.operation)){
      const removed=action.operation==='closeTab'?[column]:group?.columns??[];
      for(const id of new Set(removed.flatMap(c=>c?.spaceId?[c.spaceId]:[])))if(!boards.some(board=>board.columns.some(c=>c.spaceId===id)))void disposeSpace(id).catch(()=>{});
    }
    this.notify(); return result;
  }
  live(columnId: string): WebContents | undefined { const id = this.tabs.get(columnId); const wc = id ? webContents.fromId(id) : undefined; return wc && !wc.isDestroyed() ? wc : undefined; }
  columnForContents(id:number):Column|undefined {const columnId=[...this.tabs].find(([,contentsId])=>contentsId===id)?.[0];return columnId?this.boards().flatMap(board=>board.columns).find(column=>column.id===columnId):undefined;}
  stop(columnId: string): void { this.live(columnId)?.stop(); }
  attach(columnId: string, id: number, viewport?: { width: number; height: number }): void {
    const wc = webContents.fromId(id);
    const column = this.boards().flatMap(b => b.columns).find(c => c.id === columnId);
    if (wc?.hostWebContents === this.owner.webContents && column) {
      if(column.spaceId&&wc.session!==session.fromPartition(spacePartition(column.spaceId)))return;
      const fresh = this.tabs.get(columnId) !== id;
      if(fresh&&column.spaceId)wc.setBackgroundThrottling(false);
      const before=this.viewports.get(columnId);
      const valid=viewport&&Number.isFinite(viewport.width)&&Number.isFinite(viewport.height)&&viewport.width>=100&&viewport.height>=100&&viewport.width<=10000&&viewport.height<=10000;
      const resized=valid&&(!before||before.width!==viewport.width||before.height!==viewport.height);
      if(valid)this.viewports.set(columnId,viewport);
      this.tabs.set(columnId, id);
      if ((fresh || resized) && column.deviceView) void this.view(columnId, wc, column.deviceView).catch(() => {});
    }
  }
  newTab(title: string, url: string, minionId?: string, restAfterWork = false, boardId?: string): Column {
    const boards = this.boards();
    let board = boardId ? boards.find(b => b.id === boardId) : this.goalId?boards.find(b=>b.goalId===this.goalId):boards.find(b => b.name === 'Master'&&!b.goalId) ?? this.pendingBoard;
    if(board&&minionId&&this.goalId&&board.goalId!==this.goalId)throw Error('A browser Minion can only create tabs inside its own goal column.');
    if (!board) { board = { id: randomUUID(), name: this.goalId?'New goal':'Master',goalId:this.goalId, columns: [] }; this.pendingBoard = board; }
    const column: Column = { id: randomUUID(), boardId: board.id,goalId:this.goalId??board.goalId, title, columnUrl: url, incognito: false, navigationHistory: [url], currentHistoryIndex: 0, minionId, spaceId:minionId, restAfterWork };
    this.newColumns.push(column); this.schedule(); return column;
  }
  openLink(sourceId: number, url: string): void {
    void this.openPopup(sourceId,url).catch(()=>{});
  }
  private async openPopup(sourceId:number,url:string):Promise<void>{
    if (!['http:', 'https:'].includes(new URL(url).protocol)) return;
    if(this.transport.popupPolicy&&!await this.transport.popupPolicy(sourceId,url))return;
    const source = [...this.tabs].find(([, id]) => id === sourceId)?.[0];
    const board = this.boards().find(b => b.columns.some(c => c.id === source));
    if (board) {
      const original = { ...board.columns.find(c => c.id === source)!, ...this.patches.get(source!) };
      const opened = this.newTab('New tab', url, undefined, false, board.id);
      opened.incognito = original.incognito;
      opened.spaceId = original.spaceId;
      opened.minionId = original.minionId;
      opened.agentUserAgent = webContents.fromId(sourceId)?.getUserAgent() || original.agentUserAgent;
      opened.deviceView = original.deviceView;
      this.flush();
    }
  }
  updateColumn(id: string, patch: Partial<Column>): void {
    this.patches.set(id, { ...this.patches.get(id), ...patch }); this.schedule();
  }
  async tab(columnId: string, signal: AbortSignal): Promise<WebContents> {
    const deadline = Date.now() + 120000;
    while (Date.now() < deadline) {
      if (signal.aborted) throw Error('Stopped.');
      const id = this.tabs.get(columnId), wc = id ? webContents.fromId(id) : undefined;
      if (wc && !wc.isDestroyed()) return wc;
      await new Promise(resolve => setTimeout(resolve, 120));
    }
    throw Error('The browser could not attach this tab within two minutes. Its workspace entry is kept for review.');
  }
  async view(columnId: string, wc: WebContents, view: DeviceView): Promise<void> {
    const sizes = { mobile: [390, 844], tablet: [820, 1180], laptop: [1366, 768], desktop: [1600, 1000] };
    if (!wc.debugger.isAttached()) wc.debugger.attach('1.3');
    const [width, height] = sizes[view];
    const viewport=this.viewports.get(columnId),scale=viewport?Math.min(1,viewport.width/width,viewport.height/height):1;
    await wc.debugger.sendCommand('Emulation.setDeviceMetricsOverride', { width, height, scale, deviceScaleFactor: 1, mobile: view === 'mobile' || view === 'tablet' });
    setPreviewScale(wc,scale,viewport);
    this.updateColumn(columnId, { deviceView: view });
  }
  resize(columnId:string,width:number,height:number):void {
    if(!Number.isInteger(width)||!Number.isInteger(height)||width<280||height<320||width>10000||height>10000)throw Error('Choose a pane width from 280–10,000 and height from 320–10,000 pixels.');
    const column=this.boards().flatMap(board=>board.columns).find(column=>column.id===columnId);
    if(!column||this.goalId&&column.goalId!==this.goalId||!column.spaceId)throw Error('Only this goal’s own browser pane can be resized.');
    this.updateColumn(columnId,{width,height});this.flush();
  }
  userAgent(columnId: string, wc: WebContents, name: string, value: string): void {
    if (!value || value.length > 600 || /[\r\n]/.test(value)) throw Error('The browser identity is invalid.');
    const custom = this.store.get('customUserAgents', {}) as Record<string, { name: string; useragent: string }[]>;
    custom.desktop = [...(custom.desktop ?? []).filter(a => a.name !== name), { name: name.slice(0, 100), useragent: value }].slice(-30);
    this.store.set('customUserAgents', custom); wc.setUserAgent(value); this.updateColumn(columnId, { agentUserAgent: value });
  }
  task(id: string, title: string, lane: string, preserveContent = false): void {
    if (typeof lane !== 'string' || !lane.trim() || lane.length > 100) throw Error('The board column needs a name.');
    const existing=(this.store.get('tasks',[]) as Task[]).find(task=>task.id===id);
    if(existing&&existing.goalId!==this.goalId)throw Error('That task belongs to another goal.');
    this.pendingTasks.set(id, { title: preserveContent ? title : title.slice(0, 8000), lane: lane.trim() }); this.schedule();
  }
  kanban(requiredIds:readonly string[]=[]): { id: string; title: string; lane: string }[] {
    if (this.pendingTasks.size) this.flush();
    const columns = this.store.get('taskColumns', []) as TaskColumn[];
    const tasks=(this.store.get('tasks', []) as Task[]).filter(task=>task.goalId===this.goalId),required=new Set(requiredIds);
    return [...tasks.filter(task=>required.has(task.id)),...tasks.filter(task=>!required.has(task.id))].slice(0,Math.max(100,required.size)).map(t => ({ id: t.id, title: t.content.slice(0, 2000), lane: columns.find(c => c.id === t.taskColumnId)?.title || '' }));
  }
  editTask(id: string | undefined, title: string | undefined, lane: string): void {
    const pending = id ? this.pendingTasks.get(id) : undefined;
    const existing = id ? (this.store.get('tasks', []) as Task[]).find(t => t.id === id) : undefined;
    if(existing&&existing.goalId!==this.goalId)throw Error('That task belongs to another goal.');
    if (id && !existing && !pending) throw Error('That board task no longer exists.');
    const content = title ?? pending?.title ?? existing?.content;
    if (!content) throw Error('A new task needs a description.');
    this.task(id ?? randomUUID(), content, lane, title === undefined);
  }
  activity(minion: Minion): void {
    this.minions.set(minion.id, minion);
    const tracker=this.pendingTasks.has(minion.id)||(this.store.get('tasks',[]) as Task[]).some(task=>task.id===minion.id&&task.goalId===this.goalId);
    if(tracker){
      const lane=trackingLanes[minion.status];
      const sources=[...new Set((minion.evidence??[]).filter(entry=>entry.value).map(entry=>`${entry.label}\n${entry.url}\n${entry.value}`))].join('\n\n');
      let status='Finished';
      if(minion.status!=='done')status=`${minion.result||sources?'Captured findings':'Assignment'} — incomplete\n${minion.activity}`;
      const content=[minion.intent.title,minion.result,status,sources?`Source evidence\n${sources}`:''].filter(Boolean).join('\n\n');
      this.task(minion.id,content,lane,true);
    }
    if (minion.columnId && ['done', 'attention', 'stopped'].includes(minion.status)) {
      const id = this.tabs.get(minion.columnId), wc = id ? webContents.fromId(id) : undefined;
      if(wc)void clearActionPointer(wc);
      const address = wc && !wc.isDestroyed() ? wc.getURL() : '';
      this.updateColumn(minion.columnId, { ...(address && address !== 'about:blank' ? { columnUrl: address } : {}), minionSnapshot: { number: minion.number, status: minion.status, activity: minion.activity, result: minion.result } });
    }
    this.schedule();
  }
  focus(columnId: string): void { if (!this.owner.isDestroyed()) this.owner.webContents.send('master:focus', columnId); }
  dispose(): void { this.flush(); if(!this.shared){this.tabs.clear();this.viewports.clear();} }
}

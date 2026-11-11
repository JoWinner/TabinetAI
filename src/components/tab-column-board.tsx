import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { v4 as uuidv4 } from 'uuid';
import { DndContext, DragOverlay, KeyboardSensor, PointerSensor, useSensor, useSensors, type DragEndEvent, type DragStartEvent } from '@dnd-kit/core';
import { SortableContext, arrayMove, sortableKeyboardCoordinates } from '@dnd-kit/sortable';
import { Columns3, Plus, Shield, X } from 'lucide-react';
import type { Column, TabColumnBoard as Board } from '@/types/tabinet';
import { saveColumn, deleteColumn, updateColumn, updateTabColumnOrder } from '@/data/IPCMessages';
import SideTabColumn from './side-tab-column';
interface Props { board: Board; onUpdateBoard: (board: Board) => void; onDeleteBoard: (id: string) => void }
function TabColumnBoard({ board, onUpdateBoard, onDeleteBoard }: Props) {
  const [columns, setColumns] = useState(board.columns);
  const [active, setActive] = useState<Column | null>(null);
  const [name, setName] = useState(board.name);
  useEffect(() => setName(board.name), [board.name]);
  function saveName() { const value=name.trim().slice(0,100);if(value&&value!==board.name)onUpdateBoard({...board,name:value});else setName(board.name); }
  const current = useRef({ board, columns }); current.current = { board, columns };
  const ids = useMemo(() => columns.map(c => c.id), [columns]);
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 8 } }), useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }));
  useEffect(() => { setColumns(previous => {
    const old = new Map(previous.map(c => [c.id, c]));
    return board.columns.map(c => { const before = old.get(c.id); return before && JSON.stringify(before) === JSON.stringify(c) ? before : c; });
  }); }, [board.columns]);
  const changeColumn = useCallback((id: string, title: string, url: string, patch?: Partial<Column>) => {
    const { board: group } = current.current;
    const changes = { title, columnUrl: url, ...patch };
    updateColumn({ id, boardId: group.id, ...changes });
    setColumns(previous => previous.map(c => c.id === id ? { ...c, ...changes } : c));
  }, []);
  const removeColumn = useCallback((id: string) => { deleteColumn(id); setColumns(previous => previous.filter(c => c.id !== id)); }, []);
  const createTab = useCallback((url = '', incognito = false) => {
    const column: Column = { id: uuidv4(), boardId: current.current.board.id,goalId:current.current.board.goalId, title: 'New tab', columnUrl: url, incognito, navigationHistory: url ? [url] : [], currentHistoryIndex: url ? 0 : -1 };
    saveColumn(column); setColumns(previous => [...previous, column]);
  }, []);
  function start(event: DragStartEvent) { setActive(event.active.data.current?.column ?? null); }
  function end(event: DragEndEvent) {
    setActive(null); if (!event.over || event.active.id === event.over.id) return;
    setColumns(previous => { const next = arrayMove(previous, previous.findIndex(c => c.id === event.active.id), previous.findIndex(c => c.id === event.over!.id)); updateTabColumnOrder(next); return next; });
  }
  return <section className="browser-group" data-goal-id={board.goalId} aria-label={board.name === 'Master' ? 'Master’s browser tabs' : `Browser column ${board.name}`}>
    <header className="browser-group-toolbar"><Columns3 size={14} /><input className="browser-group-name" aria-label="Browser column name" title="Rename column" value={name} onChange={e=>setName(e.target.value)} onBlur={saveName} onKeyDown={e=>{if(e.key==='Enter')e.currentTarget.blur();if(e.key==='Escape'){e.preventDefault();setName(board.name);}}} maxLength={100} /><span>{columns.length} {columns.length === 1 ? 'tab' : 'tabs'}</span><div /><button onClick={() => createTab()}><Plus size={14} /> New tab</button><button aria-label="New private tab" title="New private tab" onClick={() => createTab('', true)}><Shield size={14} /></button><button className="browser-close" aria-label={`Close column ${board.name}`} title="Close column" onClick={() => onDeleteBoard(board.id)}><X size={15} /></button></header>
    <DndContext sensors={sensors} onDragStart={start} onDragEnd={end} onDragCancel={() => setActive(null)}><div className="tabinet-board"><SortableContext items={ids}>{columns.map(column => <SideTabColumn key={column.id} column={column} deleteColumn={removeColumn} updateColumn={changeColumn} createNewTab={createTab} />)}</SortableContext>{!columns.length && <button className="browser-add-first" onClick={() => createTab()}><Plus size={18} /><span>Open your first tab</span></button>}</div>{createPortal(<DragOverlay>{active && <div className="browser-drag-preview">{active.title || 'Browser tab'}</div>}</DragOverlay>, document.body)}</DndContext>
  </section>;
}
export default memo(TabColumnBoard);

import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { ArrowLeft, ArrowRight, Check, GripVertical, Loader2, Maximize2, Monitor, RotateCw, Search, Shield, X } from 'lucide-react';
import { Resizable } from 're-resizable';
import { SetUserAgent } from './set-user-agent';
import { useToast } from '@/components/ui/use-toast';
import { useTabMinion } from '@/master/tab-store';
import { saveHistory } from '@/data/IPCMessages';
import type { Column } from '@/types/tabinet';
import { useExpandedTabs, type ExpandedPage } from '@/contexts/expanded-tabs-context';
import { browserPaneSize } from '@/lib/browser-pane-size';

interface Props {
  column: Column;
  deleteColumn: (id: string) => void;
  updateColumn: (id: string, title: string, url: string, patch?: Partial<Column>) => void;
  createNewTab: (url: string) => void;
}
const shortcuts = [
  ['Google', 'https://google.com', 'google_logo.svg'], ['YouTube', 'https://youtube.com', 'youtube_logo.svg'],
  ['Reddit', 'https://reddit.com', 'reddit_logo.svg'], ['DuckDuckGo', 'https://duckduckgo.com', 'duckduckgo_logo.svg'],
  ['Carrot2', 'https://search.carrot2.org', 'carrot2_logo.svg'], ['Groq', 'https://groq.com', 'groq_logo.svg'],
  ['X', 'https://x.com', 'x_logo.svg'], ['TikTok', 'https://tiktok.com', 'tiktok_logo.svg'], ['Robinhood', 'https://robinhood.com', 'robinhood_logo.svg'],
];
function SideTabColumn({ column, deleteColumn, updateColumn, createNewTab }: Props) {
  const [source, setSource] = useState(column.columnUrl);
  const hasSource = !!source;
  const [address, setAddress] = useState(column.columnUrl);
  const [userAgent, setUserAgent] = useState(column.agentUserAgent || '');
  const [readyId, setReadyId] = useState(0);
  const [loading, setLoading] = useState(!!column.columnUrl);
  const [back, setBack] = useState(false), [forward, setForward] = useState(false);
  const [awake, setAwake] = useState(false);
  const { activeTabId, expandTab, syncTab, removeTab } = useExpandedTabs();
  const expanded = activeTabId === column.id;
  const activeMinion = useTabMinion(column.id,column.minionId);
  const minion = activeMinion ?? column.minionSnapshot;
  const controlled=!!column.spaceId&&!!minion&&['opening','working','asking','waiting'].includes(minion.status);
  const resting = !!column.restAfterWork && !!minion && ['done', 'attention', 'stopped'].includes(minion.status) && !awake;
  const webview = useRef<Electron.WebviewTag>(null);
  const pane = useRef<HTMLElement | null>(null);
  const [paneMetrics, setPaneMetrics] = useState({ availableHeight: window.innerHeight - 140, chromeHeight: 110 });
  const [dragSize, setDragSize] = useState<{ width: number; height: number } | null>(null);
  const paneSize = browserPaneSize(column, paneMetrics.availableHeight, paneMetrics.chromeHeight);
  const latest = useRef({ column, updateColumn, createNewTab });
  latest.current = { column, updateColumn, createNewTab };
  const { toast } = useToast();
  useEffect(() => { if (controlled) webview.current?.blur(); }, [controlled]);
  const page = useMemo<ExpandedPage>(() => ({ id: column.id, title: column.title || 'Browser tab', url: column.columnUrl, boardId: column.boardId, goalId: column.goalId, minionId: column.minionId, spaceId: column.spaceId, deviceView: column.deviceView, userAgent: userAgent || undefined, webContentsId: readyId || undefined }), [column.id, column.title, column.columnUrl, column.boardId, column.goalId, column.minionId, column.spaceId, column.deviceView, userAgent, readyId]);
  useEffect(() => { syncTab(page); }, [syncTab, page]);
  useEffect(() => () => removeTab(column.id), [column.id, removeTab]);
  useEffect(() => setAddress(column.columnUrl), [column.columnUrl]);
  useEffect(() => { setUserAgent(column.agentUserAgent || ''); }, [column.agentUserAgent]);
  const wake = useCallback(() => { setSource(latest.current.column.columnUrl); setAwake(true); }, []);
  useEffect(() => window.master.onFocus(id => {
    if (id !== column.id) return;
    if (resting) wake();
    if (activeTabId) { setAwake(true); expandTab(page); }
    const pane = document.getElementById(`browser-${column.id}`);
    pane?.scrollIntoView({ block: 'center', inline: 'center', behavior: 'instant' });
    pane?.focus({ preventScroll: true });
  }), [column.id, resting, wake, activeTabId, expandTab, page]);

  useEffect(() => {
    const tab = webview.current;
    if (!tab || resting) return;
    const committed = (event: { url: string; isMainFrame?: boolean }) => {
      if (event.isMainFrame === false) return;
      const { column: current, updateColumn: update } = latest.current;
      const url = event.url;
      setAddress(url);
      if (current.columnUrl !== url) update(current.id, current.title, url, {
        navigationHistory: [...current.navigationHistory.filter(value => value !== url).slice(-99), url],
        currentHistoryIndex: Math.min(current.navigationHistory.length, 99),
      });
      if (!current.incognito && /^https?:/.test(url)) saveHistory(url);
    };
    const attach = () => {
      try { const id = tab.getWebContentsId(); setReadyId(id); window.master.attach(column.id, id, {width:tab.clientWidth,height:tab.clientHeight}); }
      catch { /* The guest has not attached yet. did-attach will register it. */ }
    };
    const ready = () => {
      attach();
      setBack(tab.canGoBack()); setForward(tab.canGoForward());
    };
    const start = () => setLoading(true);
    const stop = () => { setLoading(false); try { setBack(tab.canGoBack()); setForward(tab.canGoForward()); } catch { /* Tab closed. */ } };
    const failed = (event: Electron.DidFailLoadEvent) => {
      setLoading(false);
      if (event.isMainFrame && event.errorCode !== -3) toast({ variant: 'destructive', title: 'This page couldn’t open', description: 'Check the address or try reloading the tab.' });
    };
    const crashed = () => { setLoading(false); setReadyId(0); toast({ title: 'This tab stopped responding', description: 'Reload it to continue. Your other tabs are still available.' }); };
    tab.addEventListener('did-attach', attach);
    tab.addEventListener('dom-ready', ready);
    tab.addEventListener('did-navigate', committed);
    tab.addEventListener('did-navigate-in-page', committed);
    tab.addEventListener('did-start-loading', start);
    tab.addEventListener('did-stop-loading', stop);
    tab.addEventListener('did-fail-load', failed);
    tab.addEventListener('render-process-gone', crashed);
    let resizeTimer: ReturnType<typeof setTimeout>;
    const observer=new ResizeObserver(()=>{clearTimeout(resizeTimer);resizeTimer=setTimeout(()=>{try{window.master.attach(column.id,tab.getWebContentsId(),{width:tab.clientWidth,height:tab.clientHeight});}catch{/* The tab is changing documents. */}},100);});
    observer.observe(tab);
    attach();
    return () => {
      tab.removeEventListener('did-attach', attach);
      tab.removeEventListener('dom-ready', ready);
      tab.removeEventListener('did-navigate', committed);
      tab.removeEventListener('did-navigate-in-page', committed);
      tab.removeEventListener('did-start-loading', start);
      tab.removeEventListener('did-stop-loading', stop);
      tab.removeEventListener('did-fail-load', failed);
      tab.removeEventListener('render-process-gone', crashed);
      observer.disconnect();clearTimeout(resizeTimer);
    };
  }, [column.id, hasSource, resting, toast]);

  function navigate(value: string) {
    if (controlled) return;
    value = value.trim(); if (!value) return;
    const url = /^https?:\/\//i.test(value) ? value : /^[\w-]+\.[\w.-]+(?:[/:?#]|$)/.test(value) ? `https://${value}` : `https://www.google.com/search?q=${encodeURIComponent(value)}`;
    setAddress(url); setAwake(true); setLoading(true);
    updateColumn(column.id, column.title, url);
    const tab = webview.current;
    if (!tab) setSource(url);
    else if (url === tab.getURL()) tab.reload();
    else void tab.loadURL(url).catch(() => setLoading(false));
  }
  function reload() { if (webview.current) webview.current.reload(); else if (source) { wake(); } }
  function close() { removeTab(column.id); deleteColumn(column.id); }
  const sortable = useSortable({ id: column.id, data: { type: 'Column', column } });
  useEffect(() => {
    const element = pane.current;
    if (!element || expanded) return;
    const measure = () => {
      const chromeHeight = 2 + Array.from(element.children)
        .filter(child => child.matches('.browser-tab-heading,.browser-address-row,.minion-tab-status'))
        .reduce((height, child) => height + child.getBoundingClientRect().height, 0);
      const availableHeight = Math.max(320, window.innerHeight - element.getBoundingClientRect().top - 24);
      setPaneMetrics(before => before.chromeHeight === chromeHeight && before.availableHeight === availableHeight ? before : { chromeHeight, availableHeight });
    };
    const observer = new ResizeObserver(measure);
    for (const child of Array.from(element.children)) {
      if (child.matches('.browser-tab-heading,.browser-address-row,.minion-tab-status')) observer.observe(child);
    }
    measure();
    window.addEventListener('resize', measure);
    return () => { observer.disconnect(); window.removeEventListener('resize', measure); };
  }, [expanded, !!minion, column.deviceView]);
  return <Resizable size={dragSize || paneSize} minWidth={280} minHeight={320}
    onResize={(_event, _direction, element) => setDragSize({ width: element.offsetWidth, height: element.offsetHeight })}
    onResizeStop={(_event, _direction, element) => {
      updateColumn(column.id, column.title, column.columnUrl, { width: element.offsetWidth, height: element.offsetHeight });
      setDragSize(null);
    }} enable={{ right: true, bottom: true, bottomRight: true }} className="browser-pane-size">
    <section ref={element => { pane.current = element; sortable.setNodeRef(element); }} id={`browser-${column.id}`} tabIndex={-1} data-minion={column.minionId} data-space={column.spaceId} className={`browser-pane tabinet-browser-pane ${controlled?'space-controlled':''} ${expanded ? 'is-expanded' : ''}`} style={{ transition: expanded ? undefined : sortable.transition, transform: expanded ? undefined : CSS.Transform.toString(sortable.transform) }} aria-label={column.title || 'Browser tab'}>
      <div className="browser-tab-heading">
        <button className="browser-grip" aria-label="Move tab" title="Drag to move tab" {...sortable.attributes} {...sortable.listeners}><GripVertical size={15} /></button>
        <input aria-label="Tab name" value={column.title} onChange={e => updateColumn(column.id, e.target.value, column.columnUrl)} placeholder="New tab" />
        {column.incognito && <Shield size={13} aria-label="Private tab" />}
        <button aria-label="Expand tab" title="Expand this live tab" onClick={() => { setAwake(true); if (resting) wake(); expandTab(page); }}><Maximize2 size={14} /></button>
        <button className="browser-close" aria-label={`Close ${column.title || 'tab'}`} title="Close tab" onClick={() => void close()}><X size={15} /></button>
      </div>
      <div className="browser-address-row">
        <button aria-label="Back" title="Back" disabled={controlled || !back} onClick={() => webview.current?.goBack()}><ArrowLeft size={15} /></button>
        <button aria-label="Forward" title="Forward" disabled={controlled || !forward} onClick={() => webview.current?.goForward()}><ArrowRight size={15} /></button>
        <button className="browser-reload" aria-label={loading ? 'Stop loading' : 'Reload tab'} title={loading ? 'Stop loading' : 'Reload tab'} disabled={controlled || !source} onClick={() => loading ? webview.current?.stop() : reload()}>{loading ? <Loader2 size={15} className="master-spin" /> : <RotateCw size={15} />}</button>
        <form id={`address-${column.id}`} onSubmit={e => { e.preventDefault(); navigate(address); }}><input disabled={controlled} aria-label="Website address or search" value={address} onChange={e => setAddress(e.target.value)} placeholder="Search or enter a website" spellCheck={false} /></form>
        <span className="browser-identity-control">
        <SetUserAgent disabled={controlled} webContentsId={readyId} currentUserAgent={userAgent} onUpdateUserAgent={value => { setUserAgent(value); updateColumn(column.id, column.title, column.columnUrl, { agentUserAgent: value }); }} onRefresh={reload} />
        </span>
        <button form={`address-${column.id}`} disabled={controlled} type="submit" aria-label="Search or open address" title="Search or open address"><Search size={17} /></button>
      </div>
      {(minion || column.deviceView) && <div className={`minion-tab-status status-${minion?.status || 'idle'}`}><span>{minion?.status === 'done' ? <Check size={12} /> : <Monitor size={12} />}</span><span>{minion ? `${column.spaceId ? 'Space · ' : ''}Minion ${minion.number} · ${minion.activity}` : 'Device view'}</span>{controlled && activeMinion && <button aria-label={`Take over Minion ${minion?.number} Space`} onClick={()=>void window.master.takeover(activeMinion.id,false).catch(error=>toast({variant:'destructive',title:'Cannot take over this Space',description:String(error)}))}>Take over</button>}{column.deviceView && <small>{column.deviceView}</small>}</div>}
      {resting ? <div className="minion-resting"><strong>{column.title}</strong><p>{minion?.result || minion?.activity}</p><button onClick={wake}>Open this tab</button><small>This finished tab is resting to keep your PC responsive.</small></div> : !source ? <div className="browser-new-tab"><div><strong>A little room to explore.</strong><p>Open a website, or give Master a goal.</p></div><div className="browser-shortcuts">{shortcuts.map(([name, url, icon]) => <button key={name} onClick={() => navigate(url)}><span><img src={`images/${icon}`} alt="" width={25} height={25} /></span>{name}</button>)}</div></div> : <webview ref={webview} src={source} partition={column.spaceId ? `persist:tabinet-space-${column.spaceId}` : column.incognito ? `incognito-${column.id}` : ''} tabIndex={controlled ? -1 : 0} onFocus={() => { if (controlled) webview.current?.blur(); }} useragent={userAgent || undefined} allowpopups={'' as unknown as boolean} webpreferences="contextIsolation=yes,nodeIntegration=no" className="browser-webview" />}
    </section>
  </Resizable>;
}
export default memo(SideTabColumn);

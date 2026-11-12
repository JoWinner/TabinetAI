import { useEffect, useRef, useState, type FormEvent } from 'react';
import { ArrowDown, ArrowUp, ArrowUpRight, Check, ChevronDown, ChevronUp, CircleHelp, GripHorizontal, Loader2, Maximize2, Pause, Play, Plus, RotateCcw, Settings2, Square, Trash2, Volume2, VolumeX, X } from 'lucide-react';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import useModal from '@/hooks/use-modal';
import type { Settings } from '@/mission/types';
import type { Attachment, BrowserPolicy, Intent, MasterPlan, ModelOption, RunLimits } from './types';
import { useMaster } from './context';
import Composer from './Composer';
import { AttachmentList, ImagePreview } from './media';
import { useDockLayout } from './use-dock-layout';
import { playAlert, saveSound, soundEnabled } from './sound';
import './master.css';
import { savedDate } from './date';
import { GeneratedFiles } from './GeneratedFiles';
import { useExpandedTabs } from '@/contexts/expanded-tabs-context';

export function MasterMark({ busy = false }: { busy?: boolean }) { return <span className={`master-mark ${busy ? 'is-busy' : ''}`} aria-hidden="true"><i /><i /><i /></span>; }

const draftKey = 'tabinet.master.drafts.v1';
function readDrafts(): Record<string, string> {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(draftKey) || '{}');
    if (!saved || typeof saved !== 'object' || Array.isArray(saved)) return {};
    return Object.fromEntries(Object.entries(saved).filter((entry): entry is [string, string] => typeof entry[1] === 'string').map(([key, value]) => [key, value.slice(0, 12000)]));
  } catch { return {}; }
}

function readPlanDraft(id: string, source: MasterPlan): MasterPlan {
  try {
    const saved = JSON.parse(localStorage.getItem(`tabinet.master.plan.${id}`) || 'null');
    const plan = saved?.draft;
    if (saved?.source !== JSON.stringify(source) || !plan || typeof plan.title !== 'string' || typeof plan.explanation !== 'string' || typeof plan.createBoard !== 'boolean' || !Array.isArray(plan.intents)) return source;
    if (!plan.intents.every((intent: Partial<Intent>) => intent && typeof intent.title === 'string' && typeof intent.instruction === 'string' && typeof intent.url === 'string' && ['desktop', 'laptop', 'tablet', 'mobile'].includes(intent.view || '') && (intent.tabId === undefined || typeof intent.tabId === 'string') && (intent.dependsOn === undefined || (Array.isArray(intent.dependsOn) && intent.dependsOn.every(Number.isInteger))))) return source;
    return plan as MasterPlan;
  } catch { return source; }
}

export default function MasterDock() {
  const { state, visible, setVisible, expanded, setExpanded, error, perform } = useMaster();
  const { onOpen } = useModal();
  const { activePage } = useExpandedTabs();
  const [drafts, setDrafts] = useState(readDrafts);
  const [conversation, setConversation] = useState(false);
  const [connection, setConnection] = useState(false);
  const [preferences, setPreferences] = useState(false);
  const [sending, setSending] = useState(false);
  const [selected, setSelected] = useState<string[]>([]);
  const [exported, setExported] = useState('');
  const [attachments, setAttachments] = useState<Record<string, Attachment[]>>({});
  const [sounds, setSounds] = useState(soundEnabled);
  const layout = useDockLayout(expanded);
  const end = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLTextAreaElement>(null);
  const key = state.id || 'initial';
  const text = drafts[key] || '';
  const files = attachments[key] || [];
  function setFiles(value: Attachment[]) { setAttachments(previous => ({ ...previous, [key]: value })); }
  function setText(value: string, target = key) {
    setDrafts(previous => {
      const next = { ...previous, [target]: value };
      try { localStorage.setItem(draftKey, JSON.stringify(next)); } catch { /* Keep editing available when local storage is full. */ }
      return next;
    });
  }
  const busy = ['understanding', 'creating', 'working', 'summarizing'].includes(state.stage);
  const working = ['creating', 'working', 'paused'].includes(state.stage);
  const stoppable = working || busy;
  const done = state.minions.filter(m => m.status === 'done').length;
  const retryable = state.minions.filter(m => ['attention', 'stopped'].includes(m.status));
  const retryIds = selected.filter(id => retryable.some(m => m.id === id));
  useEffect(() => { end.current?.scrollIntoView({ block: 'nearest' }); }, [state.messages.length, expanded]);
  useEffect(() => { if (state.approval || state.stage === 'approval' || state.stage === 'clarifying') setExpanded(true); }, [state.approval, state.stage, setExpanded]);
  useEffect(() => { setSelected([]); setExported(''); }, [state.id]);
  useEffect(() => { if (visible) input.current?.focus(); }, [visible, state.id]);
  function hide() { setVisible(false); document.getElementById('master-toggle')?.focus(); }
  useEffect(() => {
    if (!visible || conversation || connection || preferences) return;
    const dismiss = (event: KeyboardEvent) => { if (event.key === 'Escape' && !event.defaultPrevented && !document.querySelector('[role="menu"][data-state="open"], [role="dialog"]')) { event.preventDefault(); setVisible(false); document.getElementById('master-toggle')?.focus(); } };
    document.addEventListener('keydown', dismiss);
    return () => document.removeEventListener('keydown', dismiss);
  }, [visible, conversation, connection, preferences, setVisible]);
  async function submit(event?: FormEvent) {
    event?.preventDefault(); if ((!text.trim() && !files.length) || sending || ['understanding', 'summarizing'].includes(state.stage)) return;
    const value = text, target = key;
    setSending(true); setExpanded(true);
    await perform(async () => {
      await window.master.send(value, files, activePage ? {tabId: activePage.id} : undefined);
      setText('', target);
      setAttachments(previous => ({ ...previous, [target]: [] }));
    });
    setSending(false);
  }
  async function exportResults(format: 'json' | 'csv' | 'markdown') {
    await perform(async () => { const path = await window.master.export(format); if (path) setExported(`Saved to ${path}`); });
  }
  const latest = state.messages.filter(m => m.actor !== 'You').slice(-1)[0];
  const composer = <>{activePage && <p className="master-page-context">Working with <strong>{activePage.title || activePage.url}</strong></p>}<Composer key={key} text={text} setText={setText} files={files} setFiles={setFiles} input={input} sending={sending} disabled={['understanding', 'summarizing'].includes(state.stage)} placeholder={working ? 'Guide your Minions…' : 'Tell Master what you’d like to do…'} submit={submit} chooseAI={() => setConnection(true)} /></>;
  const permission = state.approval && <div className="master-permission" role="alert"><CircleHelp size={18} /><div><strong>Your permission is needed</strong><p>{state.approval.description}</p><button className="master-primary" onClick={() => void perform(() => window.master.answer(state.approval!.id, true))}>Allow this action</button><button onClick={() => void perform(() => window.master.answer(state.approval!.id, false))}>Skip it</button></div></div>;
  const stream = <>
    {!state.messages.length && <div className="master-welcome"><h2>What would you like to get done?</h2><p>Tell Master your goal. Your Minions will work in the tabs, right here.</p><div className="master-suggestions"><button onClick={() => { setText('Compare the best laptops for video editing under $1,500. Put your findings on my board.'); input.current?.focus(); }}>Compare something</button><button onClick={() => { setText('Help me research a topic across several sources.'); input.current?.focus(); }}>Research a topic</button><button onClick={() => void perform(() => window.master.example())}>See Minions in action <ArrowUpRight size={13} /></button></div></div>}
    {state.messages.map(message => <article key={message.id} className={`master-message from-${message.actor.toLowerCase()}`}><span>{message.actor}</span><p>{message.text}</p>{!!message.attachments?.length && <AttachmentList files={message.attachments} />}{!!message.artifacts?.length && <GeneratedFiles goalId={state.id} files={message.artifacts} />}</article>)}
    {state.streaming && <article className="master-message master-live-message"><span>Master · writing</span><p>{state.streaming}</p></article>}
    {['understanding', 'summarizing'].includes(state.stage) && <div className="master-thinking" role="status"><Loader2 size={15} className="master-spin" />{state.stage === 'summarizing' ? state.activity : 'Master is detailing your goal…'}</div>}
    {state.stage === 'approval' && state.plan && <PlanEditor key={state.id} plan={state.plan} onStart={() => { setConversation(false); setExpanded(false); }} />}
    {!!state.minions.length && <div className="master-workers"><div className="master-workers-heading"><strong>Your Minions</strong><span>{done} of {state.minions.length} finished</span><button onClick={() => { setConversation(false); onOpen('openKanban'); }}>Open board <ArrowUpRight size={12} /></button></div>
      {!!retryable.length && <div className="master-worker-actions"><button disabled={!retryIds.length || busy} onClick={() => void perform(() => window.master.retry(retryIds))}>Retry selected ({retryIds.length})</button><button disabled={busy} onClick={() => void perform(() => window.master.retry(retryable.map(m => m.id)))}>Retry all unfinished</button></div>}
      {state.minions.map(m => <details key={m.id} className={`master-worker status-${m.status}`}><summary><span className="master-worker-state">{m.status === 'done' ? <Check size={14} /> : ['working', 'opening'].includes(m.status) ? <Loader2 size={14} className="master-spin" /> : <span className="master-dot" />}</span><span><strong>Minion {m.number} <em>{m.intent.title}</em></strong><small>{m.activity}</small></span><button aria-label={`Show Minion ${m.number} tab`} onClick={e => { e.preventDefault(); setConversation(false); setExpanded(false); void perform(() => window.master.focus(m.id)); }}><ArrowUpRight size={15} /></button></summary><p>{m.result || m.intent.instruction}</p>
        <div className="master-worker-actions">{m.creatorCheckpoint && <button onClick={() => void perform(() => window.creatorBrowser.openYard(m.creatorCheckpoint!.id))}>View Creator report</button>}{['attention', 'stopped'].includes(m.status) && <><label className="master-check"><input type="checkbox" checked={selected.includes(m.id)} onChange={e => setSelected(previous => e.target.checked ? [...previous, m.id] : previous.filter(id => id !== m.id))} /> Select for retry</label><button disabled={busy} onClick={() => void perform(() => window.master.retry([m.id]))}>Retry Minion</button></>}
          {(m.columnId || m.intent.desktopOnly) && !['done', 'waiting'].includes(m.status) && <button onClick={() => void perform(async () => { await window.master.takeover(m.id, m.status === 'manual'); if (m.status !== 'manual') await window.master.focus(m.id); })}>{m.status === 'manual' ? 'Resume automation' : m.intent.desktopOnly ? 'Take over this application' : 'Take over this tab'}</button>}
          {!!m.steps && <small>{m.steps} steps{m.attempts ? ` · attempt ${m.attempts}` : ''}</small>}
        </div>
        {!!m.evidence?.length && <div className="master-evidence"><strong>Captured evidence</strong>{m.evidence.map((evidence, i) => <article key={`${evidence.capturedAt}-${i}`}><strong>{evidence.label}</strong><p>{evidence.value}</p>{evidence.image && <ImagePreview src={evidence.image} label={evidence.label} />}<button disabled={evidence.url.startsWith('tabinet-desktop:')} onClick={() => void perform(() => window.master.open(evidence.url))}>{evidence.url} <ArrowUpRight size={11} /></button><time dateTime={evidence.capturedAt}>{savedDate(evidence.capturedAt)}</time></article>)}</div>}
        {!!m.visited.length && <details className="master-sources"><summary>Pages visited ({m.visited.length})</summary>{m.visited.map(url => <button key={url} onClick={() => void perform(() => window.master.open(url))}>{url}</button>)}</details>}
      </details>)}
    </div>}
    {!!state.previousFindings?.length && <details className="master-sources"><summary>Earlier findings retained ({state.previousFindings.length})</summary>{state.previousFindings.map(minion=><article key={minion.id} className="master-message"><strong>{minion.intent.title}</strong><p>{minion.result}</p></article>)}</details>}
    {state.minions.some(m=>m.evidence?.some(e=>e.image)) && <section className="master-media-results"><h3>Images from your tabs</h3>{state.minions.flatMap(m=>(m.evidence||[]).filter(e=>e.image).map(e=><figure key={`${m.id}-${e.capturedAt}`}><ImagePreview src={e.image!} label={e.label} /><figcaption>Minion {m.number} · {e.label}</figcaption></figure>)).slice(-12)}</section>}
    {state.summary && <section className="master-results"><h3>Master’s findings</h3><p>{state.summary}</p>{!busy&&<button className="master-text-button" onClick={()=>void perform(()=>window.master.replayGoal(state.id))}>Run this approach again</button>}</section>}
    {(state.summary || state.minions.some(m => !!m.result || !!m.evidence?.length)) && <div className="master-exports"><span>Export this goal</span>{(['markdown', 'csv', 'json'] as const).map(format => <button key={format} onClick={() => void exportResults(format)}>{format === 'markdown' ? 'Markdown' : format.toUpperCase()}</button>)}{exported && <small role="status">{exported}</small>}</div>}
    {(state.calls > 0 || !!state.localReuses) && <details className="master-usage"><summary>How the work was done</summary><p>{state.calls} AI requests · {state.localReuses || 0} local workflow reuses · {state.sharedDecisions} shared steps</p>{state.usage && <p>{state.usage.inputTokens.toLocaleString()} input tokens · {state.usage.outputTokens.toLocaleString()} output tokens · {state.usage.cachedInputTokens.toLocaleString()} cached input tokens</p>}{state.estimatedCost !== undefined && <p>Estimated text API cost: ${state.estimatedCost.toFixed(4)} · based on your token rates; image/speech charges are additional.</p>}</details>}
    <div ref={end} />
  </>;
  return <>
    <section ref={layout.ref} style={layout.style} id="master-assistant" hidden={!visible} className={`master-dock ${expanded ? 'expanded' : ''}`} aria-label="Master assistant" aria-busy={busy}>
      <div className="master-window-tools"><button className="master-drag-handle" aria-label="Move Master" title="Drag to move Master. Arrow keys move; Home resets." onPointerDown={e => layout.start(e, 'move')} {...layout.pointerHandlers} onKeyDown={e => { const direction = ({ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]} as Record<string,number[]>)[e.key]; if (direction) { e.preventDefault();layout.nudge(direction[0]*(e.shiftKey?40:10),direction[1]*(e.shiftKey?40:10)); } if(e.key==='Home'){e.preventDefault();layout.reset();} }}><GripHorizontal size={16} /><span>Drag to move</span></button><button aria-label={sounds ? 'Mute alert sounds' : 'Enable alert sounds'} title={sounds ? 'Mute alert sounds' : 'Enable alert sounds'} onClick={() => { saveSound(!sounds); setSounds(!sounds); if (!sounds) void playAlert(); }}>{sounds ? <Volume2 size={14} /> : <VolumeX size={14} />}</button><button aria-label="Reset Master position and size" title="Reset position and size" onClick={layout.reset}><RotateCcw size={13} /></button></div>
      <header className="master-dock-header"><button className="master-heading" onClick={() => setExpanded(!expanded)} aria-expanded={expanded}><MasterMark busy={busy} /><span><strong>Master</strong><small aria-live="polite">{state.activity}</small></span></button><div className="master-dock-controls">{!!state.minions.length && <span className="master-count">{done}/{state.minions.length}</span>}{working && <button title={state.stage === 'paused' ? 'Resume Minions' : 'Pause Minions'} aria-label={state.stage === 'paused' ? 'Resume Minions' : 'Pause Minions'} onClick={() => void perform(() => window.master.control(state.stage === 'paused' ? 'resume' : 'pause'))}>{state.stage === 'paused' ? <Play size={16} /> : <Pause size={16} />}</button>}{stoppable && <button title="Stop Minions" aria-label="Stop Minions" onClick={() => void perform(() => window.master.control('stop'))}><Square size={14} /></button>}<button aria-label="Open conversation" title="Open conversation" onClick={() => setConversation(true)}><Maximize2 size={15} /></button><button aria-label="Goal limits and privacy" title="Goal limits and privacy" onClick={() => setPreferences(true)}><Settings2 size={16} /></button><button aria-label={expanded ? 'Collapse Master' : 'Expand Master'} onClick={() => setExpanded(!expanded)}>{expanded ? <ChevronDown size={18} /> : <ChevronUp size={18} />}</button><button aria-label="Hide Master" title="Hide Master (Esc)" onClick={hide}><X size={18} /></button></div></header>
      <div className="master-goals"><label>Goal<select aria-label="Switch goal" value={state.id} disabled={sending} onChange={e => { void perform(() => window.master.selectGoal(e.target.value)); }}>{!state.goals?.some(goal => goal.id === state.id) && <option value={state.id}>{state.plan?.title || 'Current goal'}</option>}{state.goals?.map(goal => <option key={goal.id} value={goal.id}>{goal.title} · {goal.stage}</option>)}</select></label><button disabled={sending} onClick={() => { setSending(true);setExpanded(true);void perform(()=>window.master.newGoal('')).finally(()=>setSending(false)); }}><Plus size={13} /> New goal</button><button onClick={() => onOpen('viewHistory')}>History</button><button onClick={() => setConnection(true)}>Choose AI</button></div>
      {expanded && !conversation && <div className="master-stream">{stream}</div>}
      {!expanded && (state.streaming || latest) && <button className="master-preview" onClick={() => setExpanded(true)}>{state.streaming || latest?.text}</button>}
      {!conversation && permission}
      {(error || state.error) && <p className="master-error" role="alert">{error || state.error}</p>}
      {!conversation && composer}
      <div className="master-footnote"><span>{busy ? 'Working in your tabs' : 'Shift + Enter for a new line'}</span><span>Your text draft is saved on this PC.</span></div>
      {expanded && <button className="master-resize-handle" aria-label="Resize Master" title="Drag to resize Master" onPointerDown={e => layout.start(e, 'resize')} {...layout.pointerHandlers} onKeyDown={e=>{const direction=({ArrowLeft:[-20,0],ArrowRight:[20,0],ArrowUp:[0,-20],ArrowDown:[0,20]} as Record<string,number[]>)[e.key];if(direction){e.preventDefault();layout.resize(direction[0],direction[1]);}}}><ExpandGrip /></button>}
    </section>
    <Dialog open={conversation} onOpenChange={setConversation}><DialogContent className="master-conversation"><DialogTitle className="master-dialog-title"><MasterMark busy={busy} /> A conversation with Master</DialogTitle><DialogDescription>Your goal, approach, and Minions’ findings.</DialogDescription><div className="master-conversation-stream">{stream}</div>{permission}{conversation && composer}<button className="master-primary" onClick={() => { setConversation(false); setExpanded(true); input.current?.focus(); }}>Back to your tabs</button></DialogContent></Dialog>
    <Connection open={connection} close={() => setConnection(false)} />
    <GoalSettings open={preferences} close={() => setPreferences(false)} />
  </>;
}

function ExpandGrip() { return <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true"><path d="M4 12L12 4M8 12L12 8" stroke="currentColor" strokeWidth="1.5" /></svg>; }

function PlanEditor({ plan, onStart }: { plan: MasterPlan; onStart: () => void }) {
  const { state, perform } = useMaster();
  const [draft, setDraft] = useState(() => readPlanDraft(state.id, plan));
  const source = useRef(JSON.stringify(plan));
  const [tabs, setTabs] = useState<{ id: string; title: string; url: string }[]>([]);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [issue, setIssue] = useState('');
  useEffect(() => { if (source.current !== JSON.stringify(plan)) { source.current = JSON.stringify(plan); setDraft(plan); setSaved(false); } }, [plan]);
  useEffect(() => { void window.master.tabs().then(setTabs).catch(() => setIssue('Existing tabs could not load. You can still create new tabs.')); }, [state.id]);
  function update(next: MasterPlan) {
    setDraft(next); setSaved(false); setIssue('');
    try { localStorage.setItem(`tabinet.master.plan.${state.id}`, JSON.stringify({ source: source.current, draft: next })); } catch { /* The approach remains editable if storage is unavailable. */ }
  }
  function change(index: number, patch: Partial<Intent>) { update({ ...draft, intents: draft.intents.map((intent, i) => i === index ? { ...intent, ...patch } : intent) }); }
  function reorder(order: number[]) {
    const positions = new Map(order.map((oldIndex, newIndex) => [oldIndex + 1, newIndex + 1]));
    update({ ...draft, intents: order.map(oldIndex => ({ ...draft.intents[oldIndex], dependsOn: (draft.intents[oldIndex].dependsOn || []).flatMap(number => positions.has(number) ? [positions.get(number)!] : []) })) });
  }
  function move(index: number, offset: number) { const order = draft.intents.map((_, i) => i); [order[index], order[index + offset]] = [order[index + offset], order[index]]; reorder(order); }
  function validate() {
    if (!draft.title.trim() || !draft.explanation.trim() || !draft.intents.length) return 'Add a title, approach, and at least one assignment.';
    for (const intent of draft.intents) {
      if (!intent.title.trim() || !intent.instruction.trim()) return 'Each assignment needs a title and instructions.';
      try { if (!intent.workspaceOnly && !intent.desktopOnly && !['http:', 'https:'].includes(new URL(intent.url).protocol) && !plan.intents.some(original => original.url === intent.url && original.url.startsWith('tabinet-example://catalog/'))) return 'Use an http or https starting address for each assignment.'; } catch { return 'Give each assignment a full starting address, such as https://example.com.'; }
    }
    const visiting = new Set<number>(), visited = new Set<number>();
    const cycle = (index: number): boolean => {
      if (visiting.has(index)) return true;
      if (visited.has(index)) return false;
      visiting.add(index);
      if ((draft.intents[index].dependsOn || []).some(number => number < 1 || number > draft.intents.length || cycle(number - 1))) return true;
      visiting.delete(index); visited.add(index); return false;
    };
    if (draft.intents.some((_, i) => cycle(i))) return 'Dependencies form a loop. Remove a dependency so each assignment can begin.';
    return '';
  }
  async function save(start: boolean) {
    const problem = validate(); if (problem) { setIssue(problem); return; }
    setSaving(true);
    await perform(async () => { await window.master.updatePlan(draft); setSaved(true); if (start) { await window.master.start(); onStart(); } });
    setSaving(false);
  }
  return <section className="master-plan master-plan-editor"><span>Master’s approach · edit before starting</span><label>Goal title<input value={draft.title} onChange={e => update({ ...draft, title: e.target.value })} /></label><label>Approach<textarea rows={3} value={draft.explanation} onChange={e => update({ ...draft, explanation: e.target.value })} /></label><div className="master-edit-intents">{draft.intents.map((intent, i) => <fieldset key={i}><legend>Minion {i + 1}</legend><div className="master-intent-tools"><button disabled={!i} aria-label={`Move Minion ${i + 1} up`} onClick={() => move(i, -1)}><ArrowUp size={14} /></button><button disabled={i === draft.intents.length - 1} aria-label={`Move Minion ${i + 1} down`} onClick={() => move(i, 1)}><ArrowDown size={14} /></button><button aria-label={`Remove Minion ${i + 1}`} onClick={() => reorder(draft.intents.map((_, index) => index).filter(index => index !== i))}><Trash2 size={14} /></button></div><label>Assignment<input value={intent.title} onChange={e => change(i, { title: e.target.value })} /></label><label>Instructions<textarea rows={2} value={intent.instruction} onChange={e => change(i, { instruction: e.target.value })} /></label><label className="master-check"><input type="checkbox" checked={intent.readOnly || false} onChange={e=>change(i,{readOnly:e.target.checked})} /> Read facts only; do not change the site</label><label className="master-check"><input type="checkbox" checked={intent.workspaceOnly || false} onChange={e=>change(i,{workspaceOnly:e.target.checked,desktopOnly:false,url:e.target.checked?'tabinet-workspace://local':'https://',tabId:undefined})} /> Work only in Tabinet (columns, tabs or Kanban)</label><label className="master-check"><input type="checkbox" checked={intent.desktopOnly || false} onChange={e=>change(i,{desktopOnly:e.target.checked,workspaceOnly:false,url:e.target.checked?'tabinet-desktop://selected':'https://',tabId:undefined})} /> Work in my selected Windows application</label>{intent.desktopOnly && <p>Choose its window in Goal limits &amp; privacy before starting. Changes follow your selected approval mode.</p>}{!intent.workspaceOnly && !intent.desktopOnly && <><label>Starting address<input type={intent.workspaceOnly?"text":"url"} disabled={intent.workspaceOnly} value={intent.url} onChange={e => change(i, { url: e.target.value })} /></label><div className="master-form-pair"><label>View<select disabled={intent.workspaceOnly} value={intent.view} onChange={e => change(i, { view: e.target.value as Intent['view'] })}>{['desktop', 'laptop', 'tablet', 'mobile'].map(view => <option key={view}>{view}</option>)}</select></label><label>Copy browser tab into Space<select disabled={intent.workspaceOnly} value={intent.tabId || ''} onChange={e => { const tab = tabs.find(t => t.id === e.target.value); change(i, { tabId: tab?.id, ...(tab ? { url: tab.url } : {}) }); }}><option value="">Create a new Space tab</option>{intent.tabId && !tabs.some(tab => tab.id === intent.tabId) && <option value={intent.tabId}>Previously selected tab</option>}{tabs.map(tab => <option key={tab.id} value={tab.id}>{tab.title || tab.url}</option>)}</select></label></div></>}{draft.intents.length > 1 && <div className="master-dependencies"><span>Wait for</span>{draft.intents.map((other, index) => index !== i && <label key={index} className="master-check"><input type="checkbox" checked={intent.dependsOn?.includes(index + 1) || false} onChange={e => change(i, { dependsOn: e.target.checked ? [...(intent.dependsOn || []), index + 1] : intent.dependsOn?.filter(number => number !== index + 1) })} /> {index + 1}: {other.title || 'Untitled assignment'}</label>)}</div>}</fieldset>)}</div><button className="master-text-button" onClick={() => update({ ...draft, intents: [...draft.intents, { title: '', instruction: '', url: 'https://', view: 'desktop', dependsOn: [] }] })}><Plus size={13} /> Add assignment</button><label className="master-check"><input type="checkbox" checked={draft.createBoard} onChange={e => update({ ...draft, createBoard: e.target.checked })} /> Add findings to my board</label>{issue && <p role="alert" className="master-error">{issue}</p>}<footer><small>{draft.intents.length} Minions{saved ? ' · approach saved' : ''}</small><div className="master-worker-actions"><button disabled={saving} onClick={() => void save(false)}>Save approach</button><button className="master-primary" disabled={saving} onClick={() => void save(true)}><Play size={14} />{saving ? 'Saving…' : 'Save & go ahead'}</button></div></footer></section>;
}

function GoalSettings({ open, close }: { open: boolean; close: () => void }) {
  const { state, error, perform } = useMaster();
  const [limits, setLimits] = useState<RunLimits>();
  const [policy, setPolicy] = useState<BrowserPolicy>();
  const [desktopWindows, setDesktopWindows] = useState<{id:string;title:string;application:string}[]>([]);
  const [desktopError, setDesktopError] = useState('');
  async function refreshDesktop() { setDesktopError(''); try { setDesktopWindows(await window.master.desktopWindows()); } catch(error) { setDesktopError(error instanceof Error ? error.message : 'Desktop windows could not load.'); } }
  const [saving, setSaving] = useState(false);
  const canEdit = ['idle', 'approval', 'clarifying', 'finished', 'attention', 'stopped'].includes(state.stage);
  useEffect(() => { if (open) { setLimits(state.limits); setPolicy(state.policy); } }, [open, state.id, state.limits, state.policy]);
  const fields: [keyof RunLimits, string][] = [['maxCalls', 'AI requests for this goal'], ['maxSteps', 'Actions per Minion'], ['maxMinutes', 'Minutes'], ['maxTokens', 'Total tokens'], ['maxCost', 'Estimated cost ceiling ($)'], ['inputCostPerMillion', 'Input cost per million tokens ($)'], ['outputCostPerMillion', 'Output cost per million tokens ($)']];
  async function save(event: FormEvent) { event.preventDefault(); if (!limits || !policy || !canEdit) return; setSaving(true); await perform(async () => { await window.master.configure(limits, policy); close(); }); setSaving(false); }
  return <Dialog open={open} onOpenChange={value => { if (!value) close(); }}><DialogContent className="master-connection master-goal-settings"><DialogTitle>Goal limits & privacy</DialogTitle><DialogDescription>Work is unlimited unless you choose a limit.</DialogDescription>{limits && policy ? <form onSubmit={save}><fieldset disabled={!canEdit || saving}><legend>Work limits</legend><p className="master-connection-note">All work limits start at Unlimited. Leave a limit empty to keep it unlimited, or enter your own value. An AI request is one call to your model to plan, guide Minions, or write an answer. One request can guide several Minions. An action is one browser step, such as clicking, typing, scrolling, or reading; the action limit applies separately to each Minion.</p><div className="master-settings-grid">{fields.map(([name, label]) => <label key={name}>{label}<input type="number" min={0} step={name.includes('Cost') || name === 'maxMinutes' ? 'any' : 1} placeholder={name.endsWith('PerMillion') ? '0' : 'Unlimited'} value={limits[name] === 0 && !name.endsWith('PerMillion') ? '' : limits[name]} onChange={e => setLimits({ ...limits, [name]: Number(e.target.value) })} /></label>)}</div><p className="master-connection-note">Cost uses the rates you enter here. It is an estimate, not your provider’s bill. Every empty limit is unlimited, including cost. Pause and Stop remain available while Minions work.</p><label>Allowed sites · one domain per line<textarea rows={3} placeholder="Leave empty to allow any site" value={policy.allowedSites.join('\n')} onChange={e => setPolicy({ ...policy, allowedSites: e.target.value.split('\n') })} /></label><label>Blocked sites · one domain per line<textarea rows={3} placeholder="example.com" value={policy.blockedSites.join('\n')} onChange={e => setPolicy({ ...policy, blockedSites: e.target.value.split('\n') })} /></label><label className="master-check"><input type="checkbox" checked={policy.allowVisual} onChange={e => setPolicy({ ...policy, allowVisual: e.target.checked })} /> Allow screenshots and visual interactions</label><label className="master-check"><input type="checkbox" checked={policy.shareSession || false} onChange={e=>setPolicy({...policy,shareSession:e.target.checked})} /> Copy sign-in cookies to new Minion Spaces</label><p className="master-connection-note">Each Minion has its own tabs and browser storage. This option copies cookies for its starting site once; your active tabs and local storage remain untouched. Some sign-ins still need manual completion. Account-side changes can affect the same account.</p><label>Windows application<select aria-label="Allow one desktop application" value={policy.desktopWindow || ''} onChange={e=>{const selected=desktopWindows.find(w=>w.id===e.target.value);setPolicy({...policy,desktopWindow:selected?.id,desktopTitle:selected?.title});}}><option value="">No desktop application access</option>{policy.desktopWindow&&!desktopWindows.some(w=>w.id===policy.desktopWindow)&&<option value={policy.desktopWindow}>{policy.desktopTitle || 'Selected window'}</option>}{desktopWindows.map(w=><option key={w.id} value={w.id}>{w.title} ({w.application})</option>)}</select></label><button type="button" onClick={()=>void refreshDesktop()}>Refresh open applications</button>{desktopError&&<p role="alert" className="master-error">{desktopError}</p>}<p className="master-connection-note">Only the window you select can be operated. Accessible text and controls go to your AI. Password and edit values are excluded. Changes follow your selected approval mode. Unsupported controls need manual takeover; terminal windows are excluded. Restart and replay require selecting the window again.</p><p className="master-connection-note">Master sends page text and controls to your connected AI provider. When visual interactions are allowed, page screenshots may also be sent. Avoid opening sensitive content in tabs assigned to Minions.</p></fieldset>{!canEdit && <p role="status">Stop this goal before changing its limits or site permissions.</p>}{error && <p className="master-error" role="alert">{error}</p>}<button className="master-primary" disabled={saving || !canEdit}>{saving ? 'Saving…' : 'Save goal settings'}</button></form> : <p>Goal settings are loading…</p>}</DialogContent></Dialog>;
}

function Connection({ open, close }: { open: boolean; close: () => void }) {
  const { perform } = useMaster();
  const [settings, setSettings] = useState<Settings>();
  const [key, setKey] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [models, setModels] = useState<ModelOption[]>([]);
  const [loading, setLoading] = useState(false);
  const [catalogError, setCatalogError] = useState('');
  const provider = settings?.provider, baseUrl = settings?.baseUrl;
  useEffect(() => { if (open) { setError(''); setKey(''); window.missions.settings().then(s => setSettings({ ...s, provider: s.provider === 'none' && s.codexAvailable ? 'codex' : s.provider })).catch(e => setError(String(e))); } }, [open]);
  useEffect(() => {
    if (!open || !provider || provider === 'none') return;
    let active = true; setLoading(true); setModels([]); setCatalogError('');
    window.master.models(provider, baseUrl).then(result => {
      if (!active) return;
      setModels(result.models);
      if (result.current) setSettings(previous => previous && !previous.model ? { ...previous, model: result.current } : previous);
      if (!result.models.length) setCatalogError('No model list was returned. Enter the exact identifier supplied by your provider.');
    }).catch(() => { if (active) setCatalogError('Model list unavailable. You can still enter an exact model identifier. For a new API connection, save your key first.'); }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [open, provider, baseUrl]);
  async function save(e: FormEvent) {
    e.preventDefault(); if (!settings) return; setSaving(true); setError('');
    try { await window.missions.saveSettings({ ...settings, ...(key ? { apiKey: key } : {}) }); await perform(() => window.master.state()); close(); }
    catch (e) { setError(e instanceof Error ? e.message : 'Could not connect.'); }
    finally { setSaving(false); }
  }
  return <Dialog open={open} onOpenChange={value => { if (!value) close(); }}><DialogContent className="master-connection"><DialogTitle>Choose your AI</DialogTitle><DialogDescription>Choose the provider and exact model Master and Leader use. Changes apply to the next AI request.</DialogDescription>{settings ? <form onSubmit={save} aria-busy={saving}>
    <label>Connection<select value={settings.provider} onChange={e => setSettings({ ...settings, provider: e.target.value as Settings['provider'], model: '' })}><option value="none">Choose an AI</option><option value="codex" disabled={!settings.codexAvailable}>My Codex subscription{settings.codexAvailable ? '' : ' · not found on this PC'}</option><option value="openai">OpenAI API</option><option value="anthropic">Claude API</option><option value="compatible">Another AI connection</option></select></label>
    {settings.provider === 'codex' ? <p className="master-connection-note">Uses your existing Codex sign-in. Models come from the local Codex catalog; availability depends on your account.</p> : settings.provider !== 'none' && <><label>API key<input type="password" autoComplete="off" placeholder={settings.hasApiKey ? 'Saved securely · leave blank to keep' : 'Paste your key here'} value={key} onChange={e => setKey(e.target.value)} /></label>{settings.provider === 'compatible' && <label>Connection address<input required type="url" value={settings.baseUrl} onChange={e => setSettings({ ...settings, baseUrl: e.target.value })} /></label>}</>}
    {settings.provider !== 'none' && <><label>Model / version<input required={settings.provider !== 'codex'} list="master-model-options" placeholder={loading ? 'Loading available models…' : 'Enter or choose a model identifier'} value={settings.model} onChange={e => setSettings({ ...settings, model: e.target.value })} /><datalist id="master-model-options">{models.map(model => <option key={model.id} value={model.id}>{model.name}</option>)}</datalist></label>{loading && <p className="master-thinking" role="status"><Loader2 size={15} className="master-spin" />Finding available models…</p>}{!!models.length && <label>Available models<select aria-label="Available AI models" value={models.some(model => model.id === settings.model) ? settings.model : ''} onChange={e => { if (e.target.value) setSettings({ ...settings, model: e.target.value }); }}><option value="">Choose a model or type one above</option>{models.map(model => <option key={model.id} value={model.id}>{model.name} · {model.id}</option>)}</select></label>}{catalogError && <p className="master-connection-note" role="status">{catalogError}</p>}</>}
    <details><summary>More options</summary><label>Minions working at once<input type="number" required={settings.masterConcurrency !== null} disabled={settings.masterConcurrency === null} min={1} step={1} value={settings.masterConcurrency === null ? '' : settings.masterConcurrency ?? 100} onChange={e => setSettings({ ...settings, masterConcurrency: Number(e.target.value) })} /></label><label className="master-check"><input type="checkbox" checked={settings.masterConcurrency === null} onChange={e => setSettings({ ...settings, masterConcurrency: e.target.checked ? null : 100 })} /> No worker limit · let Master choose for the goal</label><p>100 is the default, not a maximum. Enter any positive worker limit, or remove it. Only work above your chosen limit waits; each Minion operates its own browser Space.</p></details>
    {error && <p className="master-error" role="alert">{error}</p>}<button className="master-primary" disabled={saving || settings.provider === 'none'}>{saving && <Loader2 size={15} className="master-spin" />}{saving ? 'Saving…' : 'Use this AI'}</button></form> : <p role="status"><Loader2 size={16} className="master-spin" />{error || 'Finding your AI connections…'}</p>}</DialogContent></Dialog>;
}

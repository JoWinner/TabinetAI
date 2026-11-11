import { ThemeToggle } from "./ThemeToggle";
import { CreateTabColumnBoardButton } from "./create-tcboard-button";
import KanbanModalButton from "./kanban-modal-button";
import { OptionsMenu } from "./options-menu";
import { useMaster } from "@/master/context";
import { MasterMark } from "@/master/MasterDock";
import { Globe2, History, LayoutGrid, Pause, Play, Square, X } from "lucide-react";
import { useExpandedTabs } from "@/contexts/expanded-tabs-context";
import useModal from "@/hooks/use-modal";

export function Navbar() {
  const { tabs, activeTabId, selectTab, closeTab } = useExpandedTabs();
  const { onOpen } = useModal();
  const tabbed = tabs.length > 0;
  const { visible, setVisible, setExpanded, state, error, perform } = useMaster();
  const busy = ['understanding', 'creating', 'working', 'summarizing'].includes(state.stage);
  const working = ['creating', 'working', 'paused'].includes(state.stage);
  const manual = state.minions.some(m => m.status === 'manual');
  const background = state.goals?.find(goal => goal.id !== state.id && ['approval','clarifying','attention'].includes(goal.stage));
  const needsReply = manual || !!state.approval || ['approval', 'clarifying', 'attention'].includes(state.stage) || !!error || !!state.error;
  const done = state.minions.filter(m => m.status === 'done').length;
  const latest = state.messages.filter(m => m.actor !== 'You').slice(-1)[0];
  const workers = state.minions.filter(m => ['opening', 'working', 'asking'].includes(m.status));
  let detail = state.connection;
  if (latest) detail = `${latest.actor}: ${latest.text}`;
  if (workers.length) detail = workers.map(m => `Minion ${m.number}: ${m.activity}`).join(' · ');
  if (state.streaming) detail = state.streaming;
  detail = error || state.error || state.approval?.description || detail;
  let reviewLabel = 'View issue';
  if (manual) reviewLabel = 'Your turn';
  if (state.stage === 'clarifying') reviewLabel = 'Reply';
  if (state.stage === 'approval') reviewLabel = 'Review approach';
  if (state.approval) reviewLabel = 'Review action';
  function openMaster() { setExpanded(true); setVisible(true); }
  return <nav className={`tabinet-navbar ${tabbed ? 'has-page-tabs' : ''} ${activeTabId ? 'page-expanded' : ''}`} aria-label="Tabinet">
    <button className="tabinet-logo" aria-label="Tabinet workspace" title="Tabinet workspace" onClick={() => selectTab(null)}><img src="tabinet-logo.svg" alt="Tabinet" width={38} height={38} /></button>
    {tabbed && <div className="expanded-header-tabs" role="tablist" aria-label="Browser workspace and expanded pages" onKeyDown={event => {
      if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
      const buttons = Array.from(event.currentTarget.querySelectorAll<HTMLButtonElement>('[role="tab"]'));
      const current = buttons.indexOf(document.activeElement as HTMLButtonElement);
      if (current < 0) return;
      event.preventDefault();
      let next = current + (event.key === 'ArrowLeft' ? -1 : 1);
      if (event.key === 'Home') next = 0;
      if (event.key === 'End') next = buttons.length - 1;
      const button = buttons[(next + buttons.length) % buttons.length];
      button.focus(); button.click();
    }}>
      <button role="tab" aria-selected={!activeTabId} aria-controls="browser-workspace" aria-label="Show workspace" className={`workspace-header-tab ${!activeTabId ? 'is-active' : ''}`} onClick={() => selectTab(null)}><LayoutGrid size={17} /><span>Workspace</span></button>
      {tabs.map(tab => <div key={tab.id} className={`expanded-page-tab ${activeTabId === tab.id ? 'is-active' : ''}`} data-expanded-tab={tab.id}>
        <button className="expanded-page-select" role="tab" aria-selected={activeTabId === tab.id} aria-controls={`browser-${tab.id}`} title={tab.url || tab.title} onClick={() => selectTab(tab.id)}><Globe2 size={16} /><span>{tab.title}</span></button>
        <button className="expanded-page-close" aria-label={`Close expanded ${tab.title}`} title="Return this tab to Workspace" onClick={() => closeTab(tab.id)}><X size={15} /></button>
      </div>)}
    </div>}
    <div className={`master-toolbar ${needsReply ? 'needs-reply' : ''} ${tabbed ? 'tabbed-master-toolbar' : ''}`}>
      <button id="master-toggle" className="tabinet-master-toggle" onClick={() => visible ? setVisible(false) : openMaster()} aria-controls="master-assistant" aria-expanded={visible} aria-label={visible ? 'Hide Master' : 'Show Master'} title={tabbed ? `Master · ${state.activity}` : undefined}><MasterMark busy={busy} />{!tabbed && ' Master'}</button>
      <button className="master-toolbar-status" onClick={openMaster} title={`${state.activity}\n${detail}`} aria-label="Open Master activity">
        <span className="master-toolbar-summary" role="status"><strong>{state.activity}</strong>{!!state.minions.length && <span className="master-toolbar-count">{done}/{state.minions.length} finished</span>}</span>
        <span className="master-toolbar-detail">{detail}</span>
      </button>
      {needsReply && <button className="master-toolbar-review" onClick={openMaster}>{reviewLabel}</button>}
      {background && <button className="master-toolbar-review" title={background.title} onClick={() => { openMaster(); void perform(() => window.master.selectGoal(background.id)); }}>Other goal needs you</button>}
      {working && <button className="tabinet-icon-button" aria-label={state.stage === 'paused' ? 'Resume Minions' : 'Pause Minions'} title={state.stage === 'paused' ? 'Resume Minions' : 'Pause Minions'} onClick={() => void perform(() => window.master.control(state.stage === 'paused' ? 'resume' : 'pause'))}>{state.stage === 'paused' ? <Play size={15} /> : <Pause size={15} />}</button>}
      {(working || busy) && <button className="tabinet-icon-button" aria-label="Stop Minions" title="Stop Minions" onClick={() => void perform(() => window.master.control('stop'))}><Square size={14} /></button>}
    </div>
    <div className="tabinet-nav-actions">
      <button className="tabinet-icon-button" aria-label="Open History" title="History" onClick={() => onOpen('viewHistory')}><History size={19} /></button>
      <KanbanModalButton /><OptionsMenu />{!activeTabId && <><CreateTabColumnBoardButton /><ThemeToggle /></>}
    </div>
  </nav>;
}

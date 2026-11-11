import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import type { MasterState } from './types';
import { publishMinions } from './tab-store';
import { playAlert, unlockSound } from './sound';

const initial: MasterState = { id: '', stage: 'idle', messages: [], minions: [], activity: 'Tell Master what you’d like to do.', calls: 0, sharedDecisions: 0, connection: 'Connecting…' };
const Context = createContext<{ state: MasterState; visible: boolean; setVisible: (open: boolean) => void; expanded: boolean; setExpanded: (open: boolean) => void; error: string; perform: (work: () => Promise<unknown>) => Promise<void> } | null>(null);

export function MasterProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState(initial);
  const [visible, setVisible] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [error, setError] = useState('');
  const lastAlert = useRef<{ id: string; stage: string; approval?: string; manual: string }>({ id: '', stage: '', manual: '' });
  const backgroundStages = useRef(new Map<string, string>());
  useEffect(() => {
    const unlock = () => { void unlockSound(); };
    window.addEventListener('pointerdown', unlock, { once: true });window.addEventListener('keydown', unlock, { once: true });
    return () => { window.removeEventListener('pointerdown', unlock);window.removeEventListener('keydown', unlock); };
  }, []);
  useEffect(() => {
    const previous = lastAlert.current, manual = state.minions.filter(m=>m.status==='manual').map(m=>m.id).join(',');
    if (previous.id === state.id && previous.stage) {
      if (state.stage === 'finished' && previous.stage !== 'finished') void playAlert('finished');
      else if ((state.approval && state.approval.id !== previous.approval) || (state.stage === 'attention' && previous.stage !== 'attention') || (state.stage === 'clarifying' && previous.stage !== 'clarifying') || (manual && manual !== previous.manual)) void playAlert();
    }
    lastAlert.current = { id: state.id, stage: state.stage, approval: state.approval?.id, manual };
  }, [state.id, state.stage, state.approval, state.minions]);
  useEffect(() => {
    let notification: 'attention' | 'finished' | undefined;
    for (const goal of state.goals || []) {
      const previous = backgroundStages.current.get(goal.id);
      if (goal.id !== state.id && previous && previous !== goal.stage) {
        if (['attention', 'approval', 'clarifying'].includes(goal.stage)) notification = 'attention';
        else if (goal.stage === 'finished' && !notification) notification = 'finished';
      }
    }
    backgroundStages.current = new Map((state.goals || []).map(goal => [goal.id, goal.stage]));
    if (notification) void playAlert(notification);
  }, [state.goals, state.id]);
  useEffect(() => {
    const unsubscribe = window.master.onState(patch => {
      if (patch.minions) publishMinions(patch.minions);
      setState(previous => ({ ...(patch.id && patch.id !== previous.id ? initial : previous), ...patch }));
    });
    const unsubscribeMinions = window.master.onMinions(minions => {
      publishMinions(minions);
      const changed = new Map(minions.map(m => [m.id, m]));
      setState(previous => ({ ...previous, minions: previous.minions.map(m => changed.get(m.id) ?? m) }));
    });
    window.master.state().then(value => { publishMinions(value.minions); setState(value); }).catch(e => setError(String(e)));
    return () => { unsubscribe(); unsubscribeMinions(); };
  }, []);
  useEffect(() => { setError(''); }, [state.id]);
  async function perform(work: () => Promise<unknown>) {
    setError('');
    try { await work(); } catch (e) { setError(e instanceof Error ? e.message.replace(/^Error invoking remote method '[^']+': Error: /, '') : 'Please try again.'); }
  }
  return <Context.Provider value={{ state, visible, setVisible, expanded, setExpanded, error, perform }}>{children}</Context.Provider>;
}

// eslint-disable-next-line react-refresh/only-export-components
export function useMaster() { const value = useContext(Context); if (!value) throw Error('Master is unavailable.'); return value; }

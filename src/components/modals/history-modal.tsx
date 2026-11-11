import { useEffect, useMemo, useState } from 'react';
import { History, Loader2, Trash2 } from 'lucide-react';
import useModal from '@/hooks/use-modal';
import Modal from '@/components/ui/modal';
import { AlertModal } from './alert-modal';
import { useToast } from '@/components/ui/use-toast';
import { clearAllHistory, clearCache, deleteHistoryUrl, getHistory } from '@/data/IPCMessages';
import { useMaster } from '@/master/context';
import type { GoalSummary } from '@/master/types';
import { savedDate } from '@/master/date';

interface Entry { url: string; timestamp: string }
export function HistoryModal() {
  const { isOpen, onClose, type } = useModal();
  const { state, setVisible, setExpanded } = useMaster();
  const [entries, setEntries] = useState<Entry[]>([]), [query, setQuery] = useState('');
  const [goals, setGoals] = useState<GoalSummary[]>([]);
  const [tab, setTab] = useState<'goals' | 'visits'>('goals');
  const [limit, setLimit] = useState(100), [loading, setLoading] = useState(false), [confirm, setConfirm] = useState(false);
  const [deleting, setDeleting] = useState<GoalSummary | null>(null);
  const [deletingBusy, setDeletingBusy] = useState(false);
  const { toast } = useToast();
  useEffect(() => {
    if (!isOpen || type !== 'viewHistory') return;
    let cancelled = false; setLoading(true); setQuery(''); setLimit(100);
    void Promise.allSettled([getHistory(), window.master.history()]).then(([visits, goalHistory]) => {
      if (cancelled) return;
      if (visits.status === 'fulfilled') setEntries([...(visits.value as Entry[])].reverse());
      if (goalHistory.status === 'fulfilled') setGoals(goalHistory.value);
      if (visits.status === 'rejected' || goalHistory.status === 'rejected') toast({ title: 'Some history couldn’t open', description: 'Try opening History again.' });
      setLoading(false);
    });
    return () => { cancelled = true; };
  }, [isOpen, type, toast]);
  useEffect(() => { if (state.goals) setGoals(state.goals); }, [state.goals]);
  const filtered = useMemo(() => entries.filter(entry => entry.url.toLowerCase().includes(query.toLowerCase())), [entries, query]);
  const filteredGoals = useMemo(() => goals.filter(goal => `${goal.title} ${goal.preview} ${goal.stage}`.toLowerCase().includes(query.toLowerCase())), [goals, query]);
  async function open(url: string) { try { await window.master.open(url); onClose(); } catch { toast({ title: 'This page couldn’t open', description: 'Try entering its address in a tab.' }); } }
  async function openGoal(id: string) { try { await window.master.selectGoal(id); setExpanded(true); setVisible(true); onClose(); } catch { toast({ title: 'This goal couldn’t open', description: 'Try opening it again.' }); } }
  async function remove(url: string) { try { await deleteHistoryUrl(url); setEntries(previous => previous.filter(entry => entry.url !== url)); } catch { toast({ title: 'Visit could not be removed' }); } }
  async function clear() { try { await clearAllHistory(); setEntries([]); setConfirm(false); } catch { toast({ title: 'Browsing history could not be cleared' }); } }
  async function deleteGoal() { if (!deleting) return; setDeletingBusy(true); try { await window.master.deleteGoal(deleting.id); setGoals(previous => previous.filter(goal => goal.id !== deleting.id)); setDeleting(null); } catch (error) { toast({ title: 'Goal could not be removed', description: error instanceof Error ? error.message : 'Stop active work and try again.' }); } finally { setDeletingBusy(false); } }
  async function cleanCache() { try { await clearCache(); toast({ title: 'Cached files cleared', description: 'Tabinet will fetch fresh copies when you next open a site.' }); } catch { toast({ title: 'Cached files could not be cleared' }); } }
  if (!isOpen || type !== 'viewHistory') return null;
  return <><Modal open={true} onClose={onClose} title="History"><section className="tabinet-history"><div className="tabinet-history-heading"><History size={21} /><h2>History</h2></div><div className="tabinet-history-tabs" aria-label="History type"><button aria-pressed={tab === 'goals'} onClick={() => { setTab('goals'); setQuery(''); setLimit(100); }}>Goals</button><button aria-pressed={tab === 'visits'} onClick={() => { setTab('visits'); setQuery(''); setLimit(100); }}>Website visits</button></div><input className="tabinet-history-search" aria-label={tab === 'goals' ? 'Search goal history' : 'Search browsing history'} placeholder={tab === 'goals' ? 'Find a goal or finding…' : 'Find a website you visited…'} value={query} onChange={e => { setQuery(e.target.value); setLimit(100); }} /><div className="tabinet-history-list">{loading ? <p className="tabinet-history-empty"><Loader2 size={18} className="master-spin inline-block" /> Opening history…</p> : tab === 'goals' ? <>{filteredGoals.slice(0, limit).map(goal => <div className="tabinet-history-row" key={goal.id}><button onClick={() => void openGoal(goal.id)}><strong>{goal.title}</strong><small>{goal.stage} · {goal.done}/{goal.total} finished · {savedDate(goal.updatedAt)}</small><p>{goal.preview}</p></button><button aria-label={`Delete goal ${goal.title}`} title="Delete goal" onClick={() => setDeleting(goal)}><Trash2 size={14} /></button></div>)}{!filteredGoals.length && <p className="tabinet-history-empty">{query ? 'No matching goals.' : 'Your goals and findings will appear here.'}</p>}</> : <>{filtered.slice(0, limit).map((entry, index) => <div className="tabinet-history-row" key={`${entry.timestamp}-${index}`}><button onClick={() => void open(entry.url)} title={entry.url}><strong>{entry.url}</strong><small>{savedDate(entry.timestamp)}</small></button><button aria-label={`Remove ${entry.url} from history`} title="Remove from history" onClick={() => void remove(entry.url)}><Trash2 size={14} /></button></div>)}{!filtered.length && <p className="tabinet-history-empty">{query ? 'No matching websites.' : 'The websites you visit will appear here.'}</p>}</>}</div><footer className="tabinet-history-footer">{(tab === 'goals' ? filteredGoals.length : filtered.length) > limit && <button onClick={() => setLimit(value => value + 100)}>Show more</button>}{tab === 'goals' ? <span>Open a goal to review its full conversation, evidence, and exports.</span> : <><span>Up to 5,000 recent visits are kept on this PC.</span><button onClick={() => void cleanCache()}>Clear cached files</button><button onClick={() => setConfirm(true)} disabled={!entries.length}>Clear visits</button></>}</footer></section></Modal><AlertModal isOpen={confirm} onClose={() => setConfirm(false)} onConfirm={clear} loading={false} alertTitle="Clear browsing history?" alertDescription="Remove the browsing history saved in this Tabinet preview?" /><AlertModal isOpen={!!deleting} onClose={() => setDeleting(null)} onConfirm={deleteGoal} loading={deletingBusy} alertTitle="Delete this goal?" alertDescription={`Remove “${deleting?.title || ''}” and its saved conversation and findings from this PC?`} /></>;
}

import { useSyncExternalStore } from 'react';
import type { Minion } from './types';

const records = new Map<string, Minion>();
const listeners = new Map<string, Set<() => void>>();
export function publishMinions(minions: Minion[]) {
  for (const minion of minions) {
    if (!minion.columnId) continue;
    const before = records.get(minion.id);
    if (before && before.status === minion.status && before.activity === minion.activity && before.result === minion.result) continue;
    records.set(minion.columnId, minion);
    records.set(minion.id, minion);
    listeners.get(minion.columnId)?.forEach(notify => notify());
    listeners.get(minion.id)?.forEach(notify => notify());
  }
  if (records.size > 512) for (const [id, value] of records) {
    if (!listeners.has(id) && ['done', 'attention', 'stopped'].includes(value.status)) records.delete(id);
    if (records.size <= 512) break;
  }
}
export function useTabMinion(columnId: string, minionId?: string) {
  const key=minionId||columnId;
  return useSyncExternalStore(notify => {
    const group = listeners.get(key) ?? new Set();
    group.add(notify); listeners.set(key, group);
    return () => { group.delete(notify); if (!group.size) listeners.delete(key); };
  }, () => records.get(key));
}

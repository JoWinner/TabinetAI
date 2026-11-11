import { randomUUID } from 'node:crypto';
import type { ActionReceipt } from '../../src/master/types';

export class DesktopActionError extends Error {
  constructor(message: string, readonly mayHaveRun = false, public receipt?: ActionReceipt) { super(message); this.name = 'DesktopActionError'; }
}

export function desktopReceipt(action: string, window: string, selector: string, startedAt: string, delivery: ActionReceipt['delivery'], scope: ActionReceipt['verification']['scope'] = 'none', error?: string): ActionReceipt {
  return { id: randomUUID(), action, startedAt, finishedAt: new Date().toISOString(), target: { kind: 'desktop', url: `tabinet-desktop://window/${encodeURIComponent(window)}`, selector }, delivery, retry: delivery === 'not_delivered' ? 'safe' : 'unsafe', verification: { scope, applicationCommit: 'not_verified', ...(delivery === 'delivered_verified' ? { satisfied: true } : {}) }, ...(error ? { error } : {}) };
}

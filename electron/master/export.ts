import type { MasterState } from '../../src/master/types';

export function exportGoal(state: MasterState, format: 'json' | 'csv' | 'markdown'): string {
  const findings=[...(state.previousFindings??[]),...state.minions];
  if (format === 'json') return JSON.stringify({ version: 1, exportedAt: new Date().toISOString(), goal: state.plan, summary: state.summary, messages: state.messages, minions: state.minions, previousFindings:state.previousFindings, usage: state.usage }, null, 2);
  if (format === 'markdown') return [`# ${state.plan?.title || 'Tabinet findings'}`, state.plan?.explanation || '', state.summary || '', ...findings.map(m => {
    const execution=(m.receipts??[]).map(receipt=>`- ${receipt.finishedAt}: ${receipt.action} — ${receipt.delivery}; verification: ${receipt.verification.scope}; application outcome: ${receipt.verification.applicationCommit}; retry: ${receipt.retry}`).join('\n');
    const evidence=(m.evidence??[]).map(entry=>`### ${entry.label}\n\n${entry.url}\n\n${entry.value}`).join('\n\n');
    return `## Minion ${m.number}: ${m.intent.title}\n\nStatus: ${m.status}${m.status==='done'?'':' (incomplete)'}\n\n${m.result || m.activity}${evidence?'\n\nCaptured source evidence:\n\n'+evidence:''}\n\nSources:\n${[...new Set([...m.visited,...(m.evidence??[]).map(entry=>entry.url)])].map(url => `- ${url}`).join('\n')}${execution?'\n\nExecution evidence:\n'+execution:''}`;
  })].join('\n\n');
  const cell = (value: unknown) => { const text = String(value ?? ''); return `"${(/^[\s]*[=+@-]/.test(text) ? "'" + text : text).replace(/"/g, '""')}"`; };
  const rows: unknown[][] = [['Minion', 'Assignment', 'Status', 'Source', 'Captured at', 'Field', 'Value', 'Selector']];
  for (const m of findings) {
    if (m.evidence?.length) for (const e of m.evidence) rows.push([m.number, m.intent.title, m.status, e.url, e.capturedAt, e.label, e.value, e.selector]);
    else rows.push([m.number, m.intent.title, m.status, m.visited.at(-1) || m.intent.url, '', 'Result', m.result || m.activity, '']);
  }
  return rows.map(row => row.map(cell).join(',')).join('\r\n');
}

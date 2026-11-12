import { createHash } from 'node:crypto';
import type { CapabilityCheckpoint } from '../../src/master/types';

import type { LocalCsvOperation, LocalCsvPlan } from '../../src/creator/types';

export function buildLocalCsvPlan(checkpoint: CapabilityCheckpoint): LocalCsvPlan {
  const options = checkpoint.request.localCsv;
  if (!options || checkpoint.inputs.length < 2) throw new Error('The local CSV tool needs at least two completed CSV downloads.');
  const operations: LocalCsvOperation[] = [];
  if (options.normalizeHeaders) operations.push('normalize-headers');
  operations.push('combine-rows');
  if (options.deduplicateRows) operations.push('deduplicate-rows');
  const digest = createHash('sha256').update(JSON.stringify({
    version: 1, goal: checkpoint.goalId, revision: checkpoint.goalRevision, report: checkpoint.id,
    inputs: checkpoint.inputs, operations,
  })).digest('hex');
  return { version: 1, digest, operations };
}

function parseCsv(input: Buffer): string[][] {
  const text = new TextDecoder('utf-8', { fatal: true }).decode(input);
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let quoted = false;
  let closedQuote = false;
  const appendField = () => { row.push(field); field = ''; closedQuote = false; };
  const appendRow = () => { appendField(); rows.push(row); row = []; };
  for (let i = 0; i < text.length; i++) {
    const char = text[i];
    if (quoted) {
      if (char === '"' && text[i + 1] === '"') { field += '"'; i++; }
      else if (char === '"') { quoted = false; closedQuote = true; }
      else field += char;
    } else if (char === ',') {
      appendField();
    } else if (char === '\r' || char === '\n') {
      if (char === '\r' && text[i + 1] === '\n') i++;
      appendRow();
    } else if (char === '"' && !field && !closedQuote) {
      quoted = true;
    } else {
      if (closedQuote || char === '"') throw new Error('A CSV field contains an invalid quote.');
      field += char;
    }
  }
  if (quoted) throw new Error('A CSV file has an unclosed quote.');
  if (field || row.length || closedQuote) appendRow();
  return rows;
}

export function runLocalCsvPlan(plan: LocalCsvPlan, inputs: readonly Buffer[]) {
  if (plan.version !== 1 || inputs.length < 2) throw new Error('Invalid local CSV plan.');
  let header: string[] | undefined;
  const rows: string[][] = [];
  const seen = new Set<string>();
  let removedRows = 0;
  const normalize = plan.operations.includes('normalize-headers');
  const dedupe = plan.operations.includes('deduplicate-rows');
  for (const input of inputs) {
    const [columns, ...data] = parseCsv(input);
    const names = normalize ? columns?.map((column) => column.trim().toLowerCase().replace(/\s+/g, '_')) : columns;
    if (!names?.length || names.some((name) => !name.trim()) || new Set(names).size !== names.length
        || (header && (header.length !== names.length || header.some((name, i) => name !== names[i])))) {
      throw new Error('The CSV files must have the same uniquely named columns in the same order.');
    }
    header = names;
    for (const row of data) {
      if (row.length !== names.length) throw new Error('A CSV row has a different number of columns from its header.');
      if (dedupe) {
        const key = JSON.stringify(row);
        if (seen.has(key)) { removedRows++; continue; }
        seen.add(key);
      }
      rows.push(row);
    }
  }
  return { rows: [header!, ...rows], dataRows: rows.length, removedRows };
}

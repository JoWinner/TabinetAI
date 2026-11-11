import Store from 'electron-store';
import { executeTarget } from './page';
import type { WebContents } from 'electron';
import type { BrowserAction, PageObservation, SourceEvidence } from '../../src/master/types';

export type Capture = Extract<BrowserAction, { type: 'capture' }>;
interface Recipe { instruction: string; origin: string; route: string; shape: string; action: Capture; at: number }
export function pageShape(page: PageObservation): string {
  return JSON.stringify(page.facts.map(f => f.selector).sort());
}
function route(url: URL) { return url.pathname.split('/').slice(0, -1).join('/'); }

export class ReadRecipes {
  private store = new Store({ name: 'read-recipes-v3' });
  private entries = (this.store.get('entries', []) as Recipe[]).filter(r => Date.now() - r.at < 30 * 86400000).slice(-48);
  private timer?: ReturnType<typeof setTimeout>;
  hasCandidate(instruction: string, address: string) {
    const url = new URL(address);
    return this.entries.some(r => r.instruction === instruction && r.origin === url.origin && r.route === route(url));
  }
  find(instruction: string, page: PageObservation): Capture | undefined {
    if (page.completeness?.complete === false) return;
    const url = new URL(page.url), shape = pageShape(page);
    return this.entries.find(r => r.instruction === instruction && r.origin === url.origin && r.route === route(url) && r.shape === shape)?.action;
  }
  remember(instruction: string, page: PageObservation, action: Capture) {
    if (page.completeness?.complete === false) return;
    // Only stable, observed read targets are reusable. Tab-local control IDs
    // and arbitrary generated scripts never enter this library.
    if (action.fields.some(f => !page.facts.some(candidate => candidate.selector === f.selector) || (f.selector.includes('data-tabinet-node') || f.selector.startsWith('tabinet-target:')))) return;
    if (this.find(instruction, page)) return;
    const url = new URL(page.url);
    this.entries = [...this.entries, { instruction, origin: url.origin, route: route(url), shape: pageShape(page), action, at: Date.now() }].slice(-48);
    if (!this.timer) this.timer = setTimeout(() => { this.timer = undefined; this.store.set('entries', this.entries); }, 2000);
  }
  forget(instruction: string, page: PageObservation) {
    const url = new URL(page.url), shape = pageShape(page);
    this.entries = this.entries.filter(r => !(r.instruction === instruction && r.origin === url.origin && r.route === route(url) && r.shape === shape));
  }
  dispose() { if (this.timer) clearTimeout(this.timer); this.store.set('entries', this.entries); }
}

export function compactWorkers(pages: { minion: import('../../src/master/types').Minion; page: PageObservation }[], forceFull: Set<string>, last = new Map<string, string>()) {
  const representatives = new Map<string, string>();
  const abbreviated = new Set<string>();
  const workers = pages.map(({ minion: m, page }) => {
    const key = JSON.stringify([m.intent.instruction, new URL(page.url).origin, pageShape(page), page.controls.map(c => [c.tag, c.role, c.name, c.inputType])]);
    const representative = page.completeness?.complete !== false && m.intent.readOnly && !m.intent.workflow && !m.result && !m.downloads?.length && !forceFull.has(m.id) ? representatives.get(key) : undefined;
    if (representative) { abbreviated.add(m.id); return { id: m.id, intent: m.intent.instruction, url: page.url, title: page.title, completeness:page.completeness, receipts:m.receipts?.slice(-8), usesObservationFrom: representative }; }
    if (page.completeness?.complete !== false) representatives.set(key, m.id);
    const evidence=(m.evidence??[]).slice(-12).map(({url,capturedAt,label,value})=>({url,capturedAt,label,value:value.slice(0,1200)}));
    return { id: m.id, intent: m.intent.instruction, workflow:m.intent.workflow, inputs:m.intent.inputs, activity:m.activity, steps: m.steps, lastAction: last.get(m.id), captured: m.result, visited:m.visited, evidence, receipts:m.receipts?.slice(-8), browserProgress:m.browserProgress, downloads:m.downloads, uploads:m.uploads, verification:m.verification, page };
  });
  return { workers, abbreviated };
}

export async function capturePage(wc: WebContents, action: Capture): Promise<{ text: string; truncated: boolean; evidence: SourceEvidence[] }> {
  if (!action.fields.length) throw Error('Choose at least one observed field to capture.');
  let truncated = false;
  const shorten = (value: string, max: number) => { if (value.length <= max) return value; truncated = true; return value.slice(0, Math.max(0,max-14)) + ' [shortened]'; };
  const budget = Math.floor(4000/action.fields.length);
  const output: string[] = [];
  const evidence: SourceEvidence[] = [];
  for (const field of action.fields) {
    const result = await executeTarget<{ values: string[]; more: boolean; url: string }>(wc, field.selector, `
      const field=${JSON.stringify(field)};
      const nodes=[...rootFor(target.shadow).querySelectorAll(target.selector)].filter(e=>shown(e)||e.matches('meta[name="description"]'));
      if(!nodes.length||nodes.some(e=>e.matches('input,textarea,select,[contenteditable]')))throw Error('A field changed; Leader needs to inspect this page.');
      const values=nodes.slice(0,20).map(e=>field.attribute==='href'?e.href:field.attribute==='content'?e.getAttribute('content'):safeText(e)).map(v=>(v||'').trim()).filter(Boolean);
      if(!values.length)throw Error('A requested field is empty; Leader needs to inspect this page.');
      return {values,more:nodes.length>20,url:location.href};
    `);
    if (result.more) truncated = true;
    const value=shorten(result.values.join(' | '),budget)+(result.more?' [more matches]':'');
    evidence.push({url:result.url,capturedAt:new Date().toISOString(),label:field.label,value,selector:field.selector});
    output.push(field.label+': '+value);
  }
  const text=shorten(wc.getTitle(),160)+'\n'+shorten(wc.getURL(),2048)+'\n\n'+output.join('\n');
  return {text:truncated?text+'\n[Some content was shortened. Inspect the page before treating this result as complete.]':text,truncated,evidence};
}

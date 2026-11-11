import type { BrowserPolicy, RunLimits } from '../../src/master/types';

// Zero means the owner has not imposed a limit.
export const defaultLimits: RunLimits = { maxCalls: 0, maxSteps: 0, maxMinutes: 0, maxTokens: 0, maxCost: 0, inputCostPerMillion: 0, outputCostPerMillion: 0 };
export const defaultPolicy: BrowserPolicy = { allowedSites: [], blockedSites: [], allowVisual: false, approvalMode: 'auto' };

/** Explicit action risk, never a model-supplied permission decision. */
export function requiresApproval(mode: BrowserPolicy['approvalMode'], sensitive: boolean): boolean {
  return mode === 'full' ? false : mode === 'ask' ? true : sensitive;
}

export function validateLimits(raw: RunLimits): RunLimits {
  if(!raw||typeof raw!=='object')throw Error('Choose the goal limits.');
  const result = { ...defaultLimits };
  for (const key of Object.keys(defaultLimits) as (keyof RunLimits)[]) {
    const value = raw[key] ?? 0;
    if (!Number.isFinite(value) || value < 0) throw Error(`Invalid ${key} limit.`);
    if (['maxCalls', 'maxSteps', 'maxTokens'].includes(key) && !Number.isSafeInteger(value)) throw Error(`Use a whole number for ${key}.`);
    result[key] = value;
  }
  if (result.maxCost > 0 && !result.inputCostPerMillion && !result.outputCostPerMillion) throw Error('Enter your provider token prices to use a cost limit.');
  return result;
}

export function restoreLimits(raw:Partial<RunLimits>|undefined,version?:number):RunLimits{
  const result={...defaultLimits,...raw};
  if(version!==2){
    const formerDefaults={maxCalls:48,maxSteps:24,maxMinutes:30,maxTokens:200000};
    for(const key of Object.keys(formerDefaults) as (keyof typeof formerDefaults)[])if(result[key]===formerDefaults[key])result[key]=0;
  }
  return validateLimits(result);
}

export function validatePolicy(raw: BrowserPolicy): BrowserPolicy {
  function domains(values: string[]): string[] {
    if (!Array.isArray(values) || values.length > 100) throw Error('Choose at most 100 sites.');
    if(values.some(value=>typeof value!=='string'))throw Error('Enter a domain name.');
    return [...new Set(values.map(value=>value.trim()).filter(Boolean).map(value => {
      const domain = value.toLowerCase().replace(/^\*\./, '');
      if (!domain || domain.length > 253 || !/^[a-z0-9.-]+$/.test(domain) || domain.includes('..')) throw Error('Use domain names such as example.com, without paths.');
      return domain;
    }))];
  }
  if (!raw || typeof raw.allowVisual !== 'boolean') throw Error('Choose whether screenshots may be sent to your AI.');
  if (raw.approvalMode !== undefined && !['ask', 'auto', 'full'].includes(raw.approvalMode)) throw Error('Choose an approval mode.');
  if (raw.desktopWindow !== undefined && (typeof raw.desktopWindow !== 'string' || raw.desktopWindow.length > 300)) throw Error('Select a desktop window again.');
  if (raw.desktopTitle !== undefined && (typeof raw.desktopTitle !== 'string' || raw.desktopTitle.length > 500)) throw Error('Select a desktop window again.');
  if (raw.shareSession !== undefined && typeof raw.shareSession !== 'boolean') throw Error('Choose whether to copy sign-in cookies into new Minion Spaces.');
  return { allowedSites: domains(raw.allowedSites), blockedSites: domains(raw.blockedSites), allowVisual: raw.allowVisual, approvalMode: raw.approvalMode ?? 'auto', shareSession: raw.shareSession === true, desktopWindow: raw.desktopWindow || undefined, desktopTitle: raw.desktopTitle || undefined };
}

export function assertSite(address: string, policy: BrowserPolicy): void {
  const url = new URL(address);
  if (url.protocol === 'tabinet-example:' && url.hostname === 'catalog') return;
  if (!['https:', 'http:'].includes(url.protocol)) throw Error('This page cannot be automated.');
  const matches = (domain: string) => url.hostname === domain || url.hostname.endsWith(`.${domain}`);
  if (policy.blockedSites.some(matches) || (policy.allowedSites.length > 0 && !policy.allowedSites.some(matches))) throw Error(`Your site rules do not allow ${url.hostname}. Update this goal’s permissions to continue.`);
}

// Only publish the plain reply string while structured JSON is incomplete.
export function streamedReply(json: string, field = 'reply'): string {
  const match = new RegExp(`"${field}"\\s*:\\s*"`).exec(json);
  if (!match) return '';
  let result = '';
  for (let i = match.index + match[0].length; i < json.length; i++) {
    const char = json[i];
    if (char === '"') break;
    if (char !== '\\') { result += char; continue; }
    const escape = json[++i];
    if (!escape) break;
    const length = escape === 'u' ? 4 : 0;
    const sequence = escape + json.slice(i + 1, i + 1 + length);
    if (sequence.length !== length + 1) break;
    try { result += JSON.parse(`"\\${sequence}"`); } catch { break; }
    i += length;
  }
  return result.slice(0, 12000);
}

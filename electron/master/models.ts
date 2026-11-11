import { readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import path from 'node:path';
import { readApiKey } from '../mission/store';
import type { Settings } from '../../src/mission/types';
import type { ModelOption } from '../../src/master/types';

export function codexModel(): string {
  try {
    const config = readFileSync(path.join(process.env.CODEX_HOME || path.join(homedir(), '.codex'), 'config.toml'), 'utf8');
    return /^model\s*=\s*"([^"]+)"/m.exec(config)?.[1] || '';
  } catch { return ''; }
}

export async function availableModels(settings: Settings): Promise<{ models: ModelOption[]; current: string; provider: string }> {
  const current = settings.model || (settings.provider === 'codex' ? codexModel() : '');
  let models: ModelOption[] = [];
  if (settings.provider === 'codex') {
    try {
      const cache = JSON.parse(readFileSync(path.join(process.env.CODEX_HOME || path.join(homedir(), '.codex'), 'models_cache.json'), 'utf8'));
      models = (cache.models || []).filter((m: { slug?: string; visibility?: string }) => typeof m.slug === 'string' && m.visibility !== 'hide').map((m: { slug: string; display_name?: string }) => ({ id: m.slug, name: m.display_name || m.slug }));
    } catch { /* A custom identifier remains available without a local catalog. */ }
  } else if (settings.provider !== 'none') {
    const base = settings.provider === 'openai' ? 'https://api.openai.com/v1' : settings.provider === 'anthropic' ? 'https://api.anthropic.com/v1' : settings.baseUrl;
    const key = readApiKey(settings);
    const controller = new AbortController(), timer = setTimeout(() => controller.abort(), 10000);
    try {
      const response = await fetch(`${base.replace(/\/$/, '')}/models`, { signal: controller.signal, headers: settings.provider === 'anthropic' ? { 'x-api-key': key, 'anthropic-version': '2023-06-01' } : key ? { Authorization: `Bearer ${key}` } : {} });
      if (response.ok) {
        const data = await response.json() as { data?: { id: string; display_name?: string }[] };
        models = (data.data || []).filter(m => typeof m.id === 'string').slice(0, 300).map(m => ({ id: m.id, name: m.display_name || m.id }));
      }
    } finally { clearTimeout(timer); }
  }
  if (current && !models.some(m => m.id === current)) models.unshift({ id: current, name: current });
  return { models, current, provider: settings.provider };
}

export function connectionLabel(settings: Settings): string {
  const provider = { none: 'Choose your AI', codex: 'Codex', openai: 'OpenAI', anthropic: 'Claude', compatible: 'AI connection' }[settings.provider];
  const model = settings.model || (settings.provider === 'codex' ? codexModel() : '');
  return model ? `${provider} · ${model}` : settings.provider === 'none' ? provider : `${provider} · provider default (not reported)`;
}

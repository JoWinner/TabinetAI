import { app } from 'electron';
import { createHash, createPublicKey, randomUUID, sign, verify } from 'node:crypto';
import { link, mkdir, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import { codexPath, reason } from '../mission/provider';
import { readSettings } from '../mission/store';
import { installationCredentials } from './pilot';
import { executeTextSteps, lineCountOperation } from './personal-text';
import type { CapabilityPackage, CapabilityUpdateStatus } from '../../src/creator/types';

declare const __TABINET_BASE__: string;
const steps = ['split-lines', 'discard-blank', 'count'];
type State = {
  seq: number;
  draft: CapabilityPackage | null;
  active: CapabilityPackage | null;
  previous: CapabilityPackage | null;
};
const empty: State = { seq: 0, draft: null, active: null, previous: null };

function checkRecipe(recipe: unknown) {
  if (!isDeepStrictEqual(recipe, steps))
    throw Error('The proposed steps do not match the allowed text operations.');
  if (
    executeTextSteps(recipe as string[], Buffer.from('first\r\n \r\nβeta\n\t\nlast\n')) !== 3 ||
    executeTextSteps(recipe as string[], Buffer.from(' \n\t')) !== 0
  ) {
    throw Error('The capability failed its text checks.');
  }
}

async function openStore() {
  if (process.platform !== 'win32' || process.env.TABINETAI_MANAGED_INSTANCE === '1')
    throw Error('Use the official Windows app to manage capability updates.');
  const base = typeof __TABINET_BASE__ === 'string' ? __TABINET_BASE__ : '';
  if (!/^[a-f0-9]{40}$/.test(base)) throw Error('This build has no pinned official commit.');
  const root = path.join(app.getPath('userData'), 'creator-pilot');
  const journal = path.join(root, 'capability-updates');
  await mkdir(journal, { recursive: true });
  const { installationId, privateKey } = await installationCredentials(path.join(root, 'enrollment.bin'));
  const publicKey = createPublicKey(privateKey);
  async function read(): Promise<State> {
    const last = (await readdir(journal))
      .filter((f) => /^\d{16}\.json$/.test(f))
      .sort()
      .at(-1);
    if (!last) return empty;
    const envelope = JSON.parse(await readFile(path.join(journal, last), 'utf8'));
    if (!verify(null, Buffer.from(envelope.payload), publicKey, Buffer.from(envelope.signature, 'base64')))
      throw Error('The saved capability update signature is invalid.');
    const { audience, state } = JSON.parse(envelope.payload);
    if (audience !== installationId || state.seq !== Number(last.slice(0, 16)))
      throw Error('This update belongs to a different installation or revision.');
    return state;
  }
  async function save(state: State) {
    const next = { ...state, seq: state.seq + 1 };
    const payload = JSON.stringify({ audience: installationId, state: next });
    const tmp = path.join(journal, randomUUID() + '.tmp');
    try {
      await writeFile(
        tmp,
        JSON.stringify({
          payload,
          signature: sign(null, Buffer.from(payload), privateKey).toString('base64'),
        }),
        { flag: 'wx', flush: true },
      );
      await link(tmp, path.join(journal, String(next.seq).padStart(16, '0') + '.json'));
    } finally {
      await rm(tmp, { force: true });
    }
    return next;
  }
  function build(recipe: unknown, sequence: number): CapabilityPackage {
    checkRecipe(recipe);
    const pkg = {
      base,
      revision: sequence + 1,
      operation: lineCountOperation,
      steps: [...steps],
      checkedAt: new Date().toISOString(),
    };
    return {
      ...pkg,
      digest: createHash('sha256')
        .update(JSON.stringify([installationId, pkg]))
        .digest('hex'),
    };
  }
  async function current() {
    const state = await read();
    if (state.active && state.active.base !== base && state.draft?.base !== base) {
      return save({ ...state, draft: build(state.active.steps, state.seq) });
    }
    return state;
  }
  return { base, read: current, save, build };
}

let store: ReturnType<typeof openStore> | undefined;
function access() {
  return (store ??= openStore().catch((error) => {
    store = undefined;
    throw error;
  }));
}

export async function capabilityStatus(): Promise<CapabilityUpdateStatus> {
  const db = await access();
  const s = await db.read();
  return {
    active: s.active?.base === db.base ? s.active : null,
    draft: s.draft?.base === db.base ? s.draft : null,
    previous: s.previous?.base === db.base ? s.previous : null,
  };
}

export async function buildCapabilityUpdate() {
  const db = await access();
  const state = await db.read();
  if (state.draft?.base === db.base || state.active?.base === db.base) return capabilityStatus();
  const settings = readSettings();
  if (settings.provider === 'none' && codexPath()) settings.provider = 'codex';
  const { value } = await reason(
    settings,
    'Compose a pipeline from the supplied primitives to produce the requested output. Choose their execution order by matching the input and output of each primitive. Return one JSON object with a steps property containing only an array of the selected primitive IDs in order. Do not rename, repeat, or add primitives. Do not use tools or write code.',
    {
      operation: lineCountOperation,
      input: 'text',
      expectedOutput: 'number of lines that contain non-whitespace characters',
      primitives: {
        count: { input: 'filtered lines', output: 'integer' },
        'discard-blank': { input: 'lines', output: 'filtered lines' },
        'split-lines': { input: 'text', output: 'lines' },
      },
    },
    AbortSignal.timeout(120000),
  );
  const pkg = db.build((value as { steps?: unknown })?.steps, state.seq);
  await db.save({ ...state, draft: pkg });
  return capabilityStatus();
}

export async function changeCapability(action: 'activate' | 'rollback', digest: string) {
  const db = await access();
  const state = await db.read();
  if (action === 'activate') {
    const draft = state.draft;
    if (!draft || draft.base !== db.base || draft.digest !== digest)
      throw Error('Review the current capability update first.');
    checkRecipe(draft.steps);
    await db.save({
      ...state,
      active: draft,
      previous: state.active?.base === db.base ? state.active : null,
      draft: null,
    });
  } else {
    if (!state.active || state.active.base !== db.base || state.active.digest !== digest)
      throw Error('The active capability update has changed.');
    await db.save({
      ...state,
      active: state.previous?.base === db.base ? state.previous : null,
      previous: null,
      draft: null,
    });
  }
  return capabilityStatus();
}

export async function requireActiveCapability(digest: string) {
  const { active } = await capabilityStatus();
  if (!active || active.digest !== digest) throw Error('Activate the reviewed capability update first.');
  checkRecipe(active.steps);
  return active.steps;
}

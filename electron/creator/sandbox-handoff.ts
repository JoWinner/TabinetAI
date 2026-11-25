import { createCipheriv, createDecipheriv, randomBytes, randomUUID } from 'node:crypto';
import { lstat, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { app } from 'electron';
import type { SandboxHandoff } from '../../tools/personal-launcher/managed.cjs';
import { readCapabilityInputs } from '../master/checkpoints';
import type { MasterState } from '../../src/master/types';
import { validateHandoff, type GoalHandoff } from './handoff';
import { lineCountOperation } from './personal-text';
import { supportsPrivateOperation } from './personal-file';
import { isChecksumOperation } from '../../shared/creator/checksum';

const context = Buffer.from('TabinetAI isolated goal handoff v1');
const maxInput = 8 * 1024 * 1024;
const maxEnvelope = 16 * 1024 * 1024;

export async function sealSandboxHandoff(handoff: GoalHandoff, buildId: string): Promise<SandboxHandoff> {
  const minion = handoff.goal.minions.find(item => item.id === handoff.goal.handoffMinionId);
  const checkpoint = minion?.creatorCheckpoint;
  if (!minion || !checkpoint || checkpoint.id !== handoff.reportId || checkpoint.inputs.length !== 1
      || (!isChecksumOperation(checkpoint.request.operation) && checkpoint.request.operation.trim().toLowerCase() !== lineCountOperation.toLowerCase())) {
    throw new Error('Choose a checkpoint for one supported saved download.');
  }
  const identity = { id: handoff.goal.id, revision: handoff.goal.creatorRevision ?? '' };
  const [input] = await readCapabilityInputs(checkpoint, identity, minion, AbortSignal.timeout(15_000), maxInput);
  minion.downloads = minion.downloads?.map(file => ({ ...file, path: undefined }));
  const clear = Buffer.from(JSON.stringify({ handoff, input: input.toString('base64') }));
  if (clear.length > maxEnvelope) throw new Error('The encrypted handoff exceeds the transfer size limit.');
  const key = randomBytes(32);
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', key, iv);
  cipher.setAAD(context);
  const body = Buffer.concat([cipher.update(clear), cipher.final()]);
  return { buildId, key: key.toString('hex'), checkpoint: Buffer.concat([iv, cipher.getAuthTag(), body]) };
}

export async function importSandboxHandoff(checkDestination: (id: string) => void): Promise<MasterState | undefined> {
  const { TABINETAI_CREATOR_HANDOFF_KEY: key, TABINETAI_CREATOR_HANDOFF_FILE: file } = process.env;
  delete process.env.TABINETAI_CREATOR_HANDOFF_KEY;
  delete process.env.TABINETAI_CREATOR_HANDOFF_FILE;
  if (!key && !file) return;
  if (!key || !/^[a-f0-9]{64}$/.test(key) || file !== 'C:\\TabinetBuildInput\\checkpoint.bin'
      || process.env.TABINETAI_MANAGED_INSTANCE !== '1') {
    throw new Error('The selected build cannot open this checkpoint.');
  }
  const info = await lstat(file);
  if (!info.isFile() || info.size < 29 || info.size > maxEnvelope + 28) throw new Error('Invalid checkpoint envelope.');
  const bytes = await readFile(file);
  const cipher = createDecipheriv('aes-256-gcm', Buffer.from(key, 'hex'), bytes.subarray(0, 12));
  cipher.setAAD(context);
  cipher.setAuthTag(bytes.subarray(12, 28));
  const payload = JSON.parse(Buffer.concat([cipher.update(bytes.subarray(28)), cipher.final()]).toString('utf8')) as
    { handoff: GoalHandoff; input: string };
  const goal = payload.handoff.goal;
  checkDestination(goal.id);
  const minion = goal.minions.find(item => item.id === goal.handoffMinionId);
  if (!minion?.creatorCheckpoint || !supportsPrivateOperation(minion.creatorCheckpoint.request.operation)
      || minion.downloads?.length !== 1 || typeof payload.input !== 'string') {
    throw new Error('The checkpoint does not contain one saved download.');
  }
  const input = Buffer.from(payload.input, 'base64');
  if (input.length > maxInput) throw new Error('The transferred input is too large.');
  const directory = path.join(app.getPath('userData'), 'handoff-inputs', randomUUID());
  await mkdir(directory, { recursive: true });
  const local = path.join(directory, 'input.txt');
  try {
    await writeFile(local, input, { flag: 'wx', mode: 0o600 });
    minion.downloads[0].path = local;
    return await validateHandoff(payload.handoff);
  } catch (error) {
    await rm(directory, { recursive: true, force: true });
    throw error;
  }
}

export async function removeConsumedSandboxInput(inputPath?: string) {
  if (!inputPath || process.env.TABINETAI_MANAGED_INSTANCE !== '1') return;
  const root = path.join(app.getPath('userData'), 'handoff-inputs');
  if (/^[a-f0-9-]{36}[/\\]input\.txt$/.test(path.relative(root, inputPath))) {
    await rm(path.dirname(inputPath), { recursive: true, force: true });
  }
}

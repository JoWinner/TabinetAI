import { createHash, randomUUID } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { lstat, readFile } from 'node:fs/promises';
import type { CapabilityCheckpoint, CapabilityRequest, Minion } from '../../src/master/types';

type GoalIdentity = { id: string; revision: string };
type CheckpointMinion = Pick<Minion, 'id' | 'columnId' | 'steps' | 'downloads' | 'receipts'>;

function inputPath(minion: CheckpointMinion, id: string): string {
  const matches = minion.downloads?.filter((file) => file.id === id && file.status === 'completed' && file.path);
  if (matches?.length !== 1 || !matches[0].path) {
    throw new Error('Choose a completed download from this Minion’s task files.');
  }
  return matches[0].path;
}

async function fingerprint(file: string, signal?: AbortSignal): Promise<string> {
  if (!(await lstat(file)).isFile()) throw new Error('The saved input is not a regular file.');
  const hash = createHash('sha256');
  for await (const chunk of createReadStream(file, { signal })) hash.update(chunk);
  return hash.digest('hex');
}

function unresolvedEffect(minion: CheckpointMinion): boolean {
  const receipts = minion.receipts ?? [];
  if (receipts.some(receipt => receipt.retry === 'unsafe' && receipt.delivery === 'delivery_uncertain'
      && receipt.verification.applicationCommit !== 'verified')) return true;
  const receipt = receipts.at(-1);
  return receipt?.retry === 'unsafe' && receipt.delivery !== 'not_delivered'
    && receipt.verification.applicationCommit !== 'verified';
}

export async function createCapabilityCheckpoint(
  goal: GoalIdentity, minion: CheckpointMinion, request: CapabilityRequest, signal?: AbortSignal,
): Promise<CapabilityCheckpoint> {
  const downloadIds = [...new Set(request.downloadIds)];
  const inputs = await Promise.all(downloadIds.map(async (id) => ({
    id, digest: await fingerprint(inputPath(minion, id), signal),
  })));
  return {
    version: 1, id: randomUUID(), createdAt: new Date().toISOString(),
    goalId: goal.id, goalRevision: goal.revision, minionId: minion.id, columnId: minion.columnId,
    steps: minion.steps, request: { ...request, downloadIds }, inputs,
    effect: unresolvedEffect(minion) ? 'unknown' : 'none',
  };
}

function validateCheckpoint(checkpoint: CapabilityCheckpoint, goal: GoalIdentity, minion: CheckpointMinion): void {
  if (checkpoint.version !== 1 || checkpoint.goalId !== goal.id || checkpoint.goalRevision !== goal.revision
      || checkpoint.minionId !== minion.id || checkpoint.steps !== minion.steps) {
    throw new Error('This capability report belongs to an earlier goal revision.');
  }
  if (checkpoint.effect !== 'none' || unresolvedEffect(minion)) {
    throw new Error('Verify the outcome of the previous external action before continuing.');
  }
}

export async function verifyCapabilityCheckpoint(
  checkpoint: CapabilityCheckpoint, goal: GoalIdentity, minion: CheckpointMinion, signal?: AbortSignal,
): Promise<string[]> {
  validateCheckpoint(checkpoint, goal, minion);
  return Promise.all(checkpoint.inputs.map(async ({ id, digest }) => {
    const file = inputPath(minion, id);
    if (await fingerprint(file, signal) !== digest) throw new Error('A saved input has changed.');
    return file;
  }));
}

export async function readCapabilityInputs(
  checkpoint: CapabilityCheckpoint, goal: GoalIdentity, minion: CheckpointMinion, signal: AbortSignal, maxBytes = Infinity,
): Promise<Buffer[]> {
  validateCheckpoint(checkpoint, goal, minion);
  return Promise.all(checkpoint.inputs.map(async ({ id, digest }) => {
    const file = inputPath(minion, id);
    const info = await lstat(file);
    if (!info.isFile()) throw new Error('The saved input is not a regular file.');
    if (info.size > maxBytes) throw new Error('The saved input exceeds the capability size limit.');
    const bytes = await readFile(file, { signal });
    if (bytes.length > maxBytes) throw new Error('The saved input exceeds the capability size limit.');
    if (createHash('sha256').update(bytes).digest('hex') !== digest) throw new Error('A saved input has changed.');
    return bytes;
  }));
}

export function requeueCapabilityDependents(minions: Minion[], resumedNumber: number): void {
  const numbers = [resumedNumber];
  const visited = new Set(numbers);
  for (const upstream of numbers) {
    for (const minion of minions) {
      if (visited.has(minion.number) || !minion.intent.dependsOn?.includes(upstream)) continue;
      const waiting = minion.status === 'waiting';
      const blocked = minion.status === 'attention' && minion.blockedByDependency;
      const interrupted = minion.status === 'stopped' && minion.activity === 'Interrupted when Tabinet closed';
      if (!waiting && !blocked && !interrupted) continue;
      minion.status = 'waiting';
      minion.activity = 'Waiting for the required assignment';
      visited.add(minion.number);
      numbers.push(minion.number);
    }
  }
}

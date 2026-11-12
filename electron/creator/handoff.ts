import path from 'node:path';
import type { MasterState, Minion, MinionStatus } from '../../src/master/types';
import { verifyCapabilityCheckpoint } from '../master/checkpoints.ts';

export interface GoalHandoff {
  version: 1;
  reportId: string;
  goal: MasterState;
}

function reportFor(goal: MasterState, reportId: string) {
  const report = goal.creatorReports?.find(({ checkpoint }) => checkpoint.id === reportId);
  const minion = goal.minions.find(({ creatorCheckpoint }) => creatorCheckpoint?.id === reportId);
  if (!report || report.closedAt || !minion || minion.id !== report.checkpoint.minionId
      || minion.status !== 'attention' || !goal.creatorRevision || !goal.plan || goal.stage !== 'attention') {
    throw new Error('The goal must be waiting on this Creator report before it can be transferred.');
  }
  return { report, minion, revision: goal.creatorRevision };
}

function portableMinion(minion: Minion, target: Minion): Minion {
  const { tabId: _tabId, ...intent } = minion.intent;
  const inputs = target.creatorCheckpoint?.inputs.map(({ id }) => id);
  const selected = minion === target;
  let status: MinionStatus = 'stopped';
  let activity = 'Stopped during version transfer';
  if (selected) {
    status = 'attention';
    activity = 'Checkpoint imported. Review the assignment and sign in again if needed.';
  } else if (minion.status === 'done') {
    status = 'done';
    activity = minion.activity;
  } else if (minion.status === 'waiting' && !minion.receipts?.length) {
    activity = 'Interrupted when Tabinet closed';
  }
  return {
    id: minion.id, number: minion.number, intent, steps: minion.steps, status, activity,
    result: minion.result, visited: minion.visited,
    evidence: minion.evidence?.map(({ image: _image, ...item }) => item),
    receipts: minion.receipts?.map(({ target, ...receipt }) => ({
      ...receipt, target: { kind: target.kind, url: target.url },
    })),
    attempts: minion.attempts,
    downloads: selected ? minion.downloads?.filter(({ id, path: file }) =>
      !!id && inputs?.includes(id) && !!file && path.isAbsolute(file)
    ).map((download) => ({ ...download, source: '' })) : undefined,
    creatorCheckpoint: selected ? { ...minion.creatorCheckpoint!, columnId: undefined } : undefined,
    blockedByDependency: minion.blockedByDependency,
  };
}

export async function exportCheckpoint(goal: MasterState, reportId: string): Promise<GoalHandoff> {
  const { report, minion, revision } = reportFor(goal, reportId);
  await verifyCapabilityCheckpoint(report.checkpoint, { id: goal.id, revision }, minion);
  reportFor(goal, reportId);
  const { desktopWindow: _window, desktopTitle: _title, ...policy } = goal.policy ?? {
    allowedSites: [], blockedSites: [], allowVisual: false,
  };
  return {
    version: 1, reportId,
    goal: {
      id: goal.id, creatorRevision: revision, handoffMinionId: minion.id,
      creatorReports: [{ ...report, checkpoint: { ...report.checkpoint, columnId: undefined } }],
      runStartedAt: goal.runStartedAt, stage: 'attention',
      messages: goal.messages.map(({ id, actor, text, at }) => ({ id, actor, text, at })),
      plan: { ...goal.plan!, intents: goal.plan!.intents.map(({ tabId: _tabId, ...intent }) => intent) },
      minions: goal.minions.map((entry) => portableMinion(entry, minion)),
      activity: 'Checkpoint imported. Review the waiting assignment before continuing.',
      calls: goal.calls, sharedDecisions: goal.sharedDecisions, localReuses: goal.localReuses,
      usage: goal.usage, connection: '', updatedAt: new Date().toISOString(),
      limits: goal.limits, limitsVersion: goal.limitsVersion,
      policy: { ...policy, approvalMode: 'ask', shareSession: false }, estimatedCost: goal.estimatedCost,
    },
  };
}

export async function validateHandoff(handoff: GoalHandoff): Promise<MasterState> {
  if (handoff?.version !== 1 || typeof handoff.reportId !== 'string' || !handoff.goal
      || !Array.isArray(handoff.goal.minions) || !Array.isArray(handoff.goal.messages)) {
    throw new Error('This checkpoint file uses an unsupported format.');
  }
  const { goal, reportId } = handoff;
  const { report, minion, revision } = reportFor(goal, reportId);
  if (goal.handoffMinionId !== minion.id) throw new Error('The checkpoint assignment does not match.');
  await verifyCapabilityCheckpoint(report.checkpoint, { id: goal.id, revision }, minion);
  return goal;
}

import type { CreatorReport, CreatorReportEnd } from '../../src/creator/types';
import type { CapabilityCheckpoint, MasterState, SavedCreatorReport } from '../../src/master/types';

function goalTitle(state: MasterState): string {
  return state.plan?.title || state.messages.find((message) => message.actor === 'You')?.text.slice(0, 100) || 'Untitled goal';
}

export function saveCreatorReport(state: MasterState, minionNumber: number, checkpoint: CapabilityCheckpoint, details: Pick<SavedCreatorReport, 'localProposal' | 'preparationError'> = {}): void {
  state.creatorReports = [...(state.creatorReports ?? []), { checkpoint, minionNumber, goalTitle: goalTitle(state), ...details }];
}

export function restoreCreatorReports(state: MasterState): void {
  const savedIds = new Set(state.creatorReports?.map((entry) => entry.checkpoint.id));
  for (const minion of state.minions) {
    const checkpoint = minion.creatorCheckpoint;
    if (checkpoint && !savedIds.has(checkpoint.id)) {
      saveCreatorReport(state, minion.number, checkpoint);
      savedIds.add(checkpoint.id);
    }
  }
}

export function closeCreatorReports(state: MasterState, reason: CreatorReportEnd, minionIds?: Set<string>): void {
  restoreCreatorReports(state);
  const closedAt = new Date().toISOString();
  state.creatorReports = state.creatorReports?.map((entry) =>
    entry.closedAt || entry.checkpoint.goalRevision !== state.creatorRevision
      || (minionIds && !minionIds.has(entry.checkpoint.minionId))
      ? entry
      : { ...entry, closedAt, closeReason: reason });
}

export function creatorReports(goals: Iterable<MasterState>): CreatorReport[] {
  const reports: CreatorReport[] = [];
  for (const goal of goals) {
    const entries = new Map<string, SavedCreatorReport>();
    for (const entry of goal.creatorReports ?? []) entries.set(entry.checkpoint.id, entry);
    for (const minion of goal.minions) {
      const checkpoint = minion.creatorCheckpoint;
      if (checkpoint && !entries.has(checkpoint.id)) {
        entries.set(checkpoint.id, { checkpoint, minionNumber: minion.number, goalTitle: goalTitle(goal) });
      }
    }
    for (const { checkpoint, goalTitle, minionNumber, closedAt, closeReason, localProposal, preparationError } of entries.values()) {
      const events: CreatorReport['events'] = [{ kind: 'reported', at: checkpoint.createdAt }];
      if (localProposal) events.push({ kind: 'capability-proposed', at: localProposal.checkedAt });
      if (closedAt && closeReason) events.push({ kind: closeReason, at: closedAt });
      const closed = !!closedAt || checkpoint.goalRevision !== goal.creatorRevision;
      reports.push({
        id: checkpoint.id, goalTitle, minionNumber,
        checkpointIdentity: { goalId: goal.id, revision: checkpoint.goalRevision, minionId: checkpoint.minionId },
        operation: checkpoint.request.operation, expectedOutput: checkpoint.request.expectedOutput,
        fileCount: checkpoint.inputs.length, events, localProposal, preparationError,
        transferred: !closed && goal.handoffMinionId === checkpoint.minionId
          && goal.minions.some((minion) => minion.creatorCheckpoint?.id === checkpoint.id),
        state: closed ? 'closed' : checkpoint.effect === 'unknown' ? 'needs-verification' : 'reported',
      });
    }
  }
  return reports.sort((a, b) => b.events[0].at.localeCompare(a.events[0].at) || a.id.localeCompare(b.id));
}

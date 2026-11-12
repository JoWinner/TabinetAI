const assert = require('node:assert/strict');
const { test } = require('node:test');
const { creatorReports } = require('../electron/creator/reports.ts');

test('the Yard shows saved events and preserves an earlier checkpoint without exposing file identities', () => {
  const createdAt = '2026-11-12T09:00:00.000Z';
  const closedAt = '2026-11-12T09:11:00.000Z';
  const checkpoint = {
    id: 'report-1', goalId: 'goal-1', goalRevision: 'r1', createdAt, effect: 'none',
    request: { operation: 'Combine exports', expectedOutput: 'One CSV', downloadIds: ['internal-id'] },
    inputs: [{ id: 'internal-id', digest: 'private-digest' }],
  };
  const state = {
    id: 'goal-1', creatorRevision: 'r2', messages: [], minions: [],
    creatorReports: [{ checkpoint, goalTitle: 'Monthly exports', minionNumber: 3,
      closedAt, closeReason: 'goal-revised' }],
  };
  const [report] = creatorReports([state]);
  assert.equal(report.state, 'closed');
  assert.equal(report.goalTitle, 'Monthly exports');
  assert.equal(report.fileCount, 1);
  assert.deepEqual(report.events.map(({ kind, at }) => [kind, at]), [['reported', createdAt], ['goal-revised', closedAt]]);
  assert.doesNotMatch(JSON.stringify(report), /private-digest|internal-id/);

  const [legacy] = creatorReports([{ ...state, creatorRevision: 'r1', creatorReports: [],
    minions: [{ number: 3, creatorCheckpoint: checkpoint }] }]);
  assert.equal(legacy.state, 'reported');
  assert.deepEqual(legacy.events.map((event) => event.kind), ['reported']);
});

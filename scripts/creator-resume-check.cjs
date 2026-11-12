const assert = require('node:assert/strict');
const { mkdtemp, rm, writeFile } = require('node:fs/promises');
const { tmpdir } = require('node:os');
const path = require('node:path');
const { test } = require('node:test');
const { createCapabilityCheckpoint, verifyCapabilityCheckpoint } = require('../electron/master/checkpoints.ts');
const { exportCheckpoint, validateHandoff } = require('../electron/creator/handoff.ts');

test('a capability checkpoint keeps the original inputs and refuses a changed or uncertain run', async () => {
  const root = await mkdtemp(path.join(tmpdir(), 'tabinetai-checkpoint-fixture-'));
  try {
    const file = path.join(root, 'input.csv');
    await writeFile(file, 'part,price\nA,42\n');
    const goal = { id: 'goal-1', revision: 'revision-1' };
    const minion = {
      id: 'minion-1', steps: 9, columnId: 'column-1',
      downloads: [{ id: 'file-1', path: file, status: 'completed' }],
      receipts: [],
    };
    const request = { operation: 'Combine files', expectedOutput: 'One CSV', downloadIds: ['file-1'] };
    const checkpoint = await createCapabilityCheckpoint(goal, minion, request);
    const afterRestart = JSON.parse(JSON.stringify(checkpoint));
    const intent = { tabId: 'old-tab', title: 'Combine files' };
    const waiting = { ...minion, intent, status: 'attention', creatorCheckpoint: checkpoint, uploads: [{ path: 'private' }] };
    const done = { ...minion, intent, id: 'done', status: 'done', result: 'Saved work' };
    const state = {
      id: goal.id, creatorRevision: goal.revision, stage: 'attention', connection: 'Private API',
      plan: { intents: [{ tabId: 'old-tab' }] }, messages: [{ text: 'Goal', attachments: [{ name: 'private' }] }],
      minions: [waiting, done], creatorReports: [{ checkpoint, goalTitle: 'Goal', minionNumber: 1 }],
      policy: { approvalMode: 'full', shareSession: true },
    };
    const bundle = await exportCheckpoint(state, checkpoint.id);
    const received = await validateHandoff(JSON.parse(JSON.stringify(bundle)));
    assert.equal(received.minions[0].steps, 9);
    assert.equal(received.minions[0].uploads, undefined);
    assert.equal(received.minions[0].columnId, undefined);
    assert.equal(received.minions[1].result, 'Saved work');
    assert.equal(received.policy.approvalMode, 'ask');
    assert.equal(received.policy.shareSession, false);
    assert.equal(received.plan.intents[0].tabId, undefined);
    assert.equal(received.messages[0].attachments, undefined);
    assert.equal(afterRestart.steps, 9);
    assert.equal(afterRestart.minionId, minion.id);
    assert.deepEqual(await verifyCapabilityCheckpoint(afterRestart, goal, minion), [file]);
    await assert.rejects(verifyCapabilityCheckpoint(afterRestart, { ...goal, revision: 'revision-2' }, minion), /goal revision/);
    await assert.rejects(createCapabilityCheckpoint(goal, minion, { ...request, downloadIds: ['someone-else'] }), /completed download/);
    await writeFile(file, 'changed');
    await assert.rejects(validateHandoff(bundle), /changed/);
    await assert.rejects(verifyCapabilityCheckpoint(afterRestart, goal, minion), /changed/);
    const uncertain = { ...afterRestart, effect: 'unknown' };
    await assert.rejects(verifyCapabilityCheckpoint(uncertain, goal, minion), /external action/);
    await writeFile(file, 'part,price\nA,42\n');
    const savedDownload = { retry: 'unsafe', delivery: 'delivered_verified',
      verification: { scope: 'application_outcome', applicationCommit: 'verified' } };
    assert.deepEqual(await verifyCapabilityCheckpoint(afterRestart, goal, { ...minion, receipts: [savedDownload] }), [file]);
    const uncertainSubmission = { retry: 'unsafe', delivery: 'delivery_uncertain',
      verification: { scope: 'none', applicationCommit: 'not_verified' } };
    await assert.rejects(verifyCapabilityCheckpoint(afterRestart, goal, {
      ...minion, receipts: [uncertainSubmission, savedDownload],
    }), /external action/);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

const assert = require('node:assert/strict');
const { mkdtemp, rm, writeFile } = require('node:fs/promises');
const { tmpdir } = require('node:os');
const path = require('node:path');
const { test } = require('node:test');
const { createCapabilityCheckpoint, verifyCapabilityCheckpoint } = require('../electron/master/checkpoints.ts');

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
    assert.equal(afterRestart.steps, 9);
    assert.equal(afterRestart.minionId, minion.id);
    assert.deepEqual(await verifyCapabilityCheckpoint(afterRestart, goal, minion), [file]);
    await assert.rejects(verifyCapabilityCheckpoint(afterRestart, { ...goal, revision: 'revision-2' }, minion), /goal revision/);
    await assert.rejects(createCapabilityCheckpoint(goal, minion, { ...request, downloadIds: ['someone-else'] }), /completed download/);
    await writeFile(file, 'changed');
    await assert.rejects(verifyCapabilityCheckpoint(afterRestart, goal, minion), /changed/);
    const uncertain = { ...afterRestart, effect: 'unknown' };
    await assert.rejects(verifyCapabilityCheckpoint(uncertain, goal, minion), /external action/);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

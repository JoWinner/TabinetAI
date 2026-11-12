const assert = require('node:assert/strict');
const { test } = require('node:test');
const { buildLocalCsvPlan, runLocalCsvPlan } = require('../electron/creator/local-csv.ts');

test('Creator composes the selected CSV operations and verifies the resulting table', () => {
  const checkpoint = { id: 'report-1', goalId: 'goal-1', goalRevision: 'r1',
    inputs: [{ id: 'a', digest: 'a'.repeat(64) }, { id: 'b', digest: 'b'.repeat(64) }],
    request: { localCsv: { normalizeHeaders: true, deduplicateRows: true } } };
  const plan = buildLocalCsvPlan(checkpoint);
  assert.deepEqual(plan.operations, ['normalize-headers', 'combine-rows', 'deduplicate-rows']);
  const input = [Buffer.from('\ufeffVendor Name,Price\r\n"Acme, Inc.",42\r\n'), Buffer.from('vendor_name,price\n"Acme, Inc.",42\n"Two\nLines",20\n')];
  const result = runLocalCsvPlan(plan, input);
  assert.deepEqual(result.rows, [['vendor_name', 'price'], ['Acme, Inc.', '42'], ['Two\nLines', '20']]);
  assert.equal(result.removedRows, 1);
  assert.throws(() => runLocalCsvPlan(plan, [input[0], Buffer.from('wrong,header\nA,B\n')]), /columns/i);
  assert.throws(() => runLocalCsvPlan(plan, [input[0], Buffer.from('vendor_name,price\n"unclosed')]), /quote/i);
  assert.notEqual(buildLocalCsvPlan({ ...checkpoint, goalRevision: 'r2' }).digest, plan.digest);
});

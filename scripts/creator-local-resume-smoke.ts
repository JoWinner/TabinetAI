import '../electron/profile';
import { app, BrowserWindow } from 'electron';
import { createServer } from 'node:http';
import { writeFile } from 'node:fs/promises';
import assert from 'node:assert/strict';
import path from 'node:path';
import Store from 'electron-store';
import { registerMaster } from '../electron/master/runtime';
import { saveSettings } from '../electron/mission/store';
import { defaultLimits, defaultPolicy } from '../electron/master/policy';
import { createCapabilityCheckpoint } from '../electron/master/checkpoints';
import { buildLocalCsvPlan, runLocalCsvPlan } from '../electron/creator/local-csv';
import type { MasterState, Minion } from '../src/master/types';

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
const seen = new Set<string>();
const server = createServer(async (req, res) => {
  try {
    let body = '';
    for await (const chunk of req) body += chunk;
    const envelope = JSON.parse(body);
    const instructions: string = envelope.messages[0].content;
    const dataText: string = envelope.messages[1].content;
    const data = JSON.parse(dataText.slice(dataText.indexOf('\n') + 1).replace(/\nReturn only valid JSON\.$/, ''));
    let reply;
    if (instructions.includes('completion check')) {
      reply = { checks: data.assignments.map((a: { id: string }) => ({ id: a.id, complete: true, reason: 'Fixture completion confirmed.' })) };
    } else if (instructions.includes('final answer')) {
      reply = { answer: 'The combined CSV is ready and the dependent Minion verified the handoff.' };
    } else {
      reply = { decisions: data.workers.map((m: { id: string; captured: string }) => {
        seen.add(m.id);
        assert.notEqual(m.id, 'sibling');
        if (m.id === 'blocked') assert.match(m.captured, /combined-inputs\.csv/);
        if (m.id === 'dependent') assert.ok(seen.has('blocked'));
        return { ids: [m.id], activity: 'Verify Creator handoff', action: { type: 'done', result: m.id === 'blocked' ? m.captured : 'Dependent verified the saved CSV.' } };
      }) };
    }
    res.setHeader('content-type', 'text/event-stream');
    res.end('data: ' + JSON.stringify({ choices: [{ index: 0, delta: { content: JSON.stringify(reply) } }] }) + '\n\ndata: [DONE]\n\n');
  } catch (error) {
    console.error(error);
    res.statusCode = 500;
    res.end();
  }
});
app.disableHardwareAcceleration();
app.on('browser-window-created', (_event, window) => {
  window.show = () => {};
  window.focus = () => {};
});
const watchdog = setTimeout(() => app.exit(2), 45_000);
app.whenReady().then(async () => {
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const port = (server.address() as { port: number }).port;
  saveSettings({ provider: 'compatible', baseUrl: 'http://127.0.0.1:' + port + '/v1', model: 'creator-local-fixture', timeoutSeconds: 15, masterConcurrency: 3, concurrency: 3, autoRepair: true });

  const root = app.getPath('userData');
  const bytes = [Buffer.from('Vendor Name,Price\nAcme,42\n'), Buffer.from('vendor_name,price\nAcme,42\nNew,30\n')];
  const names = ['one.csv', 'two.csv'];
  await Promise.all(bytes.map((value, i) => writeFile(path.join(root, names[i]), value)));
  const minion = (id: string, number: number): Minion => ({
    id, number, intent: { title: id, instruction: id, url: 'tabinet-workspace://local', view: 'desktop', workspaceOnly: true },
    status: 'attention', activity: 'Awaiting verification', steps: 3, visited: [], result: '',
  });
  const blocked = minion('blocked', 1);
  const sibling = { ...minion('sibling', 2), status: 'done' as const, result: 'Completed independently.' };
  const dependent = minion('dependent', 3);
  dependent.status = 'waiting';
  dependent.intent.dependsOn = [1];
  blocked.downloads = names.map((filename) => ({ id: filename, filename, path: path.join(root, filename), source: 'tabinet-workspace://local', status: 'completed', total: 1, received: 1 }));
  const goal = { id: 'creator-fixture', revision: 'saved-revision' };
  const checkpoint = await createCapabilityCheckpoint(goal, blocked, { operation: 'Combine vendor quotes', expectedOutput: 'One merged CSV', downloadIds: names,
    localCsv: { normalizeHeaders: true, deduplicateRows: true } });
  blocked.creatorCheckpoint = checkpoint;
  const plan = buildLocalCsvPlan(checkpoint);
  const preview = runLocalCsvPlan(plan, bytes);
  const saved: MasterState = {
    id: goal.id, stage: 'working', creatorRevision: goal.revision, runStartedAt: Date.now(),
    creatorReports: [{ checkpoint, goalTitle: 'Combine quotes', minionNumber: 1,
      localProposal: { plan, checkedAt: new Date().toISOString(), dataRows: preview.dataRows, removedRows: preview.removedRows } }],
    messages: [], minions: [blocked, sibling, dependent], activity: 'Waiting for Creator review',
    plan: { title: 'Combine quotes', explanation: 'Save one CSV and verify the handoff.', createBoard: false, intents: [blocked.intent, sibling.intent, dependent.intent] },
    calls: 0, sharedDecisions: 0, connection: '', limits: { ...defaultLimits }, policy: { ...defaultPolicy },
  };
  new Store({ name: 'master-goals-v1' }).set({ activeId: saved.id, goals: [saved] });
  const owner = new BrowserWindow({ show: false, webPreferences: { preload: path.join(__dirname, 'preload.js'), sandbox: false, contextIsolation: true } });
  const runtime = registerMaster(owner);
  await owner.loadURL('data:text/html,<title>Creator verification fixture</title>');
  await owner.webContents.executeJavaScript('window.creatorBrowser.openYard(' + JSON.stringify(checkpoint.id) + ')');
  const yard = BrowserWindow.getAllWindows().find((window) => window !== owner);
  assert.ok(yard);
  for (let i = 0; i < 100; i++) {
    const clicked = await yard.webContents.executeJavaScript("(() => { const b = Array.from(document.querySelectorAll('button')).find(b => b.textContent.includes('Approve and continue')); if (!b) return false; b.click(); return true; })()");
    if (clicked) break;
    await sleep(50);
  }
  for (let i = 0; i < 320 && runtime.state.stage !== 'finished'; i++) await sleep(75);
  assert.equal(runtime.state.stage, 'finished', JSON.stringify(runtime.state.minions.map(({ id, status, activity }) => ({ id, status, activity }))));
  assert.equal(runtime.state.minions[0].id, blocked.id);
  assert.equal(runtime.state.minions[1].result, sibling.result);
  assert.deepEqual([...seen], ['blocked', 'dependent']);
  const artifact = runtime.state.messages.flatMap((message) => message.artifacts ?? []).find((file) => file.name === 'combined-inputs.csv');
  assert.ok(artifact);
  assert.match((await runtime.previewArtifact(artifact.id)).text!, /vendor_name,price\r\nAcme,42\r\nNew,30/);
  assert.equal(runtime.state.creatorReports?.[0].closeReason, 'capability-applied');
  clearTimeout(watchdog);
  console.log('Creator resume smoke passed: restored goal, real Yard approval, verified CSV, original Minion and dependent completed, sibling preserved.');
  owner.destroy();
  server.closeAllConnections();
  server.close();
  app.exit(0);
}).catch((error) => { clearTimeout(watchdog); console.error(error); app.exit(1); });

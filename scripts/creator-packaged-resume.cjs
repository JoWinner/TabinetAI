const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const { randomBytes, randomUUID, createHash, createCipheriv } = require('node:crypto');
const { once } = require('node:events');
const { mkdir, mkdtemp, readFile, rm, writeFile } = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { setTimeout: delay } = require('node:timers/promises');

// The goal and encryption envelope are synthetic. Import, Yard resume, and file output use the packaged app.
async function packagedResume(appDirectory) {
  if (process.env.GITHUB_ACTIONS !== 'true' || process.platform !== 'win32') throw Error('Use the disposable Windows CI runner.');
  const mapping = 'C:\\TabinetBuildInput';
  await mkdir(mapping); // Require a fresh mapping and never overwrite an existing handoff.
  const profile = await mkdtemp(path.join(os.tmpdir(), 'creator-package-profile-'));
  let child;
  try {
    const goalId = randomUUID(), revision = randomUUID(), minionId = randomUUID(), reportId = randomUUID();
    const bytes = Buffer.from('Wikipedia');
    const intent = { title: 'Save the checksum', instruction: 'Save adler32.txt', url: 'tabinet-workspace://local', view: 'desktop', workspaceOnly: true };
    const download = { id: 'sample', filename: 'sample.txt', source: '', status: 'completed', total: bytes.length, received: bytes.length };
    const checkpoint = { version: 1, id: reportId, createdAt: new Date().toISOString(), goalId, goalRevision: revision, minionId, steps: 4, effect: 'none',
      request: { operation: 'Calculate and save an Adler-32 checksum', expectedOutput: 'Eight hex digits', downloadIds: [download.id] },
      inputs: [{ id: download.id, digest: createHash('sha256').update(bytes).digest('hex') }] };
    const worker = { id: minionId, number: 1, intent, status: 'attention', steps: 4, visited: [], activity: 'Waiting for Creator', result: '',
      creatorCheckpoint: checkpoint, downloads: [download] };
    const sibling = { id: randomUUID(), number: 2, intent: { ...intent, title: 'Finished earlier' }, status: 'done', steps: 2, result: 'Preserved', visited: [], activity: 'Done' };
    const goal = { id: goalId, creatorRevision: revision, stage: 'attention', handoffMinionId: minionId,
      creatorReports: [{ checkpoint, goalTitle: 'Save the checksum', minionNumber: 1 }],
      minions: [worker, sibling], messages: [], plan: { title: 'Save the checksum', explanation: 'Use the saved input', intents: [intent, sibling.intent], createBoard: false },
      calls: 2, sharedDecisions: 0, connection: '', activity: 'Waiting for review', limitsVersion: 2,
      limits: { maxCalls: 10, maxSteps: 15, maxTokens: 0, maxCost: 0, maxMinutes: 0, inputCostPerMillion: 0, outputCostPerMillion: 0 },
      policy: { approvalMode: 'ask', shareSession: false, allowedSites: [], blockedSites: [], allowVisual: false }, updatedAt: new Date().toISOString() };
    const key = randomBytes(32), iv = randomBytes(12), cipher = createCipheriv('aes-256-gcm', key, iv);
    cipher.setAAD(Buffer.from('TabinetAI isolated goal handoff v1'));
    const body = Buffer.concat([cipher.update(JSON.stringify({ handoff: { version: 1, reportId, goal }, input: bytes.toString('base64') })), cipher.final()]);
    const file = path.join(mapping, 'checkpoint.bin');
    await writeFile(file, Buffer.concat([iv, cipher.getAuthTag(), body]), { flag: 'wx' });
    child = spawn(path.join(appDirectory, 'TabinetAI.exe'), ['--remote-debugging-address=127.0.0.1', '--remote-debugging-port=0'], {
      cwd: appDirectory, windowsHide: true, stdio: 'ignore', env: { ...process.env, TABINET_PROFILE: profile,
        TABINETAI_MANAGED_INSTANCE: '1', TABINETAI_CREATOR_HANDOFF_KEY: key.toString('hex'), TABINETAI_CREATOR_HANDOFF_FILE: file },
    });
    async function waitFor(get, description) {
      for (let i = 0; i < 120; i++) {
        if (child.exitCode !== null) throw Error('Candidate closed while ' + description);
        const value = await get();
        if (value) return value;
        await delay(250);
      }
      throw Error('Timed out ' + description);
    }
    const port = await waitFor(() => readFile(path.join(profile, 'DevToolsActivePort'), 'utf8').then(s => s.split(/\r?\n/)[0], () => ''), 'opening the app');
    const page = suffix => waitFor(async () => (await (await fetch('http://127.0.0.1:' + port + '/json/list')).json())
      .find(target => target.type === 'page' && target.url.endsWith(suffix)), 'opening ' + suffix);
    async function evaluate(target, expression) {
      const socket = new WebSocket(target.webSocketDebuggerUrl);
      try {
        await once(socket, 'open');
        const response = once(socket, 'message', { signal: AbortSignal.timeout(20_000) });
        socket.send(JSON.stringify({ id: 1, method: 'Runtime.evaluate', params: { expression, awaitPromise: true, returnByValue: true } }));
        const [event] = await response;
        const message = JSON.parse(event.data);
        if (message.error || message.result?.exceptionDetails) throw Error('The packaged window rejected the requested action.');
        return message.result.result.value;
      } finally { socket.close(); }
    }
    const browser = await page('index.html');
    await evaluate(browser, 'window.creatorBrowser.openYard(' + JSON.stringify(reportId) + ')');
    const yard = await page('creator-yard.html');
    await waitFor(() => evaluate(yard, '(() => { const b = [...document.querySelectorAll("button")].find(b => b.innerText.trim() === "Resume Minion"); if (!b || b.disabled) return false; b.click(); return true; })()'), 'resuming the imported Minion');
    const finished = await waitFor(async () => {
      const state = await evaluate(browser, 'window.master.state()');
      return state.stage === 'finished' && state;
    }, 'verifying goal completion');
    assert.equal(finished.id, goalId);
    assert.equal(finished.creatorRevision, revision);
    assert.equal(finished.minions[0].id, minionId);
    assert.equal(finished.minions[0].steps, 4);
    assert.equal(finished.minions[1].result, 'Preserved');
    assert.equal(finished.calls, 2);
    assert.equal(finished.limits.maxCalls, 10);
    const artifact = await evaluate(browser, 'window.master.previewArtifact(' + JSON.stringify(goalId) + ',' + JSON.stringify(finished.minions[0].creatorOutputId) + ')');
    assert.equal(artifact.artifact.name, 'adler32.txt');
    assert.equal(artifact.text, '11e60398');
    assert.equal(artifact.artifact.size, 8);
    console.log('Packaged Yard resumed the synthetic original Minion, preserved its sibling and budget, and saved the expected eight bytes.');
  } finally {
    if (child && child.exitCode === null) { const closed = once(child, 'exit'); child.kill(); await closed; }
    await rm(mapping, { recursive: true, force: true });
    await rm(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  }
}
module.exports = { packagedResume };

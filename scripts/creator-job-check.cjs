const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const { generateKeyPairSync, randomBytes } = require('node:crypto');
const { once } = require('node:events');
const { mkdtemp, mkdir, readFile, rm, symlink, writeFile } = require('node:fs/promises');
const { tmpdir } = require('node:os');
const path = require('node:path');
const { test } = require('node:test');
const { createCreatorJobs } = require('../services/creator-build/creator-jobs.cjs');
const { createReleaseBroker } = require('../services/creator-build/releases.cjs');
const { createDeliveryServer } = require('../services/creator-build/delivery.cjs');
const { createCompatiblePatchAuthor } = require('../services/creator-build/model-author.cjs');
const { sha256 } = require('../services/creator-build/source.cjs');

test('a report produces a private checked patch on the official base and never crosses installations', async () => {
  const root = await mkdtemp(path.join(tmpdir(), 'tabinetai-creator-job-'));
  const mirror = path.join(root, 'official');
  await mkdir(mirror);
  const git = (...args) => execFileSync('git', ['-C', mirror, ...args], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
  let server;
  try {
    git('init', '-b', 'main');
    git('config', 'user.name', 'Test Fixture');
    git('config', 'user.email', 'fixture@example.invalid');
    await writeFile(path.join(mirror, 'export.txt'), 'Goal report\nAssignment\nEnd\n');
    await writeFile(path.join(mirror, 'protected.txt'), 'Private configuration\n');
    git('add', '.'); git('commit', '-m', 'Official release');
    let release = { id: 'official-1', version: '1.0.0', commit: git('rev-parse', 'HEAD') };
    const { privateKey } = generateKeyPairSync('ed25519');
    const broker = createReleaseBroker({ privateKey, currentRelease: () => release.id });
    let authorship = 0;
    let builds = 0;
    const jobsRoot = path.join(root, 'jobs');
    await mkdir(jobsRoot);
    const aliased = path.join(root, 'aliased');
    await symlink(jobsRoot, aliased, 'junction');
    const jobs = createCreatorJobs({
      root: aliased, officialMirror: mirror, currentRelease: () => release, broker,
      allowedFiles: ['export.txt'],
      author: createCompatiblePatchAuthor({ baseUrl: 'http://127.0.0.1/v1', model: 'creator-fixture', fetcher: async (url, options) => {
        assert.equal(url, 'http://127.0.0.1/v1/chat/completions');
        const { request, files } = JSON.parse(JSON.parse(options.body).messages[1].content);
        authorship++;
        assert.deepEqual(files.map((file) => file.path), ['export.txt']);
        assert.ok(!JSON.stringify(files).includes('Private configuration'));
        const edit = { title: 'Clarify goal export', summary: 'Rename the export column.', edits: [{
          path: request.operation === 'Change protected file' ? 'protected.txt' : 'export.txt',
          before: 'Assignment', after: 'Intent',
        }] };
        return new Response(JSON.stringify({ choices: [{ message: { content: JSON.stringify(edit) } }] }));
      } }),
      packageCandidate: async ({ checkout }) => {
        builds++;
        const content = await readFile(path.join(checkout, 'export.txt'), 'utf8');
        assert.match(content, /Goal report\nIntent\nEnd/);
        return { archive: Buffer.from(content), checks: ['Verified the generated export column.'] };
      },
    });
    const tokens = Object.fromEntries(['alice', 'bob'].map((id) => [id, randomBytes(32).toString('base64url')]));
    server = createDeliveryServer({ broker, jobs, enrollments: Object.entries(tokens).map(([installationId, token]) => ({
      installationId, tokenDigest: sha256(token),
    })) });
    server.listen(0, '127.0.0.1');
    await once(server, 'listening');
    const base = 'http://127.0.0.1:' + server.address().port;
    const send = (owner, url, body) => fetch(base + url, { method: body ? 'POST' : 'GET',
      headers: { authorization: 'Bearer ' + tokens[owner] }, body: body ? JSON.stringify(body) : undefined });
    const request = { requestId: 'report-1', operation: 'Clarify goal export', expectedOutput: 'An Intent column.' };
    const response = await send('alice', '/v1/creator-job', request);
    assert.equal(response.status, 202);
    await jobs.idle('alice');
    const status = await (await send('alice', '/v1/creator-job/report-1')).json();
    assert.equal(status.status, 'ready', JSON.stringify(status));
    const candidate = await (await send('alice', '/v1/personal-release')).json();
    assert.deepEqual(candidate.review.checks, ['Verified the generated export column.']);
    assert.equal(candidate.approved, false);
    assert.equal((await send('bob', '/v1/creator-job/report-1')).status, 404);
    assert.equal((await send('bob', '/v1/personal-release')).status, 404);
    assert.equal((await send('alice', '/v1/creator-job', request)).status, 202);
    await jobs.idle('alice');
    assert.equal(authorship, 1);
    assert.equal(builds, 1);
    await send('alice', '/v1/creator-job', { ...request, requestId: 'report-2', operation: 'Change protected file' });
    await jobs.idle('alice');
    const failed = await (await send('alice', '/v1/creator-job/report-2')).json();
    assert.equal(failed.status, 'blocked');
    assert.equal(builds, 1);
    assert.match(git('show', 'HEAD:export.txt'), /Assignment/);
    const approval = await send('alice', '/v1/personal-release/' + candidate.candidateId + '/approve', { packageDigest: candidate.packageDigest });
    assert.equal(approval.status, 200);
    await writeFile(path.join(mirror, 'protected.txt'), 'Official 2.0 configuration\n');
    git('add', '.'); git('commit', '-m', 'New official release');
    release = { id: 'official-2', version: '2.0.0', commit: git('rev-parse', 'HEAD') };
    const rebuild = await jobs.rebuildApproved('alice');
    assert.ok(rebuild);
    await jobs.idle('alice');
    assert.equal(jobs.get('alice', rebuild.id).status, 'ready');
    const previous = await (await send('alice', '/v1/creator-job/report-1')).json();
    assert.equal(previous.superseded, true);
    assert.equal(previous.candidateId, candidate.candidateId);
    assert.equal((await (await send('alice', '/v1/personal-rebuild')).json()).candidateId, jobs.get('alice', rebuild.id).candidateId);
    const updated = await (await send('alice', '/v1/personal-release')).json();
    assert.equal(updated.releaseId, 'official-2');
    assert.equal(updated.approved, false);
    assert.equal(authorship, 2, 'official rebuild reuses approved patches without new edits');
    assert.equal(builds, 2);
  } finally {
    if (server) { server.closeAllConnections(); await new Promise((resolve) => server.close(resolve)); }
    await rm(root, { recursive: true, force: true });
  }
});

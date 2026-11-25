const { mkdirSync, readFileSync } = require('node:fs');
const path = require('node:path');
const { idPattern } = require('../../shared/creator/manifest.cjs');
const { createScopedPatch } = require('./author.cjs');
const { atomicWrite } = require('./jobs.cjs');
const { sha256 } = require('./source.cjs');
const { buildPersonal } = require('./worker.cjs');

function invalidRequest(message) {
  return Object.assign(new Error(message), { code: 'CREATOR_JOB_INVALID' });
}

function createCreatorJobs({ root, officialMirror, currentRelease, broker, allowedFiles, author, packageCandidate }) {
  const pending = new Map();
  const active = new Set();
  const base = path.resolve(root);

  function ownerDirectory(installationId) {
    if (typeof installationId !== 'string' || !idPattern.test(installationId)) throw invalidRequest('Invalid installation.');
    return path.join(base, sha256(installationId));
  }

  function jobFile(installationId, id) {
    if (typeof id !== 'string' || !idPattern.test(id)) throw invalidRequest('Invalid Creator report ID.');
    return path.join(ownerDirectory(installationId), sha256(id) + '.json');
  }

  function read(file) {
    try { return JSON.parse(readFileSync(file, 'utf8')); }
    catch (error) { if (error.code !== 'ENOENT') throw error; return undefined; }
  }

  const publicJob = (job) => job && {
    id: job.id, status: job.status, updatedAt: job.updatedAt,
    ...(job.candidateId ? { candidateId: job.candidateId } : {}),
    ...(job.reason ? { reason: job.reason } : {}),
    ...(job.stage ? { stage: job.stage } : {}),
  };

  function enqueue(installationId, input, rebuild, retry = false) {
    if (!input || typeof input.operation !== 'string' || !input.operation.trim() || input.operation.length > 240
        || typeof input.expectedOutput !== 'string' || !input.expectedOutput.trim() || input.expectedOutput.length > 2000) {
      throw invalidRequest('Describe the requested capability and expected result.');
    }
    const id = input.requestId;
    const file = jobFile(installationId, id);
    const request = { operation: input.operation, expectedOutput: input.expectedOutput };
    const requestDigest = sha256(JSON.stringify({ request, rebuild }));
    const saved = read(file);
    if (saved && saved.requestDigest !== requestDigest) throw invalidRequest('This report already has a different request.');
    if (saved && (active.has(file) || saved.status === 'ready' || (saved.status === 'blocked' && !retry))) {
      return publicJob(saved);
    }
    const directory = ownerDirectory(installationId);
    mkdirSync(directory, { recursive: true, mode: 0o700 });
    function update(status, details = {}) {
      const job = { id, requestDigest, status, updatedAt: new Date().toISOString(), ...details };
      atomicWrite(file, JSON.stringify(job));
      return publicJob(job);
    }
    const queued = update('queued');
    active.add(file);
    const previous = pending.get(installationId) ?? Promise.resolve();
    const job = previous.then(async () => {
      const release = await currentRelease();
      if (!release) { update('blocked', { reason: 'unknown-release' }); return; }
      const approved = broker.approvedChanges(installationId);
      if (rebuild && (release.id !== rebuild.releaseId || JSON.stringify(approved) !== JSON.stringify(rebuild.changes))) {
        update('blocked', { reason: 'official-release-or-personal-changes-changed' });
        return;
      }
      if (rebuild && broker.describe({ installationId })) {
        update('blocked', { reason: 'candidate-already-available' });
        return;
      }
      let lastStage;
      const patches = path.join(directory, 'patches');
      const candidate = await buildPersonal({
        request: { installationId, releaseId: release.id, changeDigests: rebuild?.repair ? [] : approved },
        officialMirror, workRoot: path.join(base, 'worker'), resolveRelease: (id) => id === release.id ? release : undefined,
        loadPatch: (_owner, digest) => {
          try { return readFileSync(path.join(patches, digest + '.patch')); }
          catch (error) { if (error.code !== 'ENOENT') throw error; return undefined; }
        },
        allowedFiles, packageCandidate,
        review: rebuild && !rebuild.repair ? { title: 'Carry forward your personal changes', summary: request.expectedOutput } : undefined,
        authorChange: rebuild && !rebuild.repair ? undefined : ({ checkout }) => {
          update('authoring');
          return createScopedPatch({ checkout, allowedFiles, author, request });
        },
        savePatch: (digest, patch) => {
          mkdirSync(patches, { recursive: true, mode: 0o700 });
          atomicWrite(path.join(patches, digest + '.patch'), patch);
          atomicWrite(path.join(patches, digest + '.request.json'), JSON.stringify(request));
        },
        onChecking: () => update('checking'),
        onProgress: (stage) => { lastStage = stage; update('checking', { stage }); },
      });
      if (candidate.status !== 'ready') { update('blocked', { reason: candidate.reason, stage: lastStage }); return; }
      const current = await currentRelease();
      if (current?.id !== candidate.releaseId || current.commit !== candidate.baseCommit) {
        update('blocked', { reason: 'official-release-changed' });
        return;
      }
      broker.register(candidate, { expectedApprovedChanges: approved });
      update('ready', { candidateId: candidate.candidateId });
    }).catch(() => { update('blocked', { reason: 'build-failed' }); }).finally(() => {
      active.delete(file);
      if (pending.get(installationId) === job) pending.delete(installationId);
    });
    pending.set(installationId, job);
    return queued;
  }

  function submit(installationId, input) {
    if (typeof input?.requestId === 'string' && input.requestId.startsWith('rebase-')) throw invalidRequest('Invalid Creator report ID.');
    return enqueue(installationId, input, undefined, input?.retry === true);
  }

  async function rebuildRequest(installationId) {
    const release = await currentRelease();
    const changes = broker.approvedChanges(installationId);
    if (!release || !changes.length || broker.approvedReleaseId(installationId) === release.id) return undefined;
    const rebuild = { releaseId: release.id, changes };
    const requestId = 'rebase-' + sha256(JSON.stringify(rebuild));
    return { rebuild, requestId };
  }

  async function rebuildApproved(installationId, retry = false) {
    const request = await rebuildRequest(installationId);
    if (!request || broker.describe({ installationId })) return undefined;
    const { rebuild, requestId } = request;
    return enqueue(installationId, {
      requestId, operation: 'Carry forward approved personal changes',
      expectedOutput: 'Carry ' + rebuild.changes.length + ' approved changes forward onto official release ' + rebuild.releaseId + '.',
    }, rebuild, retry);
  }

  async function repairApproved(installationId) {
    const request = await rebuildRequest(installationId);
    if (!request || broker.describe({ installationId }) || request.rebuild.changes.length !== 1
        || get(installationId, request.requestId)?.reason !== 'patch-conflict-or-policy') {
      throw invalidRequest('No supported personal capability conflict is available to repair.');
    }
    const patch = path.join(ownerDirectory(installationId), 'patches', request.rebuild.changes[0]);
    let original = read(patch + '.request.json');
    if (!original) {
      // Older pilot patches were limited to this one declarative registry.
      if (!readFileSync(patch + '.patch', 'utf8').startsWith('diff --git a/electron/creator/personal-text.json b/electron/creator/personal-text.json\n')) {
        throw invalidRequest('The original capability request is unavailable for automatic repair.');
      }
      original = { operation: 'Count nonblank lines', expectedOutput: 'Restore the approved nonblank line count.' };
    }
    return enqueue(installationId, {
      ...original, requestId: request.requestId + '-repair',
    }, { ...request.rebuild, repair: true }, true);
  }

  function get(installationId, id) {
    const file = jobFile(installationId, id);
    const saved = read(file);
    if (saved && !active.has(file) && ['queued', 'authoring', 'checking'].includes(saved.status)) {
      return publicJob({ ...saved, status: 'interrupted' });
    }
    const job = publicJob(saved);
    if (job?.status === 'ready' && broker.describe({ installationId })?.candidateId !== job.candidateId) {
      return { ...job, superseded: true };
    }
    return job;
  }

  return {
    submit, rebuildApproved, repairApproved, get,
    async rebuildStatus(installationId) {
      const request = await rebuildRequest(installationId);
      if (!request) return undefined;
      const rebase = get(installationId, request.requestId);
      const repair = get(installationId, request.requestId + '-repair');
      return repair ?? rebase;
    },
    idle: (installationId) => pending.get(installationId) ?? Promise.resolve(),
  };
}

module.exports = { createCreatorJobs };

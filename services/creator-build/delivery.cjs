const { createServer } = require('node:http');
const { idPattern, sha256Pattern } = require('../../shared/creator/manifest.cjs');
const { sha256 } = require('./source.cjs');

class InvalidRequest extends Error {}

async function readBody(request, limit) {
  const chunks = [];
  let size = 0;
  for await (const chunk of request.iterator({ destroyOnReturn: false })) {
    size += chunk.length;
    if (size > limit) throw new InvalidRequest('The request is too large');
    chunks.push(chunk);
  }
  try { return JSON.parse(Buffer.concat(chunks).toString('utf8')); }
  catch { throw new InvalidRequest('Invalid request body'); }
}

async function readApproval(request) {
  try {
    const { packageDigest } = await readBody(request, 1024);
    if (typeof packageDigest === 'string' && sha256Pattern.test(packageDigest)) return packageDigest;
  } catch {
    throw new InvalidRequest('Invalid approval');
  }
  throw new InvalidRequest('Invalid approval digest');
}

function createDeliveryServer({ broker, enrollments, jobs }) {
  const paired = new Map();
  for (const { installationId, tokenDigest } of enrollments) {
    if (typeof installationId !== 'string' || !idPattern.test(installationId)
        || typeof tokenDigest !== 'string' || !sha256Pattern.test(tokenDigest) || paired.has(tokenDigest)) {
      throw new Error('Invalid installation enrollment');
    }
    paired.set(tokenDigest, { installationId });
  }

  return createServer({ requestTimeout: 15_000, headersTimeout: 10_000 }, async (request, response) => {
    response.setHeader('Cache-Control', 'private, no-store');
    response.setHeader('X-Content-Type-Options', 'nosniff');
    const json = (status, body) => {
      response.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
      response.end(JSON.stringify(body));
    };
    const token = /^Bearer ([A-Za-z0-9_-]{43})$/.exec(request.headers.authorization ?? '')?.[1];
    const principal = token && paired.get(sha256(token));
    if (!principal) return json(401, { error: 'Installation authentication required' });

    try {
      const pathname = new URL(request.url, 'http://localhost').pathname;
      if (jobs && pathname === '/v1/personal-rebuild') {
        if (request.method === 'GET') return json(200, await jobs.rebuildStatus(principal.installationId) ?? null);
        if (request.method === 'POST') {
          const { repair } = await readBody(request, 1024);
          const operation = repair === true ? jobs.repairApproved : jobs.rebuildApproved;
          return json(202, await operation(principal.installationId, true) ?? null);
        }
      }
      if (jobs && request.method === 'POST' && pathname === '/v1/creator-job') {
        return json(202, jobs.submit(principal.installationId, await readBody(request, 16_384)));
      }
      const creatorJob = /^\/v1\/creator-job\/([A-Za-z0-9_-]{1,128})$/.exec(pathname);
      if (jobs && request.method === 'GET' && creatorJob) {
        const job = jobs.get(principal.installationId, creatorJob[1]);
        return job ? json(200, job) : json(404, { error: 'Creator job unavailable' });
      }
      if (request.method === 'GET' && pathname === '/v1/personal-release') {
        const candidate = broker.describe(principal);
        return candidate ? json(200, candidate) : json(404, { error: 'Personal release unavailable' });
      }
      const route = /^\/v1\/personal-release\/([A-Za-z0-9_-]{1,128})\/(approve|manifest|archive)$/.exec(pathname);
      if (!route) return json(404, { error: 'Personal release unavailable' });
      const [, candidateId, action] = route;
      if (request.method === 'POST' && action === 'approve') {
        const digest = await readApproval(request);
        return json(200, broker.approve(principal, candidateId, digest));
      }
      if (request.method !== 'GET' || action === 'approve') {
        return json(405, { error: 'Method not allowed' });
      }
      const { manifest, archive } = broker.download(principal, candidateId);
      if (action === 'manifest') return json(200, manifest);
      response.writeHead(200, { 'Content-Type': 'application/zip', 'Content-Length': archive.length });
      response.end(archive);
    } catch (error) {
      if (error instanceof InvalidRequest) {
        response.setHeader('Connection', 'close');
        return json(400, { error: error.message });
      }
      if (error.code === 'CREATOR_JOB_INVALID') return json(400, { error: error.message });
      if (error.code === 'RELEASE_CONFLICT') return json(409, { error: error.message });
      if (error.code === 'RELEASE_UNAVAILABLE') return json(404, { error: error.message });
      return json(500, { error: 'Personal release request failed' });
    }
  });
}

module.exports = { createDeliveryServer };

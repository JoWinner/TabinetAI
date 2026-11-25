const { execFile } = require('node:child_process');
const { randomBytes } = require('node:crypto');
const { mkdtemp, readFile, rm } = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { promisify } = require('node:util');
const { verificationCases } = require('./probe.cjs');

module.exports = async function verifyCandidate({ appDirectory, operations }) {
  const temp = await mkdtemp(path.join(os.tmpdir(), 'tabinet-acceptance-'));
  const cases = verificationCases(operations ?? { lines: true });
  try {
    for (const probe of cases) {
      const nonce = randomBytes(32).toString('hex');
      const marker = path.join(temp, nonce);
      await promisify(execFile)(path.join(appDirectory, 'TabinetAI.exe'), [], {
        cwd: appDirectory, timeout: 60_000, windowsHide: true,
        env: {
          ...process.env, TABINETAI_MANAGED_INSTANCE: '1', TABINET_PROFILE: path.join(temp, 'profile-' + nonce),
          TABINETAI_BOOT_PROBE_FILE: marker, TABINETAI_BOOT_PROBE_NONCE: nonce, [probe.env]: probe.input,
        },
      });
      if (await readFile(marker, 'utf8') !== nonce + ':' + probe.expected) throw Error('The packaged operation returned the wrong result.');
    }
    return ['Browser workspace rendered in a fresh profile', ...cases.map(probe => probe.check)];
  } finally {
    await rm(temp, { recursive: true, force: true, maxRetries: 5, retryDelay: 250 });
  }
};

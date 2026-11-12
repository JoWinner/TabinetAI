const { execFile } = require('node:child_process');
const { randomBytes } = require('node:crypto');
const { mkdtemp, readFile, rm } = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { isDeepStrictEqual, promisify } = require('node:util');

const execute = promisify(execFile);

module.exports = async function verifyCandidate({ appDirectory, checkout }) {
  const definition = JSON.parse(await readFile(path.join(checkout, 'electron/creator/personal-text.json'), 'utf8'));
  if (!isDeepStrictEqual(definition, {
    capabilities: [{ operation: 'Count nonblank lines', steps: ['split-lines', 'discard-blank', 'count'] }],
  })) throw new Error('The candidate must register the reviewed nonblank-line count pipeline.');

  const temp = await mkdtemp(path.join(os.tmpdir(), 'tabinet-acceptance-'));
  try {
    const marker = path.join(temp, 'ready');
    const nonce = randomBytes(32).toString('hex');
    await execute(path.join(appDirectory, 'TabinetAI.exe'), [], {
      cwd: appDirectory, timeout: 60_000, windowsHide: true,
      env: {
        ...process.env,
        TABINET_PROFILE: path.join(temp, 'profile'),
        TABINETAI_BOOT_PROBE_FILE: marker,
        TABINETAI_BOOT_PROBE_NONCE: nonce,
        TABINETAI_CREATOR_PROBE_TEXT: 'first\r\n \r\nβeta\n\t\nlast\n',
      },
    });
    if (await readFile(marker, 'utf8') !== nonce + ':3') throw new Error('Packaged text capability produced the wrong result.');
    return ['Browser workspace rendered in a fresh profile', 'Packaged capability counted nonblank lines in mixed-ending UTF-8 text'];
  } finally {
    await rm(temp, { recursive: true, force: true, maxRetries: 5, retryDelay: 250 });
  }
};

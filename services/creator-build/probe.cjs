const { randomBytes } = require('node:crypto');
const { deflateSync } = require('node:zlib');

function verificationCases({ checksum, lines }) {
  const cases = [];
  if (lines) cases.push({
    env: 'TABINETAI_CREATOR_PROBE_TEXT', input: 'first\r\n \r\nβeta\n\t\nlast\n', expected: '3',
    check: 'Packaged capability counted nonblank lines in mixed-ending UTF-8 text',
  });
  if (checksum) {
    const bytes = randomBytes(2048);
    cases.push({
      env: 'TABINETAI_CREATOR_PROBE_ADLER32', input: bytes.toString('base64'),
      expected: deflateSync(bytes).subarray(-4).toString('hex'),
      check: 'Verified packaged Adler-32 against an independent checksum',
    });
  }
  if (!cases.length) throw Error('No reviewed operation to verify.');
  return cases;
}
module.exports = { verificationCases };

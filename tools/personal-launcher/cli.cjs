const { createPublicKey } = require('node:crypto');
const { readFile } = require('node:fs/promises');
const path = require('node:path');
const { createManagedInstallation } = require('./managed.cjs');
const { openWindowsBuild, probeWindowsBuild } = require('./windows.cjs');

async function main([configFile, command, ...args]) {
  if (!configFile || !path.isAbsolute(configFile)
      || !['activate', 'status', 'launch', 'rollback'].includes(command)
      || args.length !== (command === 'activate' ? 2 : 0)) {
    throw new Error('Usage: node cli.cjs <absolute config.json> activate <candidate ID> <SHA-256> | status | launch | rollback');
  }
  const config = JSON.parse(await readFile(configFile, 'utf8'));
  const { root, staging, installationId, publicKeyFile } = config;
  if (![root, staging, publicKeyFile].every(value => typeof value === 'string' && path.isAbsolute(value))) {
    throw new Error('The launcher requires absolute managed, staging and public key paths');
  }
  const publicKey = createPublicKey(await readFile(publicKeyFile));
  const installation = createManagedInstallation({
    root, staging, installationId, publicKey, probe: probeWindowsBuild, open: openWindowsBuild,
  });
  const result = await installation[command](...args);
  if (result) process.stdout.write(JSON.stringify(result, null, 2) + '\n');
}

main(process.argv.slice(2)).catch((error) => {
  process.stderr.write(error.message + '\n');
  process.exitCode = 1;
});

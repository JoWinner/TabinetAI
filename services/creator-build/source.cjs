const { execFileSync } = require('node:child_process');
const { createHash } = require('node:crypto');

const commitPattern = /^[a-f0-9]{40}$/;
const digestPattern = /^[a-f0-9]{64}$/;

function sha256(bytes) {
  return createHash('sha256').update(bytes).digest('hex');
}

function git(directory, args, input) {
  const env = Object.fromEntries(Object.entries(process.env).filter(([name]) => !/^GIT_/i.test(name)));
  env.GIT_CONFIG_NOSYSTEM = '1';
  env.GIT_CONFIG_GLOBAL = process.platform === 'win32' ? 'NUL' : '/dev/null';
  env.GIT_TERMINAL_PROMPT = '0';
  env.GIT_LFS_SKIP_SMUDGE = '1';
  return execFileSync('git', ['-C', directory, '-c', 'core.autocrlf=false', ...args], {
    env, input, encoding: 'utf8', stdio: ['pipe', 'pipe', 'pipe'], windowsHide: true,
  });
}

function checkoutOfficial(workDirectory, mirror, checkout, commit) {
  if (!commitPattern.test(commit)) throw new Error('Official release needs a pinned Git commit');
  git(workDirectory, ['clone', '--no-local', '--no-checkout', '--', mirror, checkout]);
  if (git(checkout, ['cat-file', '-t', commit]).trim() !== 'commit') {
    throw new Error('Official release commit is unavailable');
  }
  git(checkout, ['checkout', '--detach', commit]);
}

function applyPrivatePatch(checkout, patch, allowedFiles) {
  git(checkout, ['apply', '--index', '--3way', '-'], patch);
  const files = git(checkout, ['diff', '--cached', '--name-only', '--no-renames', '-z'])
    .split('\0').filter(Boolean);
  if (!files.length || files.some((file) => !allowedFiles.has(file))) {
    throw new Error('Patch touches files outside the personal build policy');
  }
  const entries = git(checkout, ['ls-files', '-s', '-z', '--', ...files]).split('\0').filter(Boolean);
  if (entries.length !== files.length || entries.some((entry) => !entry.startsWith('100644 '))) {
    throw new Error('A personal patch must leave ordinary, non-executable source files');
  }
  git(checkout, ['-c', 'user.name=TabinetAI Creator Worker', '-c',
    'user.email=creator-worker@example.invalid', '-c', 'commit.gpgsign=false',
    'commit', '--no-verify', '-m', 'Apply personal change']);
}

module.exports = { applyPrivatePatch, checkoutOfficial, digestPattern, git, sha256 };

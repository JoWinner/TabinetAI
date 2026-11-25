const { lstat, readFile, realpath, writeFile } = require('node:fs/promises');
const path = require('node:path');
const { git } = require('./source.cjs');

async function createScopedPatch({ checkout, allowedFiles, author, request }) {
  const sourceRoot = await realpath(checkout);
  const files = (await Promise.all(allowedFiles.map(async (name) => {
    if (typeof name !== 'string' || !/^[A-Za-z0-9_.-]+(?:\/[A-Za-z0-9_.-]+)*$/.test(name)
        || name.split('/').some((part) => part === '.' || part === '..' || part.toLowerCase() === '.git')) {
      throw new Error('Invalid source scope');
    }
    const absolute = path.join(sourceRoot, name);
    const entry = await lstat(absolute).catch(error => {
      if (error.code !== 'ENOENT') throw error;
    });
    if (!entry) return undefined; // An older official base can predate an editable source file.
    if (!entry.isFile() || path.relative(absolute, await realpath(absolute)) !== '') {
      throw new Error('The scoped source must be an ordinary file inside the checkout');
    }
    return { path: name, content: await readFile(absolute, 'utf8') };
  }))).filter(Boolean);
  if (!files.length) throw Error('The official source has no supported patch surface.');

  const result = await author({ request, files: files.map((file) => ({ ...file })) });
  if (!result || typeof result.title !== 'string' || !result.title.trim() || result.title.length > 240
      || typeof result.summary !== 'string' || !result.summary.trim() || result.summary.length > 4000
      || !Array.isArray(result.edits) || !result.edits.length) {
    throw new Error('Creator did not return a scoped patch');
  }
  const updated = new Map(files.map((file) => [file.path, file.content]));
  const changed = new Set();
  for (const edit of result.edits) {
    if (!edit || !updated.has(edit.path) || typeof edit.before !== 'string' || !edit.before
        || typeof edit.after !== 'string' || edit.before === edit.after) {
      throw new Error('Creator attempted an edit outside its source scope');
    }
    const source = updated.get(edit.path);
    const first = source.indexOf(edit.before);
    if (first < 0 || source.indexOf(edit.before, first + 1) >= 0) {
      throw new Error('Creator edit did not identify one exact source location');
    }
    updated.set(edit.path, source.slice(0, first) + edit.after + source.slice(first + edit.before.length));
    changed.add(edit.path);
  }
  for (const name of changed) await writeFile(path.join(sourceRoot, name), updated.get(name), 'utf8');
  const paths = [...changed];
  const patch = Buffer.from(git(checkout, ['diff', '--binary', '--', ...paths]));
  git(checkout, ['restore', '--worktree', '--', ...paths]);
  if (!patch.length) throw new Error('Creator proposed no source change');
  return { patch, title: result.title, summary: result.summary };
}

module.exports = { createScopedPatch };

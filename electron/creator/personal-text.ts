import definition from './personal-text.json';

export const lineCountOperation = 'Count nonblank lines';

export function hasPersonalLineCount() {
  const { capabilities } = definition as { capabilities: unknown };
  if (!Array.isArray(capabilities) || capabilities.length !== 1) return false;
  const [capability] = capabilities;
  return capability && capability.operation === lineCountOperation
    && Array.isArray(capability.steps) && capability.steps.join('|') === 'split-lines|discard-blank|count'
    && capability.steps.length === 3;
}

export function runPersonalLineCount(bytes: Uint8Array) {
  if (!hasPersonalLineCount()) throw new Error('This build does not have the line-count capability.');
  const text = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  if (text.includes('\0')) throw new Error('The saved input must be a UTF-8 text file.');
  return text.split(/\r\n|\r|\n/).filter(line => line.trim()).length;
}

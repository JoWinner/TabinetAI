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
  return countNonblankLines(bytes);
}

export function countNonblankLines(bytes: Uint8Array) {
  return executeTextSteps(['split-lines', 'discard-blank', 'count'], bytes);
}

export function executeTextSteps(steps: readonly string[], bytes: Uint8Array) {
  const text = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  if (text.includes('\0')) throw new Error('The saved input must be a UTF-8 text file.');
  let lines: string[] | undefined;
  let count: number | undefined;
  for (const step of steps) {
    if (step === 'split-lines' && !lines) lines = text.split(/\r\n|\r|\n/);
    else if (step === 'discard-blank' && lines && count === undefined) lines = lines.filter(line => line.trim());
    else if (step === 'count' && lines && count === undefined) count = lines.length;
    else throw Error('Invalid text operation.');
  }
  if (count === undefined) throw Error('The operation did not produce a count.');
  return count;
}

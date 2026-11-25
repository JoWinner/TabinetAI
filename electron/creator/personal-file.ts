import { update } from './personal-checksum.mjs';
import { hasPersonalLineCount, lineCountOperation, runPersonalLineCount } from './personal-text';
import { isChecksumOperation } from '../../shared/creator/checksum';

export function supportsPrivateOperation(operation: string) {
  if (isChecksumOperation(operation)) return typeof update(1, 0) === 'number';
  return operation.trim().toLowerCase() === lineCountOperation.toLowerCase() && hasPersonalLineCount();
}

export function personalFileOutput(operation: string, input: Uint8Array) {
  if (!supportsPrivateOperation(operation)) throw Error('The selected version does not implement this operation.');
  if (isChecksumOperation(operation)) {
    let state = 1;
    for (const byte of input) state = update(state, byte)! >>> 0;
    const checksum = state.toString(16).padStart(8, '0');
    return { name: 'adler32.txt', content: checksum, result: 'Adler-32 checksum: ' + checksum };
  }
  const result = 'Nonblank lines: ' + runPersonalLineCount(input);
  return { name: 'line-count.txt', content: result + '\n', result };
}

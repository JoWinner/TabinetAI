export const checksumOperation = 'Adler-32 checksum';

export function isChecksumOperation(operation: string) {
  return /\badler[ -]?32\b/i.test(operation) && /\bchecksum\b/i.test(operation);
}

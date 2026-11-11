/** Old saved goals and visits can predate timestamp persistence. */
export function savedDate(value: unknown): string {
  if (typeof value !== 'string' || !value.trim()) return 'Date unavailable';
  const date = new Date(value);
  return Number.isFinite(date.getTime()) ? date.toLocaleString() : 'Date unavailable';
}

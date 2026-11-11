import { session } from 'electron';

const prepared = new Map<string, Promise<void>>();
const closing = new Map<string, Promise<void>>();

/** Each Minion owns one persistent Chromium profile, including its popup tabs. */
export function spacePartition(id: string): string {
  if (typeof id !== 'string' || !/^[a-zA-Z0-9-]{1,100}$/.test(id)) throw Error('The Space identifier is invalid.');
  return `persist:tabinet-space-${id}`;
}

async function initialize(id: string, url: string, shareSession: boolean, sourcePartition?: string): Promise<void> {
  const destination = session.fromPartition(spacePartition(id));
  if (!shareSession) return;
  const initial = new URL(url);
  // Custom examples and blank tabs still get isolated sessions, but have no
  // website sign-in state to seed. Later navigations never copy more cookies.
  if (!['http:', 'https:'].includes(initial.protocol)) return;
  if (initial.username || initial.password) throw Error('Use a website address without embedded credentials.');
  if (sourcePartition !== undefined && (typeof sourcePartition !== 'string' || sourcePartition.length > 200 || sourcePartition.includes('\0'))) throw Error('The source browser profile is invalid.');
  const source = sourcePartition ? session.fromPartition(sourcePartition) : session.defaultSession;
  if (source === destination) throw Error('Choose a source browser profile outside this Space.');
  try {
    // The URL filter limits the snapshot to cookies applicable to this initial
    // host and path. No profile files, localStorage or password store are read.
    const cookies = await source.cookies.get({ url: initial.href });
    if (cookies.length > 500) throw Error('Too many cookies');
    const hostname = initial.hostname.toLowerCase();
    for (const cookie of cookies) {
      const domain = (cookie.domain || '').replace(/^\./, '').toLowerCase();
      const domainMatches = cookie.hostOnly ? domain === hostname : domain === hostname || hostname.endsWith(`.${domain}`);
      if (!domain || !domainMatches || (cookie.secure && initial.protocol !== 'https:')) continue;
      if (cookie.expirationDate !== undefined && cookie.expirationDate <= Date.now() / 1000) continue;
      const details: Electron.CookiesSetDetails = {
        url: initial.origin + (cookie.path || '/'),
        name: cookie.name, value: cookie.value,
        path: cookie.path || '/', secure: cookie.secure, httpOnly: cookie.httpOnly,
        sameSite: cookie.sameSite,
      };
      // Omitting domain preserves host-only cookies and __Host- restrictions.
      if (cookie.hostOnly === false || cookie.domain?.startsWith('.')) details.domain = cookie.domain;
      if (cookie.expirationDate !== undefined) details.expirationDate = cookie.expirationDate;
      await destination.cookies.set(details);
    }
    await destination.cookies.flushStore();
  } catch {
    // Cookie values must never enter provider-visible error messages.
    throw Error('The website sign-in snapshot could not be copied into this Space. Start a separate Space or sign in there manually.');
  }
}

/** Optional cookie sharing is a one-time snapshot, never a live connection. */
export function prepareSpace(id: string, url: string, shareSession: boolean, sourcePartition?: string): Promise<void> {
  spacePartition(id);
  if (typeof shareSession !== 'boolean') return Promise.reject(Error('Choose whether this new Space receives a website sign-in snapshot.'));
  if (closing.has(id)) return Promise.reject(Error('This Space is closing.'));
  const previous = prepared.get(id);
  if (previous) return previous;
  const operation = initialize(id, url, shareSession, sourcePartition).catch(async error => {
    // This initialization has not published a usable Space. Remove any partial
    // cookie snapshot before permitting a fresh, explicitly isolated retry.
    const target = session.fromPartition(spacePartition(id));
    try {
      await target.clearStorageData({ storages: ['cookies'] });
      await target.cookies.flushStore();
    } catch {
      throw Error('The unfinished sign-in snapshot could not be cleared. Close this Space before retrying.');
    }
    if (prepared.get(id) === operation) prepared.delete(id);
    throw error;
  });
  prepared.set(id, operation);
  return operation;
}

/** Call only after the last tab in this Space is explicitly closed/deleted. */
export function disposeSpace(id: string): Promise<void> {
  const partition = spacePartition(id);
  const previous = closing.get(id);
  if (previous) return previous;
  const operation = (async () => {
    try { await prepared.get(id); } catch { /* Clear a partial snapshot too. */ }
    const target = session.fromPartition(partition);
    await Promise.all([target.clearStorageData(), target.clearCache(), target.clearAuthCache()]);
    await target.cookies.flushStore();
    prepared.delete(id);
  })();
  closing.set(id, operation);
  operation.finally(() => closing.delete(id)).catch(() => {});
  return operation;
}

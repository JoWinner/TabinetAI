import '../electron/profile';
import { app, BrowserWindow, session } from 'electron';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { spacePartition, prepareSpace, disposeSpace } from '../electron/master/spaces';
import { locate, performPage } from '../electron/master/page';

app.on('window-all-closed', () => {});
app.commandLine.appendSwitch('host-resolver-rules', 'MAP spaces.test 127.0.0.1');
app.commandLine.appendSwitch('no-proxy-server');
const restart = process.env.TABINET_SPACES_RESTART === '1';
const stateFile = path.join(process.env.TABINET_PROFILE!, 'spaces-check-port.json');
const openWindows: BrowserWindow[] = [];
const firstId = 'check-first', secondId = 'check-second', sourceId = 'check-source-partition';
const watchdog = setTimeout(() => { console.error('Space isolation check timed out'); app.exit(1); }, 45000);
const server = createServer((_request, response) => {
  response.setHeader('Content-Type', 'text/html');
  response.end('<!doctype html><title>Owned Space fixture</title><label>Fixture input <input id="input" aria-label="Fixture input"></label><output id="result"></output><script>document.querySelector("input").addEventListener("input",event=>{document.querySelector("output").textContent=event.target.value;localStorage.setItem("input",event.target.value)})</script>');
});
function windowFor(partition?: string) {
  const window = new BrowserWindow({ show: false, focusable: !partition, width: 500, height: 320, webPreferences: { partition, backgroundThrottling: false, nodeIntegration: false, contextIsolation: true } });
  openWindows.push(window); return window;
}
async function cookie(partition: string | undefined, name: string) {
  return (await (partition ? session.fromPartition(partition) : session.defaultSession).cookies.get({ name }))[0];
}
app.whenReady().then(async () => {
  let code = 0;
  try {
    const port = restart ? JSON.parse(readFileSync(stateFile, 'utf8')).port : 0;
    await new Promise<void>(resolve => server.listen(port, '127.0.0.1', resolve));
    const actualPort = (server.address() as { port: number }).port;
    const url = `http://spaces.test:${actualPort}/app/start`;
    assert.throws(() => spacePartition('../user-profile'), /Space|space|invalid/i);
    assert.throws(() => spacePartition('persist:default'), /Space|space|invalid/i);
    const firstPartition = spacePartition(firstId), secondPartition = spacePartition(secondId);
    assert.notEqual(firstPartition, secondPartition);
    assert.equal(session.fromPartition(firstPartition).isPersistent(), true);
    if (!restart) {
      writeFileSync(stateFile, JSON.stringify({ port: actualPort }));
      const expiry = Math.floor(Date.now() / 1000) + 3600;
      await session.defaultSession.cookies.set({ url, name: 'auth', value: 'original-user-session', httpOnly: true, sameSite: 'strict', expirationDate: expiry, path: '/app' });
      await session.defaultSession.cookies.set({ url: `http://elsewhere.test:${actualPort}/`, name: 'unrelated', value: 'must-not-copy', expirationDate: expiry });
      await session.defaultSession.cookies.set({ url, name: 'root-cookie', value: 'root-user', expirationDate: expiry, path: '/' });
      await session.defaultSession.cookies.set({ url, name: 'other-path', value: 'not-applicable-here', expirationDate: expiry, path: '/admin' });
      await prepareSpace(firstId, url, false);
      await prepareSpace(secondId, url, true);
      assert.equal(await cookie(firstPartition, 'auth'), undefined, 'Default isolated spaces must not receive user authentication.');
      const shared = await cookie(secondPartition, 'auth');
      assert.equal(shared?.value, 'original-user-session');
      assert.equal(shared?.httpOnly, true); assert.equal(shared?.sameSite, 'strict'); assert.equal(shared?.path, '/app');
      assert.equal(shared?.expirationDate, expiry);
      assert.equal(await cookie(secondPartition, 'unrelated'), undefined, 'Snapshot must not copy unrelated site credentials.');
      assert.equal(await cookie(secondPartition, 'other-path'), undefined, 'Snapshot must not expand the initial URL’s cookie-path access.');
      const user = windowFor(), first = windowFor(firstPartition), second = windowFor(secondPartition);
      await Promise.all([user.loadURL(url), first.loadURL(url), second.loadURL(url)]);
      user.showInactive();
      await user.webContents.executeJavaScript('document.querySelector("input").value="user remains here";document.querySelector("input").focus();localStorage.setItem("owner","user")');
      const userFocused = user.isFocused();
      assert.equal(await first.webContents.executeJavaScript('localStorage.getItem("owner")'), null);
      assert.equal(await second.webContents.executeJavaScript('localStorage.getItem("owner")'), null, 'Cookie sharing must never copy user localStorage.');
      await Promise.all([
        (async () => { await locate(first.webContents, '#input'); await performPage(first.webContents, { type: 'type', target: '#input', text: 'first isolated task' }); })(),
        (async () => { await locate(second.webContents, '#input'); await performPage(second.webContents, { type: 'type', target: '#input', text: 'second isolated task' }); })(),
      ]);
      assert.equal(await first.webContents.executeJavaScript('document.querySelector("output").textContent'), 'first isolated task');
      assert.equal(await second.webContents.executeJavaScript('document.querySelector("output").textContent'), 'second isolated task');
      assert.equal(await user.webContents.executeJavaScript('document.querySelector("input").value'), 'user remains here');
      assert.equal(await user.webContents.executeJavaScript('document.activeElement.id'), 'input');
      assert.equal(user.webContents.getURL(), url); assert.equal(user.isFocused(), userFocused); assert.equal(user.isVisible(), true);
      assert.equal(first.isVisible(), false); assert.equal(second.isVisible(), false);
      await session.fromPartition(secondPartition).cookies.set({ url, name: 'auth', value: 'space-diverged', httpOnly: true, expirationDate: expiry, path: '/app' });
      await session.defaultSession.cookies.set({ url, name: 'auth', value: 'user-diverged', httpOnly: true, expirationDate: expiry, path: '/app' });
      await prepareSpace(secondId, url, true);
      assert.equal((await cookie(secondPartition, 'auth'))?.value, 'space-diverged', 'Retries must never resnapshot a changed user session.');
      assert.equal((await cookie(undefined, 'auth'))?.value, 'user-diverged', 'Space cookies must never sync back into the user session.');
      const source = session.fromPartition('persist:owned-source');
      await source.cookies.set({ url, name: 'source-only', value: 'explicit-source', expirationDate: expiry });
      await prepareSpace(sourceId, url, true, 'persist:owned-source');
      assert.equal((await cookie(spacePartition(sourceId), 'source-only'))?.value, 'explicit-source');
      assert.equal(await cookie(spacePartition(sourceId), 'auth'), undefined, 'Explicit source partition must not also copy the default session.');
      await disposeSpace(sourceId);
      assert.equal((await source.cookies.get({ name: 'source-only' }))[0]?.value, 'explicit-source', 'Disposal must leave the source profile untouched.');
      const failedId = 'check-failed-snapshot';
      await session.fromPartition(spacePartition(failedId)).cookies.set({ url, name: 'unfinished-snapshot', value: 'owned-fixture-only', expirationDate: expiry });
      await assert.rejects(prepareSpace(failedId, url, true, spacePartition(failedId)), /source browser profile/i);
      assert.equal(await cookie(spacePartition(failedId), 'unfinished-snapshot'), undefined, 'Failed initialization must clear partial destination cookies before allowing a retry.');
      await prepareSpace(failedId, url, false);
      assert.equal(await cookie(spacePartition(failedId), 'auth'), undefined, 'A failed sign-in snapshot must permit an explicit isolated retry.');
      const invalidUrlId = 'check-invalid-snapshot-url';
      await assert.rejects(prepareSpace(invalidUrlId, 'invalid url', true), /Invalid URL/i);
      await prepareSpace(invalidUrlId, url, false);
      await Promise.all([disposeSpace(failedId), disposeSpace(invalidUrlId)]);
      await Promise.all([session.fromPartition(firstPartition).cookies.flushStore(), session.fromPartition(secondPartition).cookies.flushStore(), session.defaultSession.cookies.flushStore()]);
      session.fromPartition(firstPartition).flushStorageData(); session.fromPartition(secondPartition).flushStorageData();
      console.log('Space check passed: default isolation, explicit site-cookie snapshot, concurrent same-origin typing, unchanged visible user field/focus/tab, private localStorage and divergent sessions.');
    } else {
      const first = windowFor(firstPartition), second = windowFor(secondPartition);
      await Promise.all([first.loadURL(url), second.loadURL(url)]);
      assert.equal(await first.webContents.executeJavaScript('localStorage.getItem("input")'), 'first isolated task');
      assert.equal(await second.webContents.executeJavaScript('localStorage.getItem("input")'), 'second isolated task');
      assert.equal((await cookie(secondPartition, 'auth'))?.value, 'space-diverged');
      first.destroy(); second.destroy();
      await disposeSpace(secondId);
      assert.equal(await cookie(secondPartition, 'auth'), undefined);
      const fresh = windowFor(secondPartition); await fresh.loadURL(url);
      assert.equal(await fresh.webContents.executeJavaScript('localStorage.getItem("input")'), null, 'Closing a Space must clear only that Space’s persisted web data.');
      assert.equal((await cookie(undefined, 'auth'))?.value, 'user-diverged');
      await disposeSpace(firstId);
      console.log('Space restart check passed: per-Space cookies/localStorage survive app restart, explicit disposal clears only the closed Space.');
    }
  } catch (error) { code = 1; console.error(error); }
  finally {
    clearTimeout(watchdog);
    for (const window of openWindows) if (!window.isDestroyed()) window.destroy();
    server.close();
    if (code) app.exit(code); else app.quit();
  }
});

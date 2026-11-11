import assert from 'node:assert/strict';
import { windows, observe, identity, perform, disposeDesktop } from '../electron/master/desktop';
import { startDesktopFixture } from './desktop-fixture';

// An owned native window proves that the adapter causes actual application changes.
// It never selects, clicks, or edits any other application on this machine.
async function main() {
  if (process.platform !== 'win32') throw Error('Desktop check requires Windows.');
  const fixture = await startDesktopFixture();
  const child = fixture.child;
  const signal = new AbortController().signal;
  try {
    let windowId = '';
    for (let attempt = 0; attempt < 35; attempt++) {
      windowId = (await windows()).find(window => window.title === fixture.title)?.id || '';
      if (windowId) break;
      if (child.exitCode !== null) throw Error('Fixture exited before readiness.');
      await new Promise(resolve => setTimeout(resolve, 200));
    }
    assert.ok(windowId, 'Owned fixture must be discoverable.');
    const first = await observe(windowId, signal);
    assert.equal(first.completeness?.scope, 'desktop', 'Native observations must declare their coverage.');
    assert.equal(typeof first.completeness?.complete, 'boolean');
    assert.ok(!JSON.stringify(first).includes('PRIVATE_EDIT_VALUE'), 'Edit values must not be observed.');
    assert.ok(!JSON.stringify(first).includes('PRIVATE_PASSWORD'), 'Passwords must not be observed.');
    const control = (name: string) => { const result = first.controls.find(item => item.name === name); assert.ok(result, `Missing fixture control ${name}: ${first.controls.map(item => `${item.role}:${item.name}`).join(', ')}`); return result.selector; };
    const edit = control('checkInput');
    const button = control('Apply fixture');
    const editIdentity = await identity(windowId, edit, signal);
    await assert.rejects(perform(windowId, { type: 'type', target: edit, text: 'wrong identity' }, 'stale', signal), /changed|stale/i);
    const typed = await perform(windowId, { type: 'type', target: edit, text: 'native success' }, editIdentity.identity, signal);
    assert.equal(typed.delivery, 'delivered_verified'); assert.equal(typed.verification.scope, 'element_value'); assert.equal(typed.verification.applicationCommit, 'not_verified');
    const clicked = await perform(windowId, { type: 'click', target: button }, (await identity(windowId, button, signal)).identity, signal);
    assert.equal(clicked.delivery, 'delivered_unverified'); assert.equal(clicked.retry, 'unsafe', 'An invoked button must not be replayed merely because its business outcome is unverified.');
    assert.ok((await observe(windowId, signal)).text.includes('Applied: native success'), 'Native button must read the edited value and update its visible label.');
    const password = first.controls.find(item => item.inputType === 'password');
    assert.ok(password);
    const passwordIdentity = await identity(windowId, password.selector, signal);
    assert.equal(passwordIdentity.password, true);
    await assert.rejects(perform(windowId, { type: 'type', target: password.selector, text: 'forbidden' }, passwordIdentity.identity, signal), /password/i);
    const choice = control('Choice 3');
    await perform(windowId, { type: 'select', target: choice, value: 'Choice 3' }, (await identity(windowId, choice, signal)).identity, signal);
    let selectedText = '';
    for (let attempt = 0; attempt < 10; attempt++) {
      selectedText = (await observe(windowId, signal)).text;
      if (selectedText.includes('Selected: Choice 3')) break;
      await new Promise(resolve => setTimeout(resolve, 100));
    }
    assert.ok(selectedText.includes('Selected: Choice 3'), `Native selection must update its label: ${selectedText}`);
    const list = control('Fixture choices');
    assert.equal(first.controls.find(item => item.selector === list)!.inputType, 'scrollable', 'Runtime must be able to discover the native scroll container.');
    await perform(windowId, { type: 'scroll', target: list, direction: 'down' }, (await identity(windowId, list, signal)).identity, signal);
    let scrolled = await observe(windowId, signal);
    for (let attempt = 0; attempt < 10 && !scrolled.controls.some(item => /^Choice \d+$/.test(item.name) && Number(item.name.slice(7)) >= 10); attempt++) {
      await new Promise(resolve => setTimeout(resolve, 100));
      scrolled = await observe(windowId, signal);
    }
    assert.ok(scrolled.controls.some(item => /^Choice \d+$/.test(item.name) && Number(item.name.slice(7)) >= 10), 'Native scrolling must expose options previously outside the visible viewport.');
    const replace = scrolled.controls.find(item => item.name === 'Replace fixture control')!.selector;
    await perform(windowId, { type: 'click', target: replace }, (await identity(windowId, replace, signal)).identity, signal);
    await assert.rejects(identity(windowId, button, signal), /changed|stale|unavailable/i);
    const cancelled = new AbortController();
    const pending = observe(windowId, cancelled.signal);
    cancelled.abort();
    await assert.rejects(pending, /cancel/i);
    await assert.rejects(observe(windowId, signal), /changed|stale|selected|session/i);
    const rebound = (await windows()).find(window => window.title === fixture.title);
    assert.ok(rebound);
    await fixture.stop();
    await assert.rejects(observe(rebound.id, signal), /changed|closed|unavailable/i);
    console.log('Desktop native check passed: actual edit/invoke/selection/scroll, private-value exclusion, stale identity/control/window rejection, cancellation and stale-session rejection.');
  } finally {
    disposeDesktop();
    await fixture.stop();
  }
}
main().catch(error => { disposeDesktop(); console.error(error); process.exitCode = 1; });

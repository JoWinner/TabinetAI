# Research recovery, completion, and cursor lifecycle

The owner's export `tabinet-15a8d816.md` and screenshots show three stopped research assignments, an unresolved dependent comparison, and title-only Working cards. Their actual saved profile was not edited by these checks.

## Diagnosed and changed

- Public Logitech DOM uses a heading button with `data-analytics-title="specs-open-close"` and no ARIA disclosure attributes. Target's Specifications button uses `href="#Specifications-accordion-scroll-id"` with `aria-expanded`, without `aria-controls`. Both shapes were rejected by the previous research classifier. The classifier now recognizes these evidenced presentation shapes and Target's product-details expansion control, while refusing submit, purchase, login, unproven buttons and suspicious mutation handlers. Leader receives host-computed reading metadata; execution still reclassifies the actual node.
- Refused research input now returns an exact-control, no-delivery error that Leader can recover from using another permitted route. Existing repeated-failure and replay protections remain.
- Research and workspace assignments now receive completion review. Original user requests, exact identity/fallback requirements, captured evidence, actual board tasks and workspace inventory accompany the review. Proposed results are explicitly provisional. Failed review keeps the worker unfinished and blocks dependent assignments. A changed source or workspace outcome can reset repeated unsuccessful completion checks.
- Board context explicitly includes each current worker's task and its dependencies, including tasks beyond the ordinary 100-card preview. This avoids introducing a completion-review ceiling for larger goals and cannot import another goal's task.
- Existing tracking cards retain partial results and captured source evidence during work, failure and retry. Failed cards move to Attention; stopped/manual work has corresponding lanes. Loading a saved failed goal rebuilds stale tracking cards before retry. Goals with tracking disabled do not gain unsolicited cards. Markdown retains partial evidence when the latest result is empty.
- Incomplete summaries are labeled as incomplete and receive actual partial source evidence, rather than treating an unverified proposed result as an established finding. Their prompt requires missing deliverables/blockers and avoids unsupported recommendations.
- The action cursor previously had no expiration or terminal cleanup. It now expires, ignores delayed rendering requests after its deadline, checks cancellation and is cleared on pause, stop, terminal worker states and run termination. This addresses a demonstrated stale-indicator defect; the owner's late cursor alone does not prove that browser input occurred after the summary.
- Target positioning uses Chromium's native scrolling for top-level/shadow controls before live hit-testing. This avoids relying on a page's overridable `scrollIntoView`. Covered/stale controls still refuse input.

## Focused checks

The relevant assertions were observed failing before their fixes.

- `node scripts/research-controls-check.cjs`: passed actual Chromium input for the measured Logitech/Target control shapes; hidden-before/revealed-after facts; icon dismissal; mutation/submit/login/unknown-control refusal; host metadata; off-screen targeting with a page-overridden scroll method; cursor expiry, explicit cleanup and delayed canceled cursor rendering.
- `node scripts/research-recovery-check.cjs`: passed safe route recovery after refusal; intermediate Kanban findings; rejection of incomplete source facts and incomplete recommendation; independently checked source results before dependency release; zero purchase effects; unresolved facts remain Attention and never release the comparison; saved title-only Working card repaired on reopening without retry.
- `node scripts/goal-scope-check.cjs`: passed goal isolation, personal/legacy preservation, scoped CRUD and restart persistence, plus retained long partial findings, honest failure lanes, retry preservation, no unsolicited tracking card and Markdown evidence preservation. A 105-card fixture verifies that a late worker's own task stays available to completion review. This is not a worker load test. Expected cross-goal IPC refusals are negative assertions.
- `node scripts/goal-research-check.cjs`: passed the rendered two-goal flow, three independent offer/specification/capture workers, their dependent recommendation, scoped Kanban selection, earlier-goal preservation and forbidden input refusal. The board was visually reviewed. Hidden-window capture produced stale compositor frames; the final visual review used an inactive visible test window and CDP capture, without changing production styles.
- Production TypeScript and renderer/main/preload build passed. Existing warnings concern Browserslist age, bundle size and a dependency's eval usage.

## Live-site evidence and limits

`output/research-controls/live.json` contains the original public DOM observations from both Logitech pages and Target. An isolated, visible live test subsequently opened the M240 specifications drawer using trusted input and observed its battery, connectivity and compatibility text (`output/research-controls/live-after.json`). The M325S interaction did not demonstrate a revealed drawer within its initial short observation; Target's full-load attempt timed out. A subsequent bounded usable-page probe stalled and exited unsuccessfully. These are not a successful three-product research run. No paid model or the owner's saved Logitech goal was exercised, and no purchase or sign-in was performed.

The runnable Windows directory is `release/research-recovery-2026-11-05/win-unpacked/Tabinet.exe`; retain its adjacent resources and close the older preview before launching it. The package uses the same saved preview profile. A separate packaged-executable UI smoke check was not run.

`node node_modules/electron-builder/cli.js --win --dir --publish never --config.directories.output=release/research-recovery-2026-11-05` completed successfully. ASAR inspection confirmed the entrypoint and byte-for-byte equality with the final built main, preload, renderer HTML, JavaScript and CSS. Archive metadata and the built main SHA-256 are recorded in `output/research-recovery-check/package.json`.

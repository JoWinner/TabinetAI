# Goal columns, scoped Kanban, and research recovery — 2026-11-05

Implemented in the existing Tabinet browser interface with three parallel agents and integration review.

## Changes

- New Goal immediately creates and selects a persistent, empty goal column before a request is submitted or an AI call is made. The plan supplies its eventual title. Each runtime retains its own goal ownership and pending writes while background goals continue.
- Browser Minion tabs and findings belong to their goal. Kanban uses the existing modal with a Goal selector; display, model context, task creation, editing, ordering, and moves respect goal ownership. Foreign goal mutations are rejected.
- Known legacy Minion columns and tracking tasks migrate using saved ownership. Unattributable personal/legacy work remains accessible as Personal & earlier tasks. Existing Space, device, identity, and personal-tab settings are preserved.
- Read-only research may use host-verified presentation controls to dismiss promotions and expand specifications. Purchases, disguised mutation controls, sign-in, submissions, text entry, and arbitrary coordinate mutations remain refused.
- Observation and trusted-input target lookup now share the same control query, fixing SUMMARY targets that were observed but could not be clicked. Closed details do not expose hidden specification text as observed evidence.

## Focused verification

- `node scripts/goal-scope-check.cjs` — passed real Electron ownership, concurrent goal writes, scoped manual CRUD/order, foreign-goal refusal, deterministic legacy migration, preserved personal work/device/Space settings, and persistence across a second Electron process.
- `node scripts/goal-research-check.cjs` — passed the rendered app using its production renderer/preload and a deterministic local provider. Actual New Goal button creates a column without an AI call. Three independent Chromium research workers dismiss three offers (including an icon-only close), open three specification disclosures through trusted input, capture visible facts, and write their own tasks. The dependent fourth worker receives all three findings and only the current goal's board. All four finish. Two goal groups, four current-goal tasks, one earlier-goal task, and goal-switch preservation are asserted. Purchase and disguised mutation attempts are refused; the fixture receives zero unsafe requests.
- Kanban transition completion, panel opacity, and actual pointer access to the Goal selector were verified. The resulting screenshot was visually reviewed: `output/playwright/goal-research-board.png`. Structured results are in `output/goal-research-check/result.json`.
- `npm run build:app` — passed TypeScript checks and production renderer/main/preload builds. Build warnings concern stale Browserslist data, bundle size, and an existing dependency's eval usage.
- `npx --no-install electron-builder --win --dir --publish never --config.directories.output=release/goal-fixes-2026-11-05` — passed. Runnable directory build: `release/goal-fixes-2026-11-05/win-unpacked/Tabinet.exe`. ASAR inspection confirmed the main entrypoint, goal-isolation guards, and byte-for-byte equality with the current built main, preload, and renderer entry HTML. Keep adjacent resources with the executable. A separate packaged-executable UI smoke check was not run; the integrated Electron check uses the production renderer/preload and source-bundled runtime.

Close the older Tabinet preview before opening the new executable: both packaged builds use the same saved preview profile. Packaging used a new output directory and did not overwrite the running older build.

The external Logitech research goal was not rerun against live retailer pages or a paid model. The local integration result proves the exercised controls, ownership, and dependency flow; it does not assert that every external popup is supported or that the owner's saved goal has completed. Select that saved goal and retry unfinished Minions in the updated app.

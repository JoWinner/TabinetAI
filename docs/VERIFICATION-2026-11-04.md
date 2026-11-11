# Execution reliability — 2026-11-04

Implemented in the existing Electron browser architecture with three parallel implementers and targeted integration review.

## Behavior

- Browser actions produce receipts with exact worker/Space/tab attribution, delivery/retry classification and scoped verification. Element-value verification does not claim application persistence.
- Shared actions resolve their target independently in each Minion. Reordered, duplicate, conflicting and missing controls cannot silently become another control by position. Individual duplicate-name targeting also refuses before input.
- Failed operations that may have been delivered retain opaque replay guards through retry/state restoration. Navigation, viewport and identity changes mark possible delivery before mutation. Manual takeover before input records non-delivery.
- Observations report omitted text, controls, facts, shadow roots and frames. Incomplete observations cannot silently teach/reuse complete-page recipes or substitute for another worker's complete observation.
- Completion review receives actual receipts and fresh page evidence; partial observations do not prove absence or exhaustive coverage. Existing approval, stop, takeover, independent-Space and unlimited-budget behavior is retained.
- Markdown and JSON exports preserve delivery evidence. Provider-visible receipts exclude entered text and sanitize failure detail.
- The bundled Windows desktop helper reports coverage and delivery, verifies text readback, and retains exact native target checks.

## Focused checks

- `node scripts/browser-core-check.cjs`: passed real Chromium input, stale/duplicate targets, cancellation before/after dispatch, exactly-once click, private-value exclusion, frames/shadows, viewports, upload and incomplete observations.
- `node scripts/runtime-safety-check.cjs`: passed semantic routing for reordered/duplicate/missing/partial/conflicting targets and privacy-safe retry keys.
- `node scripts/leader-workflow-check.cjs`: passed three independent Spaces, distinct own inputs, exactly-once commits, four scout decisions/eight follower reuses, twelve persisted workflow reuses, attributed receipts, uncertain navigation, manual takeover and cancellation/replay persistence.
- `node scripts/execution-evidence-check.cjs`: passed incomplete recipe exclusion, observation-sharing boundaries, evidence in Leader context and exports.
- `node scripts/spaces-check.cjs`: passed concurrent same-origin typing without changing the user's field/focus, separate cookies/localStorage, restart persistence and targeted disposal.
- `node scripts/desktop-check.cjs`: passed actual owned Windows fixture, text/invoke/selection/scroll, stale targets/windows, private-value exclusion, cancellation and receipt/coverage semantics.
- `node scripts/desktop-adapter-check.cjs`: passed mock native-process contract, executable hash pinning, exact process generation, stable read-only fact selectors, argv isolation, partial trees, missing/uncertain dispositions and cancellation.
- `npm run build:app`: passed TypeScript checks and production renderer/main/preload builds.

`node scripts/product-check.cjs` passed the integrated rendered-app flow: streamed goal, approach/action approvals, stale-target refusal and fresh approval, selective retry, actual typing/selection/click, grounded summary, download/export, receipt attribution and restart persistence, dependencies, manual takeover/resume, stop invalidating approval, workspace/Kanban changes, read reuse, isolated source-tab copy, popup permissions, selected budget boundary and unobserved-URL approval. Two fixture expectations were corrected: stale targets now safely request fresh approval, and the independent dependency fixture now renders the independent outcome that its completion oracle expects. Receipt persistence compares JSON-serialized evidence because JSON omits undefined optional properties.

No broad suite or external paid AI request was needed. `npx --no-install electron-builder --win --dir --publish never` passed and produced `release/2.0.0-alpha.2/win-unpacked/Tabinet.exe`. The packaged ASAR was inspected to confirm its entrypoint and inclusion of the pinned desktop adapter and delivery-evidence implementation. This is a runnable Windows directory build; keep its adjacent resources with the executable. The integrated rendered-app check used the same built renderer/preload and source-bundled main runtime; a separate packaged-executable UI smoke check was not run.

## Optional agent-desktop sidecar

Existing Windows native automation remains the default. To select the optional adapter, set `TABINET_AGENT_DESKTOP_BIN` to an absolute native executable path and `TABINET_AGENT_DESKTOP_SHA256` to its trusted SHA-256 digest before starting Tabinet. The adapter uses the agent-desktop 1.1.0 CLI contract. Keep the platform helper beside the executable as required by upstream. Invalid explicit configuration refuses instead of silently changing engines. There are no automatic downloads and no headed/OS-pointer fallback.

The optional adapter uses list-windows, snapshot, get, click, set-value, select and scroll. It runs separately from browser Spaces and does not introduce a browser worker ceiling. Actual upstream binary/native-app comparison was not run because agent-desktop is not installed. The existing native Windows helper was exercised against a disposable owned fixture. A 100-worker load test and macOS/Linux live desktop validation were not run.

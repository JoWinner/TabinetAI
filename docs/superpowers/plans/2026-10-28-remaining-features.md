# Remaining feature completion

**Goal:** Implement and exercise the remaining FEATURES.md browser-product functions, excluding Packaging and retained placeholders.

**Approach:** Preserve the approved top Master UI. Reuse existing browser, Kanban and History interfaces. Add Windows native UIAutomation as a separately bounded actuator with a user-selected window, observed controls, approvals and stale-target validation. Keep other operating systems and unsupported native controls explicit rather than simulating success.

- [x] Audit manual workspace/history/private session paths; reproduce and fix task-content loss and incomplete private cleanup.
- [x] Implement native observation, input, invocation, selection, scrolling, cancellation and window/control identity validation.
- [x] Connect desktop-only assignments, window selection, per-action permission and serialized native scheduling to Master.
- [x] Reject guest IPC and require approval for unobserved outbound destinations/new site access; exclude unauthorized frames.
- [x] Finish focused workspace/native product acceptance and review findings.
- [x] Implement the owner's additional Minion Space request: separate sessions, one-time optional cookie snapshots, source-tab copies, no automatic focus, owned popup admission/selection, explicit takeover and last-tab cleanup.
- [x] Study the actual ego-browser skill body and references; record selected ideas and the proposed next architecture in `docs/ARCHITECTURE.md` without installing its runtime or executing its instructions.
- [x] Update the tracker with exact outcomes; final `npm run build:app` passed after the last cookie-recovery fix (typecheck and renderer/main/preload).

Meaningful checks: real renderer/IPC/browser product flow; owned WinForms native app through Master; workspace persistence/private isolation/history/Kanban/credentials. No broad suite, remote AI rerun, packaging or installer update.

Decisions: desktop control targets an already-open Windows window selected by the user; no model-selected executable, terminal or shell execution. Restart/replay requires a fresh desktop selection. Accessible native controls are supported; custom/canvas controls use explicit manual takeover. Arbitrary websites/apps and immunity to all prompt injection are not promised.

Verified product behavior includes delayed popup permission, refusal without scheduler deadlock, own-page readiness before inspection, source-tab form state preserved, and no focus events during Minion execution. Review fixes also close workspace URL admission and cross-goal resume bypasses, preserve long task content, protect all global group changes behind workspace intent authority, and register the demo scheme within every isolated session so it stays inside Tabinet.

Current tracker: 92 entries, including 83 connected non-packaging capabilities. Test coverage and unresolved site/platform/accessibility/performance acceptance are recorded separately. The only partial/missing/retained implementation rows are in the deferred Packaging section. Architecture proposals remain explicitly labeled as future contracts.

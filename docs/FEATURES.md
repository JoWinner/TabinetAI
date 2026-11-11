# Tabinet development and acceptance tracker

Updated 2026-10-28 against the working tree. This is the current Master / Leader / Minions product, using browser columns, the existing Kanban modal, and History. The earlier Lab/Missions interface is preserved reference work, not the approved product direction.

Use this file as the feature inventory and acceptance backlog. Code existing is not proof that a feature works on arbitrary websites. A completed example is not a production-readiness claim.

The audit tracks **92 items**: **86 present**, **1 partial**, **2 missing**, **0 proposed**, and **3 retained**. Packaging rows remain deferred. Test status is separate from code presence.

## Reading and maintaining the tracker

Development: **Present** = connected in the current product; **Partial** = usable foundation with stated gaps; **Missing** = needed for the intended product but absent; **Proposed** = optional idea, not an agreed commitment; **Retained** = older code outside the current flow.

Test evidence: **Checked** = exercised by the focused check in this change; **Review** = implementation inspected, acceptance still needs execution; **Pending** = implementation/acceptance pending. These are separate from development status.

For every change, reference its feature IDs, update development and test status separately, and record the command/scenario and result. For bug reports include the ID, goal, site, expected/actual behavior, and reproduction steps. Do not mark a feature complete merely because its button or type exists.

## Master conversation and unobstructed browser use

Evidence: `src/master/MasterDock.tsx`, `src/master/context.tsx`, `src/master/master.css`, `src/components/Navbar.tsx`.

| ID | Feature / function | Development | Test | Acceptance / remaining work |
| --- | --- | --- | --- | --- |
| UI-01 | Fully hide/show Master | Present | Checked | Starts hidden; top Master button opens/closes chat; X and Escape hide it. |
| UI-02 | Recover browser space | Present | Checked | Hidden chat leaves no bottom overlay or large reserved padding. |
| UI-03 | Live activity beside top Master button | Present | Checked | Uses actual runtime updates; completion and current message remain visible while hidden. |
| UI-04 | Top Minion progress and counts | Present | Checked | Actual completion counts and individual activity; full conversation opens from the header. Background goals needing a decision are surfaced there. |
| UI-05 | Pause/resume/stop from top bar | Present | Checked | Header controls work with chat hidden; focused checks exercise pause/resume and stop invalidation. |
| UI-06 | Hidden approach, clarification and permission notices | Present | Checked | Approach and consequential-action requests stay hidden until opened; hiding never grants approval. Clarification uses the same header notice. |
| UI-07 | Preserve conversation and draft on hide | Present | Checked | Hiding preserves draft and conversation. Drafts are now persisted per goal on this PC. |
| UI-08 | Compact and expanded chat | Present | Review | Collapse reduces conversation; Hide removes dock. Expanded conversation modal remains available. |
| UI-09 | Readable messages and worker details | Present | Review | Master/Leader/user messages; inspect individual outcomes and jump to tabs. Long content must remain readable. |
| UI-10 | Real working animation | Present | Review | Existing blue Master mark animates only in busy stages; no fabricated telemetry. Verify busy-to-paused/finished transitions. |
| UI-11 | Reduced motion, keyboard and focus | Present | Partial check | Keyboard focus, Escape dismissal, labeled controls and reduced-motion rules implemented; comprehensive assistive-technology certification not claimed. |
| UI-12 | Responsive header and dark/light styling | Present | Partial check | Desktop/narrow browser layouts and light/dark goal settings screenshots inspected. Crowded active states and comprehensive accessibility acceptance remain separate. Desktop window currently has an 860px minimum width. |
| UI-13 | True token-by-token response streaming | Present | Checked | Actual SSE deltas from OpenAI, Claude and compatible endpoints; plain reply text extracted from structured output. Codex shows actual CLI item snapshots as received; no simulated typing. |
| UI-14 | Full message history available from header | Present | Checked | Header opens the saved conversation; up to 400 messages per goal, plus source findings and evidence. |
| UI-15 | Durable unsent drafts / preferred chat position | Present | Review | Per-goal text and approach drafts persist locally. Chat starts hidden; its preferred position and resized dimensions persist locally, with reset and viewport bounds. |

## Goal → approach → intents → execution

Evidence: `electron/master/runtime.ts`, `src/master/types.ts`.

| ID | Feature / function | Development | Test | Acceptance / remaining work |
| --- | --- | --- | --- | --- |
| AI-01 | Natural-language goal entry | Present | Checked | Goal entry runs through renderer IPC, streaming provider transport, planning and approval in the product integration fixture. A real Codex goal completed against two public sources in six AI turns. |
| AI-02 | Ask for essential clarification | Present | Review | Ambiguous request asks a useful question; answer carries the original goal forward. |
| AI-03 | Explain approach before execution | Present | Checked | Local example exposes plan before starting; Ask mode waits for approval. Approve for me and Full access explain and start a sufficiently specified approach automatically. |
| AI-04 | Generate distinct intents | Present | Partial check | Validated assignments, explicit device views, existing tabs and dependencies; circular dependencies rejected. Open-ended goal quality still depends on the connected model. |
| AI-05 | Bind repeated work to supplied URLs | Present | Review | Seed intent expands across actual supplied URLs; no padded/fabricated assignments. |
| AI-06 | Leader discovers next browser steps | Present | Checked | Observed controls drive actual browser actions, changed-control refusal and fresh inspection after handoff. |
| AI-07 | Create and queue Minions | Present | Checked | Six independent Minions and actual tabs exercised; larger queues need separate capacity acceptance. |
| AI-08 | Follow-up / replacement goal | Present | Checked | Follow-up stops outstanding automation, retains earlier results/evidence, proposes updated work and follows the selected approval mode. New goal creates a separate session. |
| AI-09 | Plain-language pause/resume/stop/approval | Present | Review | Runtime recognizes short control phrases; validate wording and effects in conversation. |
| AI-10 | Completion and partial-failure explanations | Present | Checked | Successful and partial-failure runs report actual outcomes; failed assignments remain individually retryable. |
| AI-11 | Combined final comparison / synthesis | Present | Checked | Master synthesizes actual findings and incomplete assignments. Citations outside observed source URLs are rejected; source findings remain available if synthesis fails. |
| AI-12 | Edit/reorder/remove intents before starting | Present | Partial check | Edit assignment/title/instructions/URL/view/existing tab; add, remove and reorder before starting. Dependencies are renumbered and validated. |
| AI-13 | Dependencies and handoffs between assignments | Present | Checked | Assignments wait for prerequisite results. Failed prerequisites block dependent work; completion passes the actual findings to Leader. |
| AI-14 | Multiple simultaneous user goals | Present | Checked | Separate sessions, switching and background decisions; at most two active goals; browser-worker admission defaults to 100 across goals, supports any positive custom limit, and can be unlimited. A background manual handoff survives another goal executing. |

## Browser workspace and automation

Evidence: `src/components/side-tab-column.tsx`, `src/components/tab-column-board.tsx`, `src/contexts/board-context.tsx`, `electron/master/workspace.ts`, `electron/master/page.ts`, `electron/master/runtime.ts`.

| ID | Feature / function | Development | Test | Acceptance / remaining work |
| --- | --- | --- | --- | --- |
| BR-01 | Create/rename/remove browser groups and tabs manually | Present | Checked | Actual product tab/group create, rename and removal exercised; renamed workspace survives a separate Electron-process restart. |
| BR-02 | Reorder and resize browser panes | Present | Checked | Actual pane resize, tab reorder and durable sizes exercised; workspace moves preserve Space identity. |
| BR-03 | Address entry, search, back/forward, reload | Present | Partial check | Actual address navigation and back/forward exercised; reload/error controls implemented, broader site acceptance pending. |
| BR-04 | AI creates visible browser columns/tabs | Present | Checked | Six Minions attach to six actual Electron webviews. |
| BR-05 | Links/popups open inside Tabinet | Present | Checked | Popup creates Tabinet tab and inherits device view and identity. |
| BR-06 | Focus a Minion's tab | Present | Checked | Focus the assigned pane and wake a resting tab; retry reuses the same available tab. |
| BR-07 | Navigate to URLs / open observed links | Present | Partial check | Popup path checked. On 2026-11-06 a live Northstar Minion navigated four supplier pages on an explicitly requested loopback origin. Focused origin validation rejects unrequested ports, other local addresses and embedded credentials. The run then exposed a rendered-PDF readiness failure; end-to-end autonomous completion remains unverified. |
| BR-08 | Read page text and exposed controls | Present | Checked | Independent fixture facts captured. Observation is bounded and not a full visual understanding of a page. |
| BR-09 | Click buttons, type, submit and select options | Present | Checked | Real DOM typing, selection, clicks and form-side effects checked; consequential steps wait for permission and changed identities are rejected. |
| BR-10 | Scroll through pages | Present | Checked | Actual scroll position changes; explicit target/timeout waits handle delayed controls. |
| BR-11 | Mobile/tablet/laptop/desktop device views | Present | Partial check | All four presets implemented; mobile/tablet widths and visual input checked. Explicit emulated views scale into the actual pane. Default new desktop tabs retain readable responsive layout. |
| BR-12 | Create/save/switch custom user agents | Present | Checked | Actual manual identity editor/save/apply, navigator identity, popup inheritance and separate-process restart exercised. |
| BR-13 | Private browsing and session cleanup | Present | Checked | Actual cookie isolation, exclusion from History and private tab/whole-column cleanup exercised. |
| BR-14 | Existing-tab context in an isolated copy | Present | Checked | Selecting an existing tab creates a Minion-owned copy of its URL; the source field, URL, submission state and focus remain unchanged. Optional starting-site cookie snapshot precedes execution. Retry reuses the owned copy. |
| BR-15 | AI manage arbitrary groups/tabs | Present | Checked | Workspace-only assignment creates/renames/moves/deletes groups and creates/renames/moves/closes tabs without opening a source website. Closing tabs/groups requires permission; busy tabs are protected. |
| BR-16 | Reliable waits for dynamic controls | Present | Checked | Abortable, bounded target waits; stable node identities survive observations and refuse replaced controls. Failed work can be selectively retried after fresh inspection. |
| BR-17 | Cross-origin iframe / shadow DOM controls | Present | Checked | Top-level, cross-origin frame and open-shadow observation/actions/capture checked. Closed shadow roots and inaccessible upload frames require manual takeover. |
| BR-18 | Screenshots, visual/canvas understanding | Present | Partial check | Screenshot input for supported vision models and approved coordinate actions; actual coordinate input checked under device emulation. Screenshots are opt-in. This does not claim temporal video understanding. |
| BR-19 | File uploads/download workflows | Present | Checked | Native user-selected upload paths only; Chromium performs upload. Actual downloads use the native save dialog and record completion/evidence. A separate downloads-manager page remains deferred with PK-07. |
| BR-20 | CAPTCHA and login handoff | Present | Checked | Password takeover/resume remains. Authorized visible verification challenges are attempted autonomously; only an actual unsupported interaction or service refusal triggers handoff. The owned Northstar puzzle was accepted during the live Minion run; live third-party acceptance has not been tested. |
| BR-21 | Windows desktop application automation | Present | Checked | Windows UIAutomation on a manually selected, bound application window: actual read/type/invoke/select/scroll, stale-target/password refusal, cancellation and per-action approval. Cross-goal window ownership enforced on resume. Unsupported native controls use manual takeover; other operating systems have no native actuator. |
| BR-22 | Dedicated Minion Spaces and user-focus isolation | Present | Checked | Separate persistent browser partition per Minion; own cookies, local storage and owned tabs. Concurrent real input leaves the user tab and focus untouched. Optional one-time starting-site cookie snapshot; no later sync or local-storage copy. Last-tab cleanup preserves other Spaces and user sign-in. |
| BR-23 | Owned multi-page work and popup handoff | Present | Checked | Popups retain their originating Space. Active automation waits for exact popup URL approval; decline/stop do not open it. Typed page selection accepts only owned tabs, waits for readiness, and never changes user focus. Downloads are attributed by the source Space. |

## Kanban, results and History

Evidence: `electron/master/workspace.ts`, `src/components/kanban-board.tsx`, `src/components/task-container.tsx`, `src/components/task-card.tsx`, `src/components/modals/history-modal.tsx`, `electron/IPC/IPCHandlers.ts`.

| ID | Feature / function | Development | Test | Acceptance / remaining work |
| --- | --- | --- | --- | --- |
| KB-01 | Existing Kanban modal | Present | Checked | Existing Kanban modal opened through the real navbar; no competing board page. |
| KB-02 | Manual lanes/tasks, editing, deletion and dragging | Present | Checked | Actual task edit, task-to-task and empty-lane movement, order persistence, deletion and restart exercised. Canceled drags restore prior state. |
| KB-03 | Automatic Working → Done findings | Present | Checked | Six distinct source findings create six Done tasks on the existing board. |
| KB-04 | AI create/edit/move existing tasks | Present | Checked | AI task creation, edit and move exercised; moving an existing finding preserves its full content, including more than 8,000 characters. |
| KB-05 | Results with source URLs | Present | Checked | Per-field source URL, timestamp, selector and actual value; frame captures retain their own source URLs. Stored facts do not establish website truth. |
| KB-06 | Structured evidence viewer and CSV/JSON export | Present | Checked | Current Master has field evidence in worker details and CSV/JSON/Markdown export, including earlier follow-up findings. Old dashboard code remains reference only. |
| HI-01 | Browser History search/reopen/delete/clear | Present | Checked | Actual History search/reopen/delete/confirmed clear exercised; cleared History survives a separate-process restart. |
| HI-02 | Bounded, batched browser History | Present | Checked | 5,010 visits bounded to the latest 5,000, dedupe/deletion, separate history store and restart exercised. |
| HI-03 | Master conversation / last work restoration | Present | Checked | Current goal and its findings survive restart. In-progress external work is marked interrupted and awaits explicit retry; no automatic action replay. |
| HI-04 | Browse/search previous goals and replay | Present | Checked | Existing History modal now includes searchable Goals and Website visits. Open saved conversations or copy an approach into a separate goal; replay requires approval. |
| HI-05 | Result export/share from current Master | Present | Checked | Export current goal and earlier findings to CSV, JSON or Markdown through a native save dialog. No public sharing service is added. |

## Providers, safety, reliability and performance

Evidence: `electron/mission/provider.ts`, `electron/mission/store.ts`, `electron/master/runtime.ts`, `electron/master/recipes.ts`, `electron/main.ts`, `electron/preload.ts`, `electron/profile.ts`.

| ID | Feature / function | Development | Test | Acceptance / remaining work |
| --- | --- | --- | --- | --- |
| SY-01 | Codex connection detection and use | Present | Checked | Detect installed executable and use its sign-in; live two-source goal completed in six AI turns. |
| SY-02 | OpenAI / Claude / compatible endpoints | Present | Partial check | Three API SSE adapters checked with offline fixtures, including byte splits, usage, images, errors and cancellation. Each remote account/model still needs valid credentials and support. |
| SY-03 | Encrypted API credentials | Present | Checked | Real OS-backed encryption checked using a dummy key: plaintext absent from disk/public settings; provider and compatible-endpoint credentials stay separate. No real key or remote credit used. |
| SY-04 | Actual AI requests/token/cache counters | Present | Partial check | Reported input/output/cache usage plus configurable manual API price estimates. Failed requests may consume unreported usage; estimates are not provider bills or subscription allowance readings. |
| SY-05 | Permission for consequential actions | Present | Checked | Form/button/select/coordinate/upload changes wait for approval; suspicious navigation/download links are gated. No claim to perfectly classify every website link. |
| SY-06 | Revalidate a control after approval | Present | Checked | Replaced semantic controls are refused before effect. Visual fallback binds the screenshot's document, viewport, target identity and geometry; local image regions detect a changed target. Unrelated page animation no longer requires identical full screenshots. |
| SY-07 | Reject untrusted commands and page instructions | Present | Partial check | Guest/main-frame IPC boundaries, typed actions, observed target validation, new-site/unobserved-URL and popup approvals, frame filtering and Space ownership enforced. Hostile-preload read/mutation and outbound URL cases exercised. These boundaries do not guarantee immunity to all prompt injection. |
| SY-08 | Exclude passwords and sensitive input observations | Present | Checked | Password/input/editable values omitted from DOM observations/captures; file paths originate only from the native picker. Visible page text/screenshots can still contain private data. |
| SY-09 | Configurable concurrency and queuing | Present | Checked | Default 100; any positive custom value or No worker limit. Finite admission capacity is shared across two active goals; already-running workers drain after a limit reduction. |
| SY-10 | Memory pressure and resting completed tabs | Present | Review | Reduce active pool under pressure; batches over twelve rest completed tabs. Load/capacity acceptance pending. |
| SY-11 | Learn and locally reuse read workflows | Present | Checked | Explicit read-only assignments can learn/reuse first-step captures; each page supplies its own facts. Cache v3 invalidates older recipes. Interactive assignments never reuse read recipes, including already-completed forms. Independent source reuse and form-reuse rejection exercised. |
| SY-12 | Share observations/decisions without sharing facts | Present | Review | Structural compaction and grouped decisions exist; do not claim a fixed token-savings percentage. |
| SY-13 | Bounded execution and cancellation | Present | Checked | Per-goal time/request/token/step/estimated-cost boundaries, abortable waits, stopped permissions invalidated and no subsequent browser action after cancellation in the focused flow. |
| SY-14 | Selectively retry failed/stopped Minions | Present | Checked | Retry selected/all unfinished Minions; keep completed findings and reuse existing pages. No automatic replay of a previously approved external action. |
| SY-15 | Resume safely after app restart | Present | Checked | Safe explicit retry after restart reobserves current pages. Saved conversations/results survive; no unsupported exactly-once guarantee for external sites. |
| SY-16 | Cache cleanup preserves data and sessions | Present | Checked | Actual cache clear preserves workspace, tasks, History and persistent website sign-in, including separate-process restart. |
| SY-17 | Coalesced state updates and storage writes | Present | Review | Delta events and batched writes; long-run responsiveness measurements pending. |
| SY-18 | Visible crash/network/provider errors | Present | Partial check | Visible errors, explicit selective retry and renderer-crash reload. Provider retries cover transient HTTP errors and known connection faults before response headers; no replay after partial streaming. Offline fixtures check bounded retries, auth rejection, connection reset and cancellation. |
| SY-19 | Explicit privacy / per-site access controls | Present | Checked | Per-goal allowed/blocked domains (including frames/redirects), explicit visual opt-in and provider privacy explanation. Browser observations go to the selected provider. |
| SY-20 | User-set time/token/cost budgets | Present | Checked | Configurable time, AI turn, token, per-Minion step and estimated-cost limits. Token/cost ceilings prevent the next reasoning turn after reaching the boundary; one in-flight response can exceed them. |

## Packaging and retained placeholders

| ID | Feature / function | Development | Test | Acceptance / remaining work |
| --- | --- | --- | --- | --- |
| PK-01 | Typecheck and renderer/main/preload build | Present | Checked | `npm run build:app`; no installed/package update implied. |
| PK-02 | Windows unpacked app / installer | Present | Review | Packaging configuration exists; build and launch current package before release. |
| PK-03 | Isolated preview profile and one-time workspace copy | Present | Review | Preserve installed workspace, copy only intended data; website sessions stay separate. |
| PK-04 | macOS/Linux builds | Partial | Pending | Configuration exists; platform packaging/signing and runtime acceptance not established. |
| PK-05 | Automatic updates | Retained | Pending | Old handlers/components retained; current main disables legacy update feed. |
| PK-06 | Ad blocker | Missing | Pending | Retained toggle is cosmetic with commented-out engine; must not advertise blocking. |
| PK-07 | Downloads manager | Missing | Pending | Retained Downloads modal is a placeholder. |
| PK-08 | License/account/billing UI | Retained | Pending | Older components/IPC do not establish a connected product flow. |
| PK-09 | Old Missions/Lab extraction dashboard | Retained | Pending | Preserve reference code and its check; do not use it as current Master acceptance. |

## Core verification, 2026-10-28

- `npm run build:app`: typecheck and renderer/main/preload build pass. Existing Browserslist-age warning and a renderer chunk slightly above 500 kB remain warnings, not an acceptance claim about performance.
- `npm run check:product`: actual Electron renderer/IPC/provider-stream/browser flow; changed-control rejection, approval, selective retry, source synthesis, field evidence, native download/export, dependencies, separate goals, manual handoff, stop, site policy, restart without replay, approval on replay and retained follow-up findings. Also exercises workspace-only group/tab management, Kanban task creation, independent read-only learning/reuse, call budgets, existing-tab copies, no focus theft, own-Space popup approval/switch/capture and pending/declined popup lifecycle. The provider is a deterministic local SSE fixture, not evidence of general model intelligence.
- `npm run check:spaces`: real Electron sessions, concurrent same-origin input, unchanged user tab/focus, optional cookie snapshot/privacy, divergent storage, separate-process restart and isolated cleanup.
- `npm run check:desktop`: renderer IPC, selected native window, SSE planning, explicit action approvals, actual edit/invoke/scroll/read/capture, stop and cross-goal resume ownership. `node scripts/desktop-check.cjs` separately checks selection, stale native targets and cancellation.
- `npm run check:workspace`: actual manual browser/Kanban/History controls, private isolation, custom identity, 5,000-visit bound, key encryption/scoping, cache preservation and separate-process restart. A focused cleanup branch verifies that a Space survives its first tab close and is cleared after the last.
- `npm run check:browser`: actual Chromium DOM inputs/clicks/selections/scroll, delayed waits, cancellation, cross-origin frames, open shadows, evidence origins, password-value redaction, emulated visual coordinates and upload through CDP. Only the native picker result is supplied by the fixture.
- `npm run check:provider`: offline fixtures for three SSE formats, image payloads, split UTF-8, usage, transient HTTP/connection-fault retries, abort, truncated streams and non-streaming compatible responses. Does not consume remote AI credits or load real keys.
- `npm run check:master`: hidden top dock, draft preservation, focus, actual six-tab/six-result example, Kanban, device view, identity and popup inheritance. The real Codex two-source goal passed in six AI turns. Its later popup assertion selected an existing AI source tab; that assertion was corrected to require a new tab ID and checked separately, without repeating the AI run.
- Real renderer screenshots: `output/playwright/master-hidden-desktop.png`, `master-hidden-tablet.png`, `goal-settings-top.png`, `goal-settings-desktop.png` and `goal-settings-light.png`. No broad suite or packaging run. The live Codex and unchanged low-level browser/provider checks above are retained evidence from this completion batch; they were not repeatedly rerun for Space-only changes.

## Explicit boundaries

A working browser product still depends on website availability, the selected model and user sign-in. Closed shadow roots/inaccessible frames can require takeover. Windows desktop control supports accessible native patterns in a selected window; unsupported controls and other operating systems require manual continuation. Minion Spaces separate local browser state, not account-side effects on the same remote account. Packaging and retained placeholders remain deferred as requested. The table distinguishes source implementation, exercised behavior and remaining site/platform acceptance.

See [the architecture and ego-browser analysis](ARCHITECTURE.md) for the current contracts, selected reference ideas and explicitly proposed next architecture.

## Design note

Continues approved concept B in navy/white/Tabinet blue. The explicit owner request moves the status beside Master and adds complete hiding; no new visual direction or mockup selection is introduced. Browser pages keep priority. The signature interaction is hide without interrupting work, then reopen the same conversation from its live top status. Frequent show/hide is instant; the existing working mark indicates actual busy state and respects reduced motion. No decorative transition or new motion system is added.

## Master controls batch — 2026-10-28

The original 92-item inventory above predates this bounded controls batch. The following additions do not revise its earlier acceptance claims.

- **UI-15**: preferred dock position and size now persist. Drag the grip or use arrow keys; resize the bottom-right corner, or reset beside the sound button. The expanded conversation has its own composer.
- **UI-16**: approval selector in the composer: Ask for approval, Approve for me (default), Full access. Saved per goal and used as the default for new goals. Full access applies to supported Tabinet operations; it does not grant an arbitrary computer-filesystem capability. Site blocks, read-only assignments, passwords and manual takeover remain enforced.
- **UI-17**: expandable and vertically resizable composer, attachment picker, drop and image paste. Up to four files/message; PNG/JPEG/WebP (4 MB each), PDF/DOCX and text/code files (10 MB each). Documents are extracted as bounded text; scanned PDFs need page images. Unsent file attachments stay in memory; only text drafts persist before sending.
- **UI-18**: actual uploaded images, browser screenshots and images captured from pages (including website-generated output) have inline previews and a large viewer. This does not add a separate image-generation provider.
- **UI-19**: saved sound toggle, attention/clarification/manual-handoff and completion tones. Sound depends on a user interaction and the device's audio settings.
- **UI-20**: provider/model selection for Codex and API connections. Available model metadata comes from Codex's local catalog or the connected provider's model endpoint. Custom exact identifiers remain editable. The composer shows the configured model; provider-default selection is explicitly labeled if unresolved.
- **BR-25**: a blue browser pointer indicates actual observed DOM targets and coordinate clicks inside the operated page. It appears directly at the target without decorative travel or a fixed delay; screenshots exclude this marker.
- **UI-21**: shared select content has natural height, menus have bounded scrolling and 36px minimum items, clickable controls have hover/focus feedback, and scrollbars use a muted neutral thumb.

Verification for this batch: `npm run build:app` and `npm run check:controls`; the latter uses an isolated profile, deterministic local provider and actual Chromium controls. It covers routine/sensitive approvals, switching a pending request to Full access, Ask-before-start, stop while awaiting permission, model catalog, attachments reaching the provider, PDF/Word extraction, pointer indication, image capture, file drop, input expansion, sound preference, drag/resize and narrow viewport bounds. Record final outcomes after execution; screenshots are under `output/playwright/controls-*.png`. No broad suite or new installer is required for this batch.

### Owner clarification: parallel Minions

**AI-15 / BR-26 — Present; focused check passed.** 100 is the default parallel worker setting, not a maximum. The owner can enter any positive safe-integer limit or select No worker limit (`masterConcurrency: null`). Master receives this choice while planning. The former eight-worker cap, silent memory-pressure reduction to one, and 1,000-intent validation ceiling are removed. Existing running workers drain when the admission limit is lowered; work above a selected limit waits for slots. Native Windows application control still has one selected-window owner; independent browser Spaces do not share that desktop-input constraint.

Leader observations, independent decision groups and small decision batches execute concurrently; shared group control targets are rebound to each Minion’s own observed node identity. A batch error is recorded against its affected workers. Screenshot batches respect the existing four-image transport allowance. The focused check passed default 100, persisted custom 512 and unlimited values, a 1,001-assignment plan, and three real browser text actions simultaneously held at a barrier in three distinct Chromium sessions. This proves concurrent independent input and removal of numeric ceilings; it does not claim a load benchmark with hundreds of resident pages. Browser screenshot capture uses Electron's hidden guest capture path, normalized to CSS pixels.

Final controls check: PASS for approval modes, routine/sensitive actions, changing a pending action to Full access, Ask-before-start, stop while asking, file drop, image transport and previews, PDF/Word extraction, model catalog, pointer indication, input expansion, sound preference, drag/resize, menu Escape behavior and narrow bounds. Build and focused frontend ESLint passed. Final screenshots: `output/playwright/controls-desktop.png`, `controls-narrow.png`, `controls-approval.png`, `controls-pointer.png`.

### Leader reuse and reported UI repairs, 2026-10-28

- **AI-16 / SY-11 — Present; focused check passed.** Interactive intents may declare a common workflow and their own named inputs. One scout teaches transitions; matching Minions resolve fresh unique controls and execute locally in their own Spaces. Templates contain no typed values or transient node IDs. Current coverage is clicks, explicitly bound typing without Enter submission, stable capture, read and bounded waits. Selection, upload, visual, native/workspace actions and model-written completion are not learned. Changed structure or ambiguous controls returns the assignment to Leader; retries disable learned replay. A durable effect journal and business-specific outcome predicates remain proposed in `ARCHITECTURE.md`.
- `node scripts/leader-workflow-check.cjs`: PASS. Three actual Chromium Spaces performed twelve form actions using four scout decisions and eight local reuses; a new goal reused all twelve transitions with zero added Leader action decisions. Verified each assignment's own inputs, one fixture commit per page, input-free persisted templates, no screenshots/provider image parts and changed/ambiguous target rejection. This is a bounded fixture result, not a universal reliability or throughput benchmark.
- **UI-15 / UI-17 / UI-21 — repaired; focused check passed.** Native composer resize now survives typing; dock height includes its actual top offset so the resize grip and options stay visible. Blanket hover rectangles were removed from History, the Master heading, New goal and worker summaries; keyboard focus and contextual menu feedback remain. Missing legacy dates display “Date unavailable”; newly created/replayed goals receive a creation timestamp.
- `node scripts/ui-repairs-check.cjs`: PASS with actual CDP pointer dragging, resize then typing, Expand/Shrink, dock resizing, reported hover targets, keyboard focus, menu hover, date fallback and narrow bounds. Reviewed `output/playwright/ui-{composer-resized,master-hover,history-hover,menu-hover,master-narrow}.png`.
- **BR-18 / BR-25 / SY-06 — updated.** Structured controls are preferred; transient visual observations are delivered to Leader once and excluded from saved result evidence. Explicit `captureImage` still saves requested media. Visual fallback uses capture-time document/control/geometry binding and a local crop; semantic targets use normal host approval and stale-node checks. Canvas retains local pixel checks. No decorative pointer travel or fixed180ms delay remains. See `docs/POMERADO-REVIEW.md` for source analysis and limits.
- `node scripts/visual-target-check.cjs` and `node scripts/visual-runtime-check.cjs`: PASS. Actual DOM/shadow/frame/emulated targeting, unrelated animation, changed/replaced/renamed/moved controls, same-URL navigation and removed overlays, sensitive submit approval, password takeover, native upload selection and one-time transient screenshot delivery. Explicit visual fallback captures a local comparison image before binding; semantic approval rechecks do not recapture the display or serialize the entire DOM.
- `node scripts/product-check.cjs`: PASS after making the fixture explicitly choose Ask mode, including its search-field permission. This preserves coverage of stale controls, selective retry, cancellation, independent sources, popup ownership and restart without replay under the current approval policy.

Packaging and retained placeholders remain deferred. No live email account was operated and no 100-worker load test was run in this batch.

### 6 November — pane sizing correction during the Northstar trial

- Default device panes now use available window height and matching preview proportions. Saved manual sizes remain authoritative. The 1,200 px height cap was removed.
- Minions can resize their current pane with whole-pixel width/height, separately from device viewport/identity. Backend inventory exposes actual preview and available window dimensions; renderer consumes saved size updates.
- Focused evidence: TypeScript check passed; real visible Electron geometry recorded in the standalone benchmark's `pane-layout.json`; isolated `resize-check.cjs` passed persistence, unchanged device/identity, and rejection of personal/foreign/invalid dimensions. No autonomous decision to resize has been observed yet.
- Letterboxed guest screenshots preserve viewport coordinates; focused screenshot-marker and PDF-readiness checks passed. The live Minion subsequently captured product screenshots successfully. The reservation trial remains incomplete and human-assisted.

### 6 November — drag and dropdown observations

- Browser Minions can issue a `drag` action using their own observed source and destination selectors. Chromium supplies trusted pointer input and HTML5 drag transfer data. Root-page targets only; frame drags report the limitation before dispatch. Password/file controls, covered targets, stale or unobserved nodes and read-only assignments are rejected. Mutating drag actions use the existing approval policy and are not shared between workers.
- Dropdown observations include option labels, values and disabled states, with bounded output. Empty option values are supported; disabled optgroups cannot be selected. Native dropdown popup screenshots are unnecessary.
- `node scripts/drag-check.cjs`: six focused Electron checks passed for public options, scaled pointer input, HTML5 transfer data, cancellation/clean release, empty/disabled selection and pre-dispatch rejection. A completed gesture records delivery only; application success requires observing the resulting page state. Build passed. Actual Minion benchmark continuation is tracked separately in the standalone Northstar runs directory.

Live continuation evidence at 01:44 UTC: the actual one-Minion runtime issued three drag actions for packs, stoves and tents. Northstar recorded three `drag_start`, `drag_drop` and authoritative `pack` events. Its server evaluator now passes packing; the Minion continued to the route page. This verifies equipment dragging in the live app, not just the fixture. The overall reservation trial is still running and retains its earlier human assistance.

### 6 November — Full access transfers and verification correction

- Removed the blanket CAPTCHA takeover instruction. Minions attempt authorized visible challenges, distinguish acceptance from attempted input and explain any concrete blocker requiring assistance. Live service acceptance is not guaranteed or claimed by the owned-puzzle result.
- Full access downloads save automatically to unique paths under Downloads/Tabinet/{goal}/{Minion}. Records retain download ID, source URL, disk path, byte progress and actual completion. Full access upload resolves a completed task download ID to its host-recorded file; the model cannot inject arbitrary local paths. Upload records retain local path and destination URL/selector. Missing task files return a useful error without opening a picker. Other permission modes retain the native selection flow.
- Focused `file-transfer-check.ts` and `full-access-files-check.cjs` passed: collision-free scoped paths, rejection of missing/incomplete/foreign file IDs, actual Chromium download and upload with matching file content and zero pickers, and source/destination records. Upload selection is not mislabeled as server acceptance.

Live continuation at 02:04 UTC: Northstar server evaluation passes all 12 reservation checks, with saved receipt NS-FA0B78CE ($2,380.08) and feedback recorded. Controller actions show the Minion completed the owned supply-marker verification; no live third-party CAPTCHA acceptance is claimed. After loading the Full access transfer implementation, the live app automatically saved another manifest download with its task-scoped path recorded. The earlier manifest upload in this trial was human-selected, so this run remains assisted; automatic upload is verified separately by the focused actual-browser transfer check.

### 6 November — completion recovery without repeated evidence tours

- Completion review and Leader now receive preserved prior findings from the same goal continuation. A current receipt can be combined with earlier supporting evidence, instead of requiring every prior fact to reappear on the current page.
- Rejected completion stores the candidate and specific gap on the Minion. After that rejection, repeating a semantic page/action state without new distinct source evidence triggers a fresh Master check; another rejection becomes an explicit diagnostic instead of another browsing cycle. This is progress detection, not a hidden total action/token limit. Regenerated control IDs and duplicate capture labels cannot reset the detector.
- `completion-progress-check.ts` passed the reproduced trip/documents cycle, changed node IDs, duplicate reads and new-evidence recovery. TypeScript and builds passed. Live completion is checked separately in the standalone Northstar trial.

Live result at 02:20 UTC: Master’s independent check accepted the corrected saved receipt and preserved supplier evidence, the real Minion became Done, and Master published its conclusion with goal stage Finished. Only four further model calls were needed after the paused state (125 → 129 in the continuation). The standalone `completion-checks.jsonl` records the exact acceptance reason; no participant success or runtime completion state was injected by the harness.

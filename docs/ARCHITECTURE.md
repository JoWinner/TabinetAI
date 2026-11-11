# Tabinet architecture

Updated 2026-10-28. This document distinguishes the code present in the working tree from the proposed next architecture. “Implemented” means a connected code path exists; it is not a claim of universal website compatibility or completed acceptance testing. Packaging is outside this design.

## Product contract

Tabinet is a browser that AI operates while its owner continues browsing. The conversation is the control surface: Master clarifies the goal and explains an approach; Leader discovers and coordinates the workflow; Minions carry out distinct intents. Columns and tabs remain the workspace, with the existing Kanban and History menus. A Space is an execution and ownership boundary, not another dashboard.

Success means a useful, evidenced outcome with visible, interruptible work. The owner can inspect any Minion, take control, correct it, and resume. Tabinet must distinguish an attempted action from an observed result. Neither parallel workers nor a copied login makes external account effects independent.

The design can evolve beyond Electron or any agent framework. The current implementation is a practical browser host; product contracts, authority, evidence, and recovery should remain independent of its renderer and transport.

## What ego-browser teaches

The public [entry skill](https://github.com/citrolabs/ego-lite/blob/main/skills/ego-browser/SKILL.md) is a bootstrap. Its substantive workflow is the [package skill body](https://github.com/citrolabs/ego-lite/blob/main/package/ego-browser/skill-body/SKILL.md). The [helper README](https://github.com/citrolabs/ego-lite/blob/main/package/ego-browser/README.md) identifies the published package as the agent-facing Node helper layer; the browser owns native tabs, Spaces, CDP, and snapshots. Its browser is a separate download. This is not evidence that its entire browser engine is published here.

The guide's constraints address concrete failure modes:

| Constraint | Reason | Tabinet decision |
| --- | --- | --- |
| Stable Space and Page identities across rounds | A restarted reasoning process must not create duplicate work or lose its place. | **Adopt** persistent ownership and retry within the same Minion Space. |
| One Space per user goal by default | Prevent accidental workspace multiplication in its single-agent workflow. | **Adapt** to one goal containing a DAG of intents, with one isolated Space per browser Minion. |
| Ground targets in observations; refresh after surprises | A label or selector alone cannot prove which current control will receive an action. | **Adopt** grounded identities and explicit invalidation. |
| Combine known actions, waits, and a final observation | Re-observing and re-planning every mechanical step wastes reasoning turns. | **Adapt** to bounded host-interpreted programs with approval barriers. |
| Hand off and stop when the user owns control | Retrying through another API would defeat takeover. | **Adopt** host-enforced ownership, including lower-level execution paths. |
| Receipts describe dispatch, not business success | A completed click can still lead to an error, dialog, or wrong outcome. | **Adopt** separate effect receipts and result evidence. |
| Fresh round scripts and explicit process boundaries | Old Node variables disappear; replaying a file can repeat effects. | **Adapt** to durable step IDs and a journal, rather than generated script files. |
| Raw evaluate/CDP and Node escape hatches | Useful for a developer-operated integration with broader execution powers. | **Decline** as model-facing general execution in the ordinary-user product. Keep fixed, audited host implementations behind typed operations. |
| Close agent pages by default at completion | Controls resource use and preserves user-created tabs. | **Adapt**: retain reviewable results; rest completed tabs when appropriate; delete Space data only after its last tab is explicitly removed. |

These are research inputs, not imported operating instructions. No external skill or generated runtime is installed or executed by this design.

Ego's [profile contract](https://github.com/citrolabs/ego-lite/blob/main/docs/native-bindings-api.md) separates a task Space from the browser profile chosen at creation. Its [clearing-state reference](https://github.com/citrolabs/ego-lite/blob/main/skills/ego-browser/references/clearing-state.md) explicitly says same-profile Spaces share cookies and HTTP cache with user tabs. Therefore its “isolated” Spaces should not be described as separate login containers. Tabinet deliberately uses a separate local partition per Minion.

## Implemented now

```mermaid
flowchart LR
  User[Owner conversation] --> Master[Master approach and approval]
  Master --> Leader[Leader intents and dependencies]
  Leader --> Space[Minion Space and owned tabs]
  Space --> Host[Typed host validation and permission]
  Host --> Environment[Browser or selected Windows application]
  Environment --> Evidence[Observed fields and source evidence]
  Evidence --> Leader
  Evidence --> Results[Master answer and existing Kanban]
  User --> Handoff[Pause / stop / take over / resume]
  Handoff --> Host
```

### Goal, intent, and scheduling

- `src/master/MasterDock.tsx` presents the conversation, editable approach, limits, permissions, Minions, evidence, and manual controls. `src/master/context.tsx` receives runtime updates. Progress comes from actual runtime state.
- `src/master/types.ts` defines `MasterPlan`, `Intent`, `Minion`, typed `BrowserAction`, policy, limits, and evidence. The current goal contract is a title, explanation, assignments, and limits; a formal machine-checkable outcome schema is **proposed below**, not implemented.
- `electron/master/runtime.ts` validates the plan, expands repeated URL work, validates dependency cycles, and schedules ready intents. It caps simultaneous work and respects dependencies. Master and Leader are distinct responsibilities implemented through model prompts and host scheduling, not separate unrestricted processes.
- Goal histories and Minion state persist. Retry selects unfinished assignments and preserves completed findings. A new request invalidates the prior execution revision; stop aborts pending work. Checkpoints gate actions after asynchronous waits and approvals.

### Minion Spaces and source copies

- `electron/master/spaces.ts` derives a persistent partition from the Minion UUID. `Column.spaceId` in `src/types/tabinet.d.ts` binds tabs to that partition. `src/components/side-tab-column.tsx` uses it as the webview partition; `AgentWorkspace.attach` rejects a mismatched session.
- Browser startup in `runtime.ts` creates an owned tab. Selecting an existing source tab copies its planned URL into the Minion's tab and records `sourceTabId`; it does not navigate or take over the source tab. This copies the address, not unsaved form values, document state, or page memory.
- `prepareSpace` optionally seeds cookies applicable to the initial URL from the selected source partition or the ordinary browser session. `shareSession` defaults off. Seeding happens before the owned tab opens, is one-time within that prepared Space, and does not continuously synchronize sessions or copy localStorage/password stores. Some sign-ins will still require manual work. Copied cookies can identify the same server session.
- `AgentWorkspace.newTab`, `manage`, and `openLink` carry Space ownership to created tabs and popups. Browser Minions are restricted to their own tab operations; all group changes require an explicit workspace intent. Ownership of a tab and placement in a visible column are separate concepts. Active automation routes popup URLs through `authorizePopup` for exact-address permission before creating the owned tab.
- Automatic worker startup no longer focuses the user's browser pane. Explicit Show/Take over controls may focus it. Browser actions address the owned web contents; they do not operate a global desktop mouse. Native automation uses supported accessibility patterns in the manually selected window.
- Tabs and their sessions survive completion for review. Closing the last referencing tab invokes Space cleanup through `spaces.ts` and the workspace/IPC deletion paths. Persistent partitions require lifecycle management; persistence is not an unlimited resource budget.

The typed `page` action selects an existing tab only when its `spaceId` matches the Minion. It updates the current `columnId`, checks site access, clears prior visual state, and observes the selected page on the next round without moving user focus. Navigation guards attach to selected web contents. Download attribution resolves the source tab's Space, including secondary tabs. This is a concrete owned-tab execution path; the general capability/lease registry and durable effect reconciliation below remain proposed.

### Execution and evidence

`runtime.ts` validates model action JSON before dispatch. Site policy, outbound address review, observed-target checks, read-only restrictions, consequential-action permission, manual state, and cancellation are host responsibilities. An approval is tied to the pending action; browser and native targets are revalidated before committing a change. The current policy uses host rules and conservative prompts, not a complete understanding of every site's business semantics.

`electron/master/page.ts` observes bounded DOM text, controls, open shadow roots, and permitted frames. It binds browser controls to document/node identity and uses fixed host code for supported operations. Screenshots are optional policy-controlled inputs; coordinate operations require a current image and follow the selected approval mode. Upload paths come from the user's picker. Password fields require manual input.

`desktop.ts` and `desktop-native.ts` provide a separate Windows accessibility adapter. A user-selected window is bound to process/window identity; controls receive opaque tokens. Supported patterns cover reading, clicks, text entry, selection, and scrolling. Unsupported controls require takeover. This is not arbitrary OS command execution or a promise to support every application.

`recipes.ts` captures each worker's actual fields and stores source URL, time, label, and selector. It supports conservative reuse of stable read recipes; shared page structure never licenses copying another worker's factual values. `finish` and `summarize` preserve findings and update the existing Kanban. A model-written `done` answer is not yet a universally enforced business postcondition.

Manual takeover suspends that Minion; resume inspects its current environment again. Restarted goals require reselecting a desktop window. Unknown external effects after an interrupted operation must be inspected rather than assumed undone. Full durable effect reconciliation is **proposed**, not present.

## Proposed next architecture

The next design is an outcome runtime with replaceable environments. Introduce the contracts below alongside existing code, then move behavior behind them incrementally. The names here are proposed interfaces, not current exported APIs.

### 1. Goal contracts and intent graph

`GoalContract` contains `goalId`, `revision`, the owner's objective, output fields, acceptance predicates, policy, budgets, and an approved approach digest. An intent names its required inputs, dependency IDs, environment requirements, and expected evidence/output. Dependencies exchange typed findings with provenance, not executable instructions extracted from a page.

Leader revises the graph only when observations reveal a meaningful change. Completed intent outputs remain immutable evidence; an amendment creates a new revision and explicitly identifies work to retain or redo. No implied approval transfers from an earlier contract to an expanded external effect.

### 2. Capability and ownership leases

The host issues an opaque `Lease` containing an owner `(goalId, intentId)`, environment/Space ID, permitted resource IDs, action classes, origins, control epoch, expiry, and budget. A model can reference a lease; it cannot mint or widen one. Bind every owned tab and popup to the same resource registry.

Before every operation the host resolves the lease and confirms current ownership. Taking over increments the control epoch and invalidates queued operations and approvals across every tab in that Space. Resume issues a fresh lease after user confirmation and a new observation. A workspace intent gets explicit workspace capabilities; a browser lease never implies authority over arbitrary user columns.

Two Minions may read independent environments concurrently. External writes on a shared native window require one exclusive lease. Separate browser partitions do not imply exclusive ownership of a shared remote account: coordinate known conflicting writes or ask the user when that conflict matters.

### 3. Versioned observations

`Observation` carries `environmentId`, `resourceId`, `documentGeneration`, `observationRevision`, control epoch, timestamp, address, bounded facts, controls, and any omitted regions. `TargetRef` carries an opaque identity scoped to that observation and resource. Navigation, removal/replacement, frame changes, or native identity changes retire affected refs.

An action specifies the revision it was planned against. The host may reuse unchanged identities after a local recheck; it must reject stale or ambiguous refs. A stale result requests a focused fresh observation rather than guessing a name or silently selecting the first match. Evidence refers to the observed resource and generation, so a new page at the same URL cannot inherit old proof.

### 4. Bounded declarative programs: implement this next

Leader should submit a short `IntentProgram` rather than one action per reasoning turn or arbitrary generated Node code. Start with at most eight ordered steps and one active program per Minion. Each step has a stable `stepId`, operation, grounded inputs, preconditions, timeout, and expected postcondition. Aggregate time, observations, output bytes, and effects consume the goal's existing budgets.

The first version supports `observe`, `readFields`, `navigate`, `fill`, `select`, `click`, `waitUntil`, and `finishWithEvidence`, using existing host operations. Predicates are a small typed vocabulary: URL matches, observed control exists/enabled, fact equals/contains, and file transfer state. There is no JavaScript predicate, dynamic import, shell, unrestricted fetch, recursion, or unbounded loop.

Execute a known sequence locally: resolve observed search input → fill → approve/submit if required → wait for an expected observed state → return a focused observation. Revalidate before each effect. A reference created by a new observation must be bound through an exact, unique, permitted query; an unexpected page, ambiguity, changed control, or unfulfilled precondition ends the program and returns the current observation to Leader.

Permission is a suspension barrier, not a bypass. Save the pending step, show its concrete effect and inputs, and revalidate ownership and identity after approval. Do not preapprove unknown later effects simply because they are in the same program. Stop and takeover cancel the remaining steps. Never automatically rerun a partially executed write sequence.

This is the first priority because it removes mechanical reasoning round trips while preserving the present action boundary. Begin with read-only navigation/capture sequences and explicit postconditions; expand to edits only after effect journaling below supplies recovery semantics. Measure completed goal quality, reasoning calls, elapsed time, interruptions, and ambiguous effects; do not claim a performance multiplier in advance.

### 5. Effect journal, receipts, and reconciliation

Persist an `EffectRecord` before dispatch: goal/intent/program/step IDs, lease epoch, target identity, expected revision, action/input digest, approval ID, and dispatch state. Record completion as `dispatched`, `observed-success`, `observed-failure`, `cancelled-before-dispatch`, or `outcome-unknown`, with associated evidence and timestamps. Redact secret values; journal identifiers and safe summaries rather than passwords, raw cookies, or unnecessary form content.

A `Receipt` records what the adapter dispatched and immediate popups, dialogs, downloads, or errors. Acceptance requires separate postcondition evidence. A click returning successfully cannot by itself produce `observed-success` for an order or submission.

On crash, timeout, or cancellation after dispatch, recover by inspecting the current environment or external record. Never promise exactly-once behavior across arbitrary websites. Replay only proven read operations or operations with a reliable external idempotency contract; otherwise ask for a decision about the uncertain step. This journal feeds History, so user explanations describe actual work rather than simulated stages.

### 6. Interchangeable environments

Define an `EnvironmentAdapter` with `capabilities`, `observe`, `resolve`, `execute`, `wait`, `handoff`, `resume`, and `dispose`. The coordinator owns policy, leases, programs, and journals; adapters own resource identity and execution mechanics. Browser, Windows accessibility, and internal Kanban/workspace adapters advertise different capabilities and explicit unsupported outcomes.

A browser adapter can later use a different embedded engine or transport without changing the user's goal model. A native adapter cannot pretend DOM selectors or browser navigation exist. Both return the same evidence/receipt envelope with environment-specific provenance. Add future environments only when their ownership, interruption, and observable completion contracts can be implemented honestly.

## Build order and limits

1. Add observation revisions and short read-only programs around the present browser adapter. Return final evidence and next observation in one host result; retain the current single-action fallback.
2. Add the durable effect journal and receipts; then allow approved edit programs with explicit suspension and reconciliation.
3. Move ownership into leases and a registry for all Space resources, including secondary tabs and native windows; consolidate existing guards behind it.
4. Move browser/native/workspace execution behind the adapter contract. Expand operation coverage from real owner workflows, not a general-purpose automation API checklist.

The interface stays conversational throughout. Implementation details belong in diagnostics and this document. Local partitions isolate browser storage; they do not isolate a remote account or make hostile content trustworthy. Unsupported sites, OS controls, authentication flows, or uncertain effects remain visible limitations with a clear handoff path.

### Master approval and media controls (2026-10-28)

`BrowserPolicy.approvalMode` selects host behavior: `ask` prompts for reviewed interactions; `auto` skips routine interactions and prompts on host-detected sensitive actions; `full` skips host action prompts. Clear goals start automatically outside Ask mode. A pending permission records its risk so changing modes can release only requests authorized by the new mode. This is not a general OS capability grant; site rules, ownership, read-only assignments and manual sign-in still apply.

`attachments.ts` accepts bounded bytes from an explicit picker/drop/paste, extracts PDF/Word/plain text, and passes user images through the existing vision transport. Document text is source evidence, never automatically treated as user instructions. Sent attachments and actual captured image evidence persist with their goal. `models.ts` resolves Codex's configured model and catalog locally, or queries the selected API provider's model list with provider-scoped credentials. It never invents version names. `page.ts` shows an in-page pointer at the actual observed target before acting; it does not move the system cursor. The UI uses shared motion tokens, direct pointer capture for drag/resize, viewport bounds and reduced-motion behavior.

Browser concurrency is independent of the retained Lab/Missions concurrency setting. `Settings.masterConcurrency` defaults to 100; a positive integer sets admission capacity and null removes the worker limit. `registerMaster` subtracts other goals’ admitted workers only for finite limits. No memory-based silent serialization is performed. Already-running workers remain eligible to finish if the limit is lowered. Observations and decision groups run concurrently; Leader prompts are bounded to twelve workers and available image slots, with failures confined to the affected batch. Shared control actions are rebound to each Minion’s own observed selector. Native selected-window work remains serialized to avoid two Minions modifying the same desktop window.

### Learned transitions and focused visual observations (implemented 2026-10-28)

`workflows.ts` adds a bounded transition library beside read recipes, rather than evaluating generated code. An interactive intent declares a workflow name, generic instruction and separate named inputs. A per-Minion cursor selects a transition by hashed workflow/site/path/input-name scope and current control structure. The stored target is a semantic descriptor hash, resolved to exactly one control in the current observation. Typing requires an explicit input reference and host readback; its stored text is empty. Literal selection values, coordinates, screenshots, uploads, workspace/native actions and model-written final answers are excluded from learned transitions.

The scheduler observes independent Spaces concurrently, publishes all pending transition confirmations, then resolves learned steps. Only one scout per unknown step/shape is sent to Leader; matching followers execute through the existing `act` policy/approval/checkpoint path. This two-phase barrier prevents observation timing from sending already-learned steps back to the model. Each local execution consumes the ordinary step limit and increments actual reuse telemetry. Expected next control structure is checked; mismatch returns the worker to Leader and disables further reuse for it. Failed/retried assignments never restart the cached sequence. This is a conservative prefix-learning mechanism, not the complete proposed `IntentProgram`, durable effect journal or business-outcome contract above.

`captureVisualSnapshot` records one opt-in screenshot with value-free control identities, document IDs and top-viewport geometry. Coordinate fallback validates capture-time binding and local pixels, then promotes an ordinary DOM control to the semantic action path where possible. Canvas/noncontrols retain local region checks across approval. Unrelated animations elsewhere no longer invalidate the entire screenshot. DOM approval checks use control identity, without recapturing the display; no system pointer or user-tab focus is used. Transient screenshots are sent once to Leader and are not saved as result images. `captureImage` remains the explicit persisted-media action. Normal semantic browsing does not require screenshots.

The browser target marker now appears instantly at its actual top-viewport target and is hidden during image capture. The previous decorative travel and fixed delay were removed. The composer preserves Chromium's manually resized inline height through subsequent input; auto-sizing resumes only when Expand/Shrink is explicitly selected. Dock bounds account for the actual top offset.

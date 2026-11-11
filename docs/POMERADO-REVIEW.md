# Pomerado review for Tabinet

Reviewed 2026-10-28, read-only, against Pomerado main commit `755ca9d0f771a38ac0b916b1f302beef3addf15a`. No dependencies were installed and no mint, generated integration, or external code was executed.

## What the sources establish

Pomerado separates discovery from execution: a model-driven minter explores a real Chromium browser, writes parameterized operation modules, and checks them against the website. Saved integrations run without model requests. This is the relevant pattern for Leader discovering a workflow once and Minions executing distinct inputs. It is a product claim supported by the repository's architecture, not a measured Tabinet speedup. See [README](https://github.com/Pomerado/pomerado/blob/755ca9d0f771a38ac0b916b1f302beef3addf15a/README.md) and [architecture](https://github.com/Pomerado/pomerado/blob/755ca9d0f771a38ac0b916b1f302beef3addf15a/docs/how-it-works.md).

| Responsibility | Source and useful mechanism |
| --- | --- |
| Reusable workflow | [`runtime/operation.ts`](https://github.com/Pomerado/pomerado/blob/755ca9d0f771a38ac0b916b1f302beef3addf15a/typescript/src/runtime/operation.ts): `defineOperation` declares typed input/output and a run function. [`kernel-operation-validation.ts`](https://github.com/Pomerado/pomerado/blob/755ca9d0f771a38ac0b916b1f302beef3addf15a/typescript/src/runtime/kernel-operation-validation.ts) decodes input and validates output. |
| Local execution | [`execution/playwright-execute.ts`](https://github.com/Pomerado/pomerado/blob/755ca9d0f771a38ac0b916b1f302beef3addf15a/typescript/src/execution/playwright-execute.ts) serializes commands within its owned browser worker and enforces execution/cleanup timeouts. |
| Selection | [`browser/picker.ts`](https://github.com/Pomerado/pomerado/blob/755ca9d0f771a38ac0b916b1f302beef3addf15a/typescript/src/browser/picker.ts) resolves native/custom pickers, distinguishes missing/ambiguous/disabled choices, and verifies that a chosen value remains committed. |
| Waiting | [`browser/action-waits.ts`](https://github.com/Pomerado/pomerado/blob/755ca9d0f771a38ac0b916b1f302beef3addf15a/typescript/src/browser/action-waits.ts) and [`browser/wait.ts`](https://github.com/Pomerado/pomerado/blob/755ca9d0f771a38ac0b916b1f302beef3addf15a/typescript/src/browser/wait.ts) wait for readiness and competing outcomes, including validation errors, navigation, dialogs and loading. Unknown/ambiguous states fail instead of becoming success. |
| Write verification | [`examples/write-session.ts`](https://github.com/Pomerado/pomerado/blob/755ca9d0f771a38ac0b916b1f302beef3addf15a/typescript/authoring/examples/write-session.ts) separates filling, review, commit and readback; [`runtime/run-outcome.ts`](https://github.com/Pomerado/pomerado/blob/755ca9d0f771a38ac0b916b1f302beef3addf15a/typescript/src/runtime/run-outcome.ts) distinguishes outcomes that may already have applied and carries retry guidance. |

The [authoring instructions](https://github.com/Pomerado/pomerado/blob/755ca9d0f771a38ac0b916b1f302beef3addf15a/typescript/authoring/core/SKILL.md) prefer scoped ARIA names, unique targets, bounded actions and observed outcomes. They do not establish a universal vision agent that flawlessly operates arbitrary websites.

## OpenAI browser and computer use

The [official guide](https://developers.openai.com/api/docs/guides/tools-computer-use?sdk-task=browser) separates structured browser controls (`BrowserToolset`) from screenshot/coordinate computer actions (`ComputerToolset`). The application supplies the driver and owns session lifecycle. The [driver contract](https://developers.openai.com/api/docs/guides/tools-computer-use-sdk-drivers) supports structured reads, screenshots, zoom and pointer actions. It requires current target checks; screenshot scaling/crop offsets must match action coordinates. Computer action batches execute once in order without automatic driver retries.

These API documents and Pomerado's Codex MCP setup instructions do **not** establish Codex product internals, that Codex internally uses Pomerado, or that it uses the third-party Browser Use library. Browser Use appears as an optional partner integration in the API guide.

## Tabinet findings and recommended implementation

At inspection, `electron/master/recipes.ts` stored only `capture` actions. `runtime.ts` remembered them only for read-only first-step capture, so navigation, filling and clicking could not become reusable workflows. Compacting observations reduces prompt payload but does not eliminate per-step decisions.

1. Record Leader's successfully completed transition sequence, including navigation, filling, selection, clicking and final capture. Bind values explicitly to typed intent inputs; never infer substitutions merely because two strings happen to match.
2. Replay validated actions locally in each Minion's own Space. Re-resolve stable semantic targets on every document; never reuse transient DOM IDs or stale coordinates. Retain policy, approval, cancellation and worker limits on the existing action path.
3. Give transitions preconditions and expected outcomes. Wait locally for readiness and success/error branches. A layout mismatch returns the affected Minion to Leader with evidence rather than sending every normal step to the model.
4. Preserve write uncertainty: after possible dispatch, read back before retrying. Do not restart an entire workflow following a failed final capture or unknown submit result.
5. Use fresh screenshot/zoom targeting only when semantic controls cannot express the task. Bind visual evidence to Space, document and viewport and invalidate it after navigation, scrolling or layout changes. Report observed actions and local reuse counts separately from AI calls.

## Applied to Tabinet in this change

`electron/master/workflows.ts` implements a deliberately smaller declarative transition library. Master can assign a shared workflow name and separate named inputs; Leader teaches one scout, then matching Minions execute the learned steps locally inside their own Spaces. Typing binds an explicit input name, never another worker's literal text. Saved scope/control signatures are hashes; typed values and transient node IDs are excluded from templates. A fresh unique semantic control must resolve before every action, and the existing host policy, approval and cancellation path still runs.

The current library supports unique control clicks, explicitly bound typing without Enter submission, stable field capture, reading and bounded waits. It does not learn literal selections, arbitrary code, screenshots, coordinates, uploads, desktop/workspace actions or model-written final answers. Mismatched observed control structure returns the worker to Leader. A dispatched step advances its cursor once; mismatch disables reuse for that worker and retries do not restart the learned sequence. This is not a durable business-effect journal or proof that a remote write succeeded. Explicit outcome predicates, richer readiness/error branches and uncertain-write reconciliation remain work described in `ARCHITECTURE.md`.

Focused check `node scripts/leader-workflow-check.cjs` passed with real Chromium pages and a deterministic local provider: three independent Spaces, twelve form actions, four scout decisions and eight local reuses; a new goal reused all twelve steps with no added Leader action decisions. Each form retained its own recipient/body and one actual fixture commit. Templates contained no fixture input values and no screenshot/image parts were used. Changed/ambiguous controls rejected lookup. These counts establish the fixture result, not a general website speedup or exactly-once guarantee.

No live provider run, arbitrary-site reliability claim, or 100-worker load test was performed in this change. Pomerado was studied, not installed or vendored.

# Creator and Personal Releases Implementation Plan

> **For agentic workers** Use superpowers:executing-plans to implement this plan task by task. Check off steps only after verifying them.

**Goal** Give Creator a way to solve missing capabilities, produce private changes to Tabinet itself, and carry those changes forward when the owner publishes a new official release.

**Architecture** The official repo supplies a pinned base commit. A Tabinet-managed build service applies a user's approved changes in an isolated checkout, builds a private candidate, and delivers it through a separate installation-targeted release path. The running app has a shorter path for tools assembled from its existing operations.

**Tech stack** Git, the current TypeScript/Electron app and electron-builder, Windows x64 for the first trial, a managed job queue and private artifact store, and a trusted installer outside the generated app.

**Product contract** Read `AGENTS.md` and the scope below. `docs/ARCHITECTURE.md` describes the existing Master runtime and its proposed effect journal. The owner controls the official repo and public releases. The user controls which personal changes to install.

## Scope and decisions

- Creator sits above Master for capability development. Master owns the goal and explains the situation, Leader identifies the blocked operation, and Minions carry out intents in their own Spaces. Host policy controls execution, publishing, and installation.
- The owner can use a public or private repo. Give a service-managed mirror read access to official source, then give each build a read-only source snapshot and its own writable checkout. Keep personal commits and artifacts scoped to the user's installation. Users need no GitHub account. One selected Windows installation per personal build is the first delivery target.
- Stable remains the default app. Trial personal builds run alongside it with a separate application identity and profile in an isolated Windows environment. A separate profile is for state separation. The runtime isolation must also restrict filesystem, credential, and network access. Broader rollout of generated changes to Electron main or preload depends on a reviewed trust model.
- Keep the browser columns and tabs central, reuse the existing menus and Kanban, and keep Concept B navy, white, and Tabinet blue. Present Creator's Yard as a dedicated window reached from Master or the existing menu. Get the owner's selection between two raster mockups before implementing this new window. Read `design-taste-frontend` first and the `animate` skill and recipes if the window needs motion. Use actual job events for status.
- Preserve per-Minion Space and device behavior, the default of 100 parallel workers, user-selected positive or unlimited concurrency, and run limits that default to Unlimited. The same chosen limits and accumulated usage survive interruption. Approval of a tool or build leaves the goal's existing browser and external-action approvals in force.
- First proof uses two distinct installations and two official source commits. The trial targets one owner-operated installation. General customer rollout, cross-device sync, and automatic updates without review are later decisions.

## Current starting point

`package.json` has Windows x64 packaging, an unpacked `package:win` command with `--publish never`, and `publish: null`. `electron/IPC/AutoUpdaterHandlers.ts` has conventional check, download, and install handlers. `electron/profile.ts` already supports an explicit profile path and contains a workspace-copy path for previews. The personal trial needs an explicit profile so that import is controlled. `electron/master/runtime.ts` saves goal snapshots and supports retry, but restart marks active Minions interrupted and retry clears selected Minions' results and step counts. The current checkout contains substantial work outside the latest commit, so the owner first needs to identify a committed baseline that actually includes the Tabinet version they intend to build from.

## Files and boundaries

These paths are proposed. Keep the service and installer independently deployable from Electron.

| Area | Files and responsibility |
| --- | --- |
| Shared release data | `shared/creator/contracts.ts` defines the records exchanged by the build service, installer, and app. |
| Official source and private builds | `services/creator-build/source.ts` resolves a trusted official release and stages a private checkout. `services/creator-build/worker.ts` applies commits, runs checks, and packages. `services/creator-build/jobs.ts` owns job state, build logs, and installation-scoped patch history. |
| Delivery and rollback | `services/creator-build/releases.ts` authorizes a candidate and publishes its signed manifest. `tools/personal-launcher/` verifies the package, launches the selected version, and owns the rollback pointer. `electron/profile.ts` binds the personal build to its own profile. |
| Creator and Master | `electron/creator/coordinator.ts` owns requests, deduplication, and result routing. `electron/creator/capabilities.ts` validates and registers callable tools. `electron/master/checkpoints.ts` owns durable continuation data. `electron/master/runtime.ts` and `src/master/types.ts` wire those outcomes into the existing scheduler and Master conversation. |
| Creator's Yard | `electron/creator/ipc.ts` and `electron/preload.ts` provide a narrow, sender-checked bridge. `src/creator/CreatorYard.tsx`, `src/master/MasterDock.tsx`, and `src/components/options-menu.tsx` provide review and entry points. |

## Shared contracts

- `OfficialRelease` carries a release ID, display version, exact Git commit, and digest of the owner's build inputs. The service obtains it from an owner-controlled release record. An app version string alone cannot choose a checkout.
- `PersonalChange` carries a stable change ID, a pinned commit, a plain-language intent, and an acceptance check. Store the last approved ordered list and any candidate lists per installation. `BuildRequest` contains the installation, the base release, and the exact candidate change list. The service derives ownership from the caller's authorization. Approval promotes the reviewed list only if its base and parent list are still current.
- `PersonalManifest` carries the installation ID, base release ID, ordered change digest, candidate ID, increasing personal revision, platform, package digest, and expiry. The signing service signs this record only after policy checks and approval for that exact candidate. The installer pins the verification key and checks the audience and package bytes before launch. A retained locally verified prior build is the explicit rollback exception to the increasing-revision rule.
- `CapabilityGap` carries goal and revision IDs, Minion and step IDs, the required operation, expected output, and local input references. `GoalCheckpoint` adds completed dependencies, Space and tab references, file identities, consumed budgets, and the pending action's effect state. The coding service gets a minimal redacted description and synthetic fixtures. Personal task files stay with the local runner in the first trial.

## Task 1 — Produce a private build from a pinned official commit

**Files** `shared/creator/contracts.ts`, `services/creator-build/{source,worker,jobs}.ts`, `scripts/creator-build-check.cjs`.

**Interface** `buildPersonal(request: BuildRequest): Promise<BuildOutcome>` returns the candidate's base, applied commits, check results, package digest, and artifact reference, or a structured failure with no candidate ready for delivery.

- [ ] Write `node scripts/creator-build-check.cjs` around a fixture Git repo and a private per-installation patch. Assert that a clean build uses the exact official commit, a neighboring installation gets none of the patch data, and the upstream ref and release record remain unchanged. Run it before wiring the service and confirm it fails for missing build behavior.
- [ ] Record one real committed Windows baseline and its lockfile and toolchain inputs. Configure the service to resolve only registered official releases. Start each job in a disposable worker with a scoped source snapshot and a pinned dependency cache. Keep signing, public publishing, browser profiles, and task credentials outside the build worker.
- [ ] Apply the candidate commit list in order and run `npm run package:win`, which typechecks, builds, and produces a Windows directory package with publishing disabled. Use an owner-controlled build entry point and config in the worker. Record the result and digest in `jobs.ts`. Keep Creator's code-generation step outside the packaging worker. A trusted check harness supplies the acceptance check, so the generated patch cannot make its own failing test pass by editing it.
- [ ] Rerun the focused fixture check and package the committed Windows baseline in the isolated worker. Confirm the official ref and public release destination receive no writes.

## Task 2 — Install one candidate on one installation

**Files** `services/creator-build/releases.ts`, `tools/personal-launcher/`, `electron/profile.ts`, `scripts/creator-install-check.cjs`.

**Interfaces** `approveCandidate(installationId, candidateId, packageDigest)` authorizes the exact reviewed build. `stagePersonal(manifest, archive)` verifies and stages the package. The launcher activates or rolls back a verified version independently of that version's code.

- [ ] Write `node scripts/creator-install-check.cjs` for two installation identities. Assert that the second identity rejects the first one's manifest even with the bytes in hand, a changed package fails verification, and changing the candidate after approval requires fresh approval. Confirm the check fails before implementation.
- [ ] Pair the trial installation and protect its credential outside generated code. Require authenticated, installation-scoped retrieval. Return the signed manifest only for the approved candidate, use a separately protected signing service, and publish into private storage. Keep stable update metadata out of this path. Deliver a package for the trusted launcher, with verification before any extracted files are launched.
- [ ] Stage each version separately. Switch only after the staged app starts and reports readiness. Retain the prior verified build. Exercise first-launch failure and interrupted installation in the same check. For the trial, give the isolated personal app an explicit profile. Use versioned profile snapshots for destructive migrations and show which data snapshot rollback would open. Never overwrite the stable profile with a personal snapshot.
- [ ] Rerun the installer check and complete one manual install and rollback on a Windows test installation. Confirm stable Tabinet still opens its own profile and uses its official release path. The audience check governs the managed installer. It cannot prevent an administrator from extracting executable bytes on a machine they control.

## Task 3 — Bring personal changes forward to the next official release

**Files** `services/creator-build/{source,worker,jobs,releases}.ts`, `scripts/creator-build-check.cjs`.

**Interface** `rebuildPersonal(installationId, nextReleaseId): Promise<BuildOutcome>` takes the last approved change list and uses the next registered official commit as its base. Serialize release decisions per installation and refuse stale approvals.

- [ ] Extend the existing fixture check with an official `2.4` and `2.5`, and personal changes A and B. Assert that a successful rebuild contains the `2.5` change plus A and B. Exercise a patch conflict and a clean application whose behavior check fails. In both failures, the candidate must remain unavailable and the approved change list must remain recoverable.
- [ ] Trigger the rebuild when an owner-controlled release record is published. Use a fresh checkout and cherry-pick the private commits. Creator can propose a repair against the new base. Store the proposed repair alongside the previous approved changes until the user approves the replacement build. Retry the same job idempotently when a release event is delivered twice. Supersede a pending candidate if a newer base or approved change list wins.
- [ ] Surface the verified new build or the specific failed check. Keep official stable directly available when the personal build cannot follow a security release. Report which personal behavior is temporarily unavailable. If an official release incorporates a personal change, verify that behavior before removing its redundant patch from the next proposed change list.
- [ ] Rerun the build and installer checks against the new base and verify a stable-only installation receives the official version through its usual path. [Git cherry-pick](https://git-scm.com/docs/git-cherry-pick)

## Task 4 — Let Creator unblock a live run

**Files** `electron/creator/{coordinator,capabilities}.ts`, `electron/master/{checkpoints,runtime}.ts`, `src/master/types.ts`, `scripts/creator-resume-check.cjs`.

**Interfaces** `requestCapability(gap: CapabilityGap)` returns a proposal ID or the existing one for the same pending operation. `resumeCheckpoint(id, capabilityVersion)` verifies the current goal revision, inputs, permissions, and effect state before continuing the saved step. An installed build is one possible resolution, alongside an approved callable capability.

- [ ] Write `node scripts/creator-resume-check.cjs` using the existing Electron fixture pattern. Create a goal with a completed sibling, a blocked Minion holding downloaded files, and a dependent Minion. Restart before approving a proposed tool. Assert that the original Minion resumes with the same inputs, the sibling is preserved, and the dependent starts after verified output. Cover an uncertain external write and a stale goal revision in that scenario.
- [ ] Add a typed missing-capability result to the scheduler. Persist the checkpoint before the proposal is dispatched. Leave independent work eligible to run. Treat denied permissions, login, and uncertain external effects as distinct outcomes. On recovery, reobserve or reconcile any external action whose result is uncertain before considering another attempt. Stop and goal revision changes invalidate queued continuations.
- [ ] Give Creator a small catalog of typed file operations for the trial. For example, compose a reusable tool that combines downloaded CSVs, normalizes columns, and removes duplicate rows. Use a declarative plan interpreted by the host. Validate the candidate tool against an independently defined fixture. After approval, register the exact version with explicit input and output scopes, and dispatch it to the waiting step. A later run can reuse that version.
- [ ] For a gap that needs an app change, give Creator the report and an isolated editable checkout of the approved base and personal changes. Let Creator inspect source, propose a patch, and record its intended behavior. Save the resulting commit in the private workspace and submit it as a candidate through Tasks 1–3. Use a simple non-media behavior change for the trial, such as adding a local summary field to the completed-goal export. Keep the release machinery and privilege checks outside the permitted patch surface.
- [ ] For a build that requires switching applications, export a versioned handoff containing the saved goal and approved local file references into the isolated trial. Import it explicitly, revalidate the inputs, and resume in the receiving version. Keep browser credentials in their originating profile. Where a page needs reauthentication or lost unsaved state, pause at that step and tell the user what is needed.
- [ ] Run the focused resume check and a single end-to-end goal through approval and reuse. Measure actual restart recovery and report any path that still requires a manual handoff.

## Task 5 — Give the user a place to review Creator's work

**Files** `electron/creator/ipc.ts`, `electron/preload.ts`, `src/creator/CreatorYard.tsx`, `src/master/MasterDock.tsx`, `src/components/options-menu.tsx`.

**Interface** The trusted app exposes proposal listing, detail, and approval scoped to the current installation. Approval names an exact candidate ID and digest. The Yard presents stored events rather than model-written progress estimates.

- [ ] Generate two raster mockups and present each with its visual direction, interaction, and any purposeful motion. Get the owner's selection before writing the new UI. Work on Tasks 1–4 can proceed independently of this visual gate using fixture or developer controls.
- [ ] Build the selected Creator's Yard window with logs, reports, drafts, proposals, and recommendations. Link proposals back to their goal and blocked Minion. In review show what changed, the checks run and their results, requested access, and any restart or fallback. Add a **Review update** entry in Master and a **Creator's Yard** entry in the existing menu. Preview old candidates without allowing their approval after supersession.
- [ ] In a real Electron session, review and approve a waiting proposal, close the Yard and return to the goal, and inspect a failed upgrade and its stable fallback. Check keyboard operation, narrow window behavior, and reduced motion where applicable.

## Review focus and release decision

| Failure to catch | Check |
| --- | --- |
| Private patch, build artifact, or approval goes to the wrong installation | Tasks 1 and 2 fixture checks, with two installation identities |
| Package changes after approval or installation fails partway through | Task 2 integrity and rollback check |
| Next official version applies a patch cleanly but changes its behavior | Task 3 regression and conflict cases |
| App resumes an action already dispatched to a website | Task 4 uncertain-effect case |
| Restart or an edited goal consumes the wrong inputs or resumes stale work | Task 4 restart and revision cases |

The first milestone is a Windows trial that proves private installation, a subsequent official update with the private change reapplied, rejection on the second installation, and rollback. The second milestone demonstrates a blocked Minion continuing after approval and restart, with that same result visible in Creator's Yard. Report the checks run and the supported patch surface before widening access. A fully autonomous rewrite of the trusted installer, signing policy, or privileged host is outside this trial.

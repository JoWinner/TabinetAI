# Tabinet mission runtime implementation plan

> Execute directly in this session. User explicitly authorized development and very limited checks; no additional approval gates or broad test suite.

**Goal:** Deliver a usable desktop application for one goal across many browser tasks, with shared planning, individual evidence, live control, history, export, and configurable AI.

**Architecture:** A trusted Electron controller owns a bounded pool of sandboxed pages. A single typed extraction plan is reused across the batch; missing selectors trigger a bounded site-specific repair. Workers retain independent results and source evidence. AI providers live in the main process, with OS-encrypted API credentials and actual usage accounting. The original browsing workspace remains accessible.

**Stack:** Existing Electron/React/TypeScript/Vite; native Node HTTP and child processes; no cloud backend.

**Scope:** Research/extraction from URLs and existing in-app tabs; reusable user-editable CSS extraction plans; real local research example; API provider and existing Codex CLI adapters. Arbitrary autonomous purchases and outbound messaging require a later action-policy implementation and are not represented as supported.

## Tasks

- [x] Contracts and validation: bounded mission inputs, typed plans and extraction fields, public network URL checks, durable snapshots and interruption recovery.
- [x] Main runtime: browser pool, per-page extraction evidence, pause/resume/cancel/retry, timeout and cleanup, shared planning/repair, CSV/JSON export, credential storage, isolated development profile.
- [x] Mission interface: warm graphite/green functional workspace, goal composer, plan review, worker list, inspector/results, history, settings, browser workspace navigation. No decorative motion.
- [x] Package and verify: compile, focused integrated smoke check, Windows distributable and launch. Report precisely what ran and provider-dependent limitations.

## Review focus

Cancellation during navigation; close/restart during a mission; cross-task fact leakage; untrusted page instructions; missing fields; HTTP failures; provider timeouts; secrets in persistence/export; unbounded parallelism; old browser workspace compatibility.

## Progress

- Planning: complete. User request overrides extensive TDD/process gates; checks remain narrowly scoped.
- Compilation: TypeScript and Vite production bundles passed.
- Focused Electron smoke: 16/16 independent pages, 64 evidence records, delayed page captured, 15 plan reuses, zero model calls. Reruns were limited to resolving protocol registration and a concurrent-build timeout; no broad test suite was run.
- One live Codex CLI request passed using the existing ChatGPT sign-in. Provider-reported usage: 13,505 input tokens, 9,216 cached input tokens, 15 output tokens. Other API adapters were not exercised with paid credentials.
- Native UI review: welcome, plan review, deployment, and 16/16 results inspected in the development app. The direction uses dark green navigation, pale neutral work surfaces, system typography, and a task/evidence layout. State changes are immediate; no decorative animation. Selecting a source opens its individual evidence alongside the shared mission.
- Independent code review: five findings fixed and confirmed by the reviewer (credential scope, per-session example protocol, tab persistence across routes, plan invalidation, learning cancellation).
- Windows packaging: unsigned unpacked application built from the installed Electron runtime. Signing/editing disabled for local builds because the signing-tool archive requires unavailable Windows symlink privileges. No system settings changed and no release published.

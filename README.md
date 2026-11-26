> [Cleanup record and retained local paths](docs/CLEANUP-2026-11-26.md). Both installed apps were removed. Automatic command review blocked the remaining recursive filesystem cleanup.

> Archived for future development on 26 November 2026. Start with [the journey and maintainer handover](docs/HANDOVER-2026-11-26.md). Source and supporting evidence were preserved before local cleanup.

# Tabinet

Give Master a goal. Let your Minions work across your browser tabs.

1. Click **Master** at the top and describe what you want in the blue chat dock.
2. Answer any clarification, then review Master’s approach and choose **Go ahead**.
3. Watch Minions work in real browser panes. Open a Minion’s tab or the existing Kanban board to inspect its findings.
4. Pause, resume, stop, or give Master a follow-up in ordinary language.

Hide chat with **X**, **Escape**, or the top **Master** button. Live activity, messages, completion counts and work controls stay beside Master at the top. Click the activity to reopen the conversation; hiding preserves your draft and does not stop the Minions. API connections stream actual response text. Codex displays the actual message snapshots exposed by its CLI.

See [the development and acceptance tracker](docs/FEATURES.md) for implemented, partial, missing, proposed and retained features, with acceptance checks and evidence. Update it when a feature changes; code presence and tested behavior are tracked separately.

Master detects Codex installed on this PC. The connection button also supports OpenAI, Claude API, and compatible AI services. API credentials are encrypted with the operating system’s credential protection. Page observations needed for reasoning are sent to the selected AI connection.

Browser actions include navigation, links, typing/search, selections, scrolling, condition waits, frame/shadow controls, reading, device views, custom identities, screenshots and approved visual clicks. Each browser Minion owns a persistent Space with separate cookies, storage and tabs. Selecting an existing tab creates an isolated copy of its address; the original remains yours. New work never auto-focuses a pane or uses the global mouse/keyboard. Popups stay in their Space and require URL approval during automation. Minions can switch among their own pages, manage browser columns/tabs through explicit workspace assignments, create or move Kanban tasks, and perform uploads. In Full access, task downloads save automatically into separate goal/Minion folders and can be uploaded by their recorded download IDs without file pickers; both the local path and source/destination URLs are recorded. Other permission modes retain user-selected upload flows. Optionally copy starting-site sign-in cookies into a new Space once; cookies are never continuously synchronized and local storage is not copied. Account-side actions may still affect the same remote account. Password entry uses explicit manual takeover/resume. Minions attempt authorized visible verification challenges and request help only for an actual unsupported interaction or service refusal.

Edit the approach before starting: add, remove or reorder assignments, choose source tabs to copy and set dependencies. Workspace-only assignments organize tabs and Kanban without opening a website. Explicit read-only assignments can reuse learned captures; interactive assignments always inspect their current page. Retry only unfinished Minions; earlier findings survive follow-ups. History contains saved goals and website visits. Replay a saved approach with fresh approval, or export evidence/results to CSV, JSON or Markdown. Two goals can run with a shared, user-configurable browser-worker admission limit: 100 by default, any positive custom value, or no worker limit.

The built-in example opens six fictional product pages, reads each independently, and updates the actual board without AI requests.

## Running locally

Requires Node.js and npm.

```powershell
npm ci
npm run dev
```

Run the current source build without packaging:

```powershell
npm run build:app
npm start
```

Packaging is deferred for this development batch. When needed, build the Windows app:

```powershell
npm run package:win
```

The executable is in `release/<version>/win-unpacked/Tabinet.exe`. This preview uses a separate browser profile. On its first packaged launch, it copies the original Tabinet workspace and Kanban data; signed-in website sessions are separate.

## Current boundaries

- The worker setting defaults to 100 across at most two active goals; the owner can choose any positive worker limit or remove it. Larger plans queue assignments and batches over twelve let finished tabs rest to conserve memory. Up to 40 goals and 400 conversation messages per goal are kept locally.
- Leader can learn first-step captures for explicitly read-only assignments and Minions reuse them locally on matching pages. Every page supplies its own facts. Changed structures return to Leader for inspection. Interactive assignments never reuse these recipes. Related tabs share structural observations, while analysis still uses each tab’s actual findings.
- Progress messages contain only changes, writes are batched, history is stored separately and limited to 5,000 entries, and memory pressure reduces active Minions. Cache clearing preserves your workspace and website sign-ins.
- Optional screenshots enable current visual/canvas inspection with a suitable model. This does not claim temporal video understanding. For native Windows work, select one open application in Goal limits & privacy: supported accessible controls can be read, typed, invoked, selected and scrolled with approval for every change. Unsupported native controls and other operating systems require manual continuation. Closed shadow roots and some upload frames require takeover.
- Websites can require sign-in, permission, or a manual step. Site limits and AI subscription limits still apply.
- Goal settings control time, calls, tokens, per-Minion steps and estimated cost, plus allowed/blocked sites and visual access. All run limits default to Unlimited; a chosen limit can be cleared back to Unlimited. Token/cost limits stop the next turn after the chosen boundary; an in-flight response can exceed the limit. Prices are manual estimates, not provider bills. Interrupted work retains findings and tabs and requires explicit retry.

The [architecture and ego-browser analysis](docs/ARCHITECTURE.md) explains the selected reference ideas, current implementation and proposed next contracts. No ego-browser dependency or runtime was installed.

## Focused verification

- `npm run check:product`: actual renderer/IPC/SSE/browser form flow, approvals and changed targets, selective retry, synthesis/evidence/export, file download, dependencies, independent goals, handoff, stop, site restrictions, restart, replay, retained findings, workspace-only management, read-only reuse, budgets, source-tab copying without focus theft and owned popup switching/approval/denial. Uses a local deterministic provider.
- `npm run check:spaces`: actual separate Chromium sessions, concurrent per-page input without changing the user tab/focus, cookie snapshot/privacy, storage divergence, restart and cleanup.
- `npm run check:desktop`: actual native Windows application through renderer IPC, selected-window scope, explicit approvals, read/write evidence, stop and ownership on resume.
- `npm run check:workspace`: manual browser/Kanban/History controls, private and Space cleanup, identity editor, storage bounds, credential encryption, cache preservation and a separate-process restart.
- `npm run check:browser`: actual Chromium controls, frames, shadows, capture, waits/cancellation, visual coordinates and user-selected upload plumbing.
- `npm run check:provider`: offline streaming/image/usage/retry/error/cancellation checks for the three API transports; no real credentials or remote credits.
- `npm run check:master`: hidden Master, six actual example tabs, distinct findings, existing Kanban, view, identity and popup inheritance. Set `TABINET_AI_CHECK=1` for one real Codex/two-source workflow. The optional `TABINET_RECIPE_CHECK=1` adds one real learning request across fixture pages.

The live Codex two-source goal completed in six AI turns on 2026-10-28. A subsequent popup assertion selected an existing source tab; the assertion was corrected to identify the newly created tab and checked separately. See the tracker for exact evidence, limits and remaining acceptance. No broad suite or packaging was run for this change.

## Master controls

The composer includes Ask for approval / Approve for me / Full access, provider and model selection, file attachment/drop/paste, expandable text, and image previews. Drag Master by its grip and resize its lower-right corner; position and size persist. The sound button toggles completion and attention tones. Goal settings explain model-request and per-Minion action budgets.

Parallel browser Minions default to **100**, with any positive custom worker limit or **No worker limit** available under Choose AI → More options. Separate browser Spaces have independent input; their operations do not use a shared OS pointer. Native selected-window tasks remain serialized. The focused controls check verifies three simultaneous, separately targeted browser text actions; no many-hundred-page load benchmark is claimed.

`npm run check:controls` exercises the controls and independent browser-input path using an isolated profile and deterministic local provider.

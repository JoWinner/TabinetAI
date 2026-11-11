# Tabinet Lab

> Historical Lab/Missions reference, superseded by the Master / Leader / Minions direction in `AGENTS.md`. Use [FEATURES.md](FEATURES.md) for the current product's development and acceptance status. This document is preserved to explain the earlier implementation.

An executable first release of Tabinet's goal-to-many-browser-tasks architecture.

## Use it

Launch `release/2.0.0-alpha.1/win-unpacked/Tabinet Lab.exe` after packaging, or run `npm run dev` for development. Lab uses its own profile and does not migrate the installed Tabinet application's data.

1. Click **Try 16 real browser workers** for an immediate local example. Its products are fictional; browser execution and captured source evidence are real.
2. Review the shared plan, close the dialog or save edits, and click **Deploy workers**.
3. Select a source row to inspect each captured value and its source selector/timestamp. Export CSV or the full JSON evidence record.
4. To use your own sources, create a mission, describe the research goal, and paste URLs one per line. Existing tabs from this Lab application's browser workspace can also be selected. The installed legacy app runs in a separate process/profile.
5. Connect AI in Settings to learn a goal-specific plan, repair unmatched page structures, or synthesize captured facts. Required fields are the completion condition. Missing fields are visible as tasks needing review.

## Intelligence options

- Manual capture runs without AI. It uses editable CSS selectors; it does not interpret an arbitrary natural-language goal.
- Codex uses the official executable on PATH and its existing sign-in. Install/sign in separately if it is not detected. Subscription availability and usage limits belong to the provider. Tabinet does not collect or copy your login tokens.
- OpenAI and Anthropic accept your own model identifier and API key. Compatible endpoints support local servers through an OpenAI-style chat completions endpoint.
- API keys are encrypted with Electron safeStorage and scoped to the provider/compatible endpoint. Keys are never returned to the interface or included in exports.
- AI learning, repairs, and synthesis transmit the relevant page observations/facts to the selected provider. No AI request occurs in the default example execution. Actual provider-reported token counts are recorded when returned; failed calls can consume usage without returning usage metadata.

## Runtime

The coordinator owns a queue, a bounded pool of 1–16 browser workers per active mission, and up to two active missions. A mission accepts up to 1,000 source assignments; this is an input limit, not a benchmarked capacity guarantee.

The shared plan is data: field keys, CSS selectors, extraction attributes, and required conditions. Models never supply executable JavaScript. Each worker loads its own source and produces its own values, evidence, errors, and duration. Required fields are retried briefly for dynamic content. Matching divergent structures share one in-flight repair request; repairs must preserve the original field keys and required conditions.

Pause stops dispatch of new tasks while in-flight pages finish. Cancel aborts model requests and destroys owned worker windows. Retry retains successful tasks and reruns unfinished ones. History retains up to 40 missions; export important results before creating more. Restarted operations are marked interrupted and can be retried.

Source evidence verifies what was captured from a page; it does not establish that a website's claims are true. The runtime currently handles top-level DOM extraction. It does not provide arbitrary desktop automation, visual understanding of video, cross-origin iframe extraction, purchase/send actions, or autonomous open-web discovery. Those capabilities are not represented as implemented.

## Development

`npm ci` installs dependencies. `npm run dev` opens a separate development profile. `npm run build:app` compiles renderer and main/preload code. `npm run package:win` produces an unpacked Windows app without publishing. `npm run smoke` is the single focused Electron integration check: 16 pages, including delayed content, 64 independent evidence records, no model calls.

Source modules: `src/mission` defines contracts and interface; `electron/mission` owns execution, providers, persistence, and examples; `electron/profile.ts` isolates application storage before stores initialize.

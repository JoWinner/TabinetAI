# Browser input, slow pages and unlimited defaults — 2026-10-30

Work limits now default to **Unlimited**: AI calls, actions per Minion, elapsed minutes, total tokens and estimated cost. Empty fields clear a limit. Former automatic defaults migrate to unlimited; explicitly saved version-2 limits remain intact. User-selected values are no longer restricted by the old ceilings. Provider quotas and individual request/page timeouts still apply. Parallel worker configuration retains its separate default of 100 and its existing No worker limit option.

Browser actions now dispatch native Chromium mouse movement, presses and releases, including independent background Spaces and cross-origin frames. Targets use an actual visible client rectangle, including wrapped inline links, and are checked for occlusion and replacement. Enter submits through the relevant frame's native keyboard input. The blue pointer reflects the actual operated position without an artificial travel delay.

Observations prioritize visible controls over offscreen navigation. After scrolling, the text includes the current visible area and a short page overview. This addresses the live run's repeated observation of top-of-page links/text after the browser had moved lower down. Both this case and wrapped-link targeting were reproduced by failing Chromium checks before their fixes passed.

Device views remain flexible: phone 390×844, tablet 820×1180, laptop 1366×768 and desktop 1600×1000. Master/Leader may select and change them. The preview fits both available width and height; it does not silently define the page's viewport. Actual CSS viewport dimensions, scroll position/extent and preview scale are included in observations. Sites without a mobile viewport declaration can use a wider CSS layout, as in a normal mobile browser. Native main-frame input, child-frame input and screenshots use the appropriate coordinate conversion; the blue pointer keeps a readable displayed size. Pixel-position checks cover scaled screenshots in all four views and native input in a scaled cross-origin frame.

Source tabs expose their selected device view and custom user agent to Master/Leader. A Minion copies a selected source identity into its own Space; personal source settings remain intact. Leader view changes persist in that Minion's intent for resuming. Earlier source evidence and visited URLs now accompany the latest capture, so replacing a capture does not erase Leader's research context. The context contains bounded text evidence without image blobs.

Guests register when attached instead of waiting for DOM readiness. Minion startup proceeds independently, and readiness checks wait for usable application content without waiting for unrelated images or analytics. Loading progress remains visible. Changed targets return fresh observations to Leader for recovery. Master reviews interactive completion against each assignment's current page and evidence; a pending send is insufficient. Independent completion reviews are batched. Uncertain writes are reported for inspection rather than blindly repeated.

## Focused verification

| Check | Result and scope |
| --- | --- |
| `node scripts/browser-core-check.cjs` | PASS. Unlimited defaults/migration and explicit larger limits; trusted mouse sequence; wrapped links; viewport observations beyond 80 header links; earlier evidence context; oversized and occluded targets; native Enter; scrolled pages and same/cross-origin frames; all four scaled device views and screenshot pixel positions; existing browser primitives. |
| `node scripts/mail-flow-check.cjs` | PASS. Ten actual Chromium Spaces and renderer IPC, using a deterministic local provider and a local mail sink. Ten distinct recipient-specific messages, zero duplicates, native hover/click input in every Space. One response waits 27 seconds; unrelated image requests remain stalled. Other workers proceed first. A replaced control recovers. Master rejects nine premature completion claims and verifies all ten final receipts. |
| Goal settings UI, within the mail check | PASS. Five blank Unlimited fields; save an action limit of 77; reopen, clear and save it back to unlimited. Final results also appear in the rendered UI. |
| `npm run build:app` | PASS, including both TypeScript checks and renderer/main/preload builds. Existing bundle-size, Browserslist age and dependency-eval warnings remain. |
| Focused ESLint | PASS with zero warnings for `src/components/side-tab-column.tsx` and `src/master/MasterDock.tsx`. |

Reviewed screenshots: [Unlimited settings](../output/playwright/unlimited-goal-settings.png) and [completed local mail check](../output/playwright/mail-flow-complete.png). The final harness uses software rendering and CDP screenshots after Electron's hidden-window capture returned an old compositor frame. Earlier native-input checks also passed with hardware acceleration enabled. This harness setting does not change production rendering.

## Real AI-driven ten-Minion goal

The actual app and connected Codex provider received a goal to compare ten national parks on Wikipedia, scroll, click relevant links, update existing Kanban tasks and produce a comparison. Debugging and resumes exposed the fixes described above. Wikipedia also clears tooltip titles during hover; control names now prefer visible text and labels, preventing that tooltip change from invalidating the same node. A failing native-hover regression reproduced this exact problem before the fix passed.

The final recorded segment after that correction contains 57 attempted host actions: 56 succeeded (28 scrolls, 18 clicks, 8 task updates, 1 read and 1 capture). The one rejected action tried to leave the harness's Wikipedia-only site restriction. No target-identity failures occurred in that segment. Site rules are now supplied to Master/Leader; an optional forbidden destination returns fresh feedback for choosing a permitted route. That last change passed the local fixture and was not retested against the live model.

**The live goal remains incomplete: 0 of 10 assignments finished.** The saved run reached 88 model calls across debugging and resumes, then Codex returned its external usage-limit error. The owner requested an immediate wrap-up with 9% weekly usage remaining. The live test app was closed and no further live model requests were made. All five Tabinet run limits remain zero/unlimited; provider quotas remain external.

Evidence: [goal](../output/live-browser-goal/goal.txt), [latest full result](../output/live-browser-goal/result.json), [snapshot when stopping](../output/live-browser-goal/stopped-for-weekly-limit.json). These are debugging/resume records, not a clean-run throughput benchmark.

The final local mail check passed with ten distinct messages and zero duplicates. Native input began around 3.7 seconds, the first message reached the local sink around 3.9 seconds, and the delayed response arrived around 29.3 seconds. The check also passed source-identity cloning, preservation of the personal mobile source, preview resizing, readable pointer size, stale-control recovery, optional blocked-link recovery and premature-completion refusal. See [durable local result](../output/playwright/mail-flow-result.json).

No real Zoho mailbox was operated, no real emails were sent, and no 100-worker load benchmark or installer build was run. The local fixture proves the bounded interaction and verification paths, not general model reliability on Zoho. The temporary pointer diagnostic that produced the reported EPIPE dialog was stopped and removed.

# Tabinet product direction

The owner's latest instructions supersede the earlier Lab/Missions dashboard implementation and its plan. Preserve existing work for reference; do not treat that implementation as the approved product direction.

- Build a browser that AI operates across multiple tabs. Browser use and automation are the core product; structured extraction alone is insufficient.
- Design for ordinary people. Natural-language requests, clarification, explanations, approval, and follow-up are the main interface. Technical instructions should also be understood by AI without forcing ordinary users to learn implementation terms.
- Keep the owner's terms: Master, Leader, Minions, and intents. Master clarifies the goal and explains the proposed approach; Leader discovers the workflow; Minions perform distinct assignments toward the goal.
- Use the original Tabinet interface as a reference: browser columns and tabs remain the primary workspace, with modals and existing menus. The owner selected concept B, using Tabinet BLUE instead of purple. Use navy, white and blue; no purple AI accents. Do not impose the green Missions dashboard, a permanent sidebar, or another generic dashboard style.
- Reuse the existing Kanban board and History menu rather than creating competing pages for those functions.
- AI should be able to create columns and tabs, create/move Kanban tasks, create/switch user agents, and choose mobile/tablet/laptop/desktop views as needed.
- Preserve flexible device views, user-agent manipulation/cloning, and side-by-side panes. Pane size is a preview of the selected page viewport. Master/Leader may choose and change a Minion's device view and identity during work; preserve personal source-tab settings and apply the declared view accurately rather than forcing every tab to desktop.
- Each Minion operates its own browser Space with independent browser input. Parallel Minions default to 100; 100 is not a ceiling. Users can choose any positive worker limit or remove the worker limit so Master can assign what the goal requires. Do not restore a hidden eight-worker cap or silently reduce work to one worker under memory pressure. Report actual failures and distinguish verified behavior from unrun load tests.
- Run limits are unlimited by default: tokens, browser actions per Minion, AI calls, elapsed time and estimated cost. Apply a run limit only when the user chooses it, allow clearing it back to Unlimited, and do not impose a prompt-level step ceiling. Preserve explicitly chosen limits across restarts.
- Show actual work with dynamic, interruptible progress and loading states: Master detailing the goal, Leader figuring out the workflow, generating intents, creating Minions, and individual Minions working. Never present illustrative activity/counts as real execution telemetry.
- Before implementing a new UI/UX direction, generate two raster image mockups for the owner to choose. Wait for that choice. Continue an already selected direction without repeatedly asking for the same approval.
- Follow the owner's global design-taste-frontend preference and animate companion for motion. Motion should communicate state, work, and spatial changes; support reduced motion and preserve readable/stable task content.
- The owner requests swift, direct implementation and only a very small number of necessary checks, without a broad test suite.

## Current visual proposals

Concept B is approved for implementation, with purple replaced by Tabinet blue. A is a reference for expanded conversations only:

- `design/mockups/master-conversation-a.png`: central Master conversation modal over the browser columns; stage-by-stage work explanation, natural-language follow-up, minimize to watch tabs.
- `design/mockups/master-working-b.png`: compact bottom Master control with live activity, labels on working tabs, and the existing-style Kanban modal. Browser pages remain prominent.

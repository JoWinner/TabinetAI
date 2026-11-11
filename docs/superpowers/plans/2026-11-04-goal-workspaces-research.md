# Goal workspaces and research recovery

User bug report: New Goal must create a browser column; Kanban must separate tasks by goal; research workers are blocked by read-only policy when they need to dismiss overlays or inspect product specifications.

- [x] Add persistent goal ownership to browser groups and Kanban tasks/lanes. Keep legacy personal work. Migrate only known minion-owned legacy records. Avoid mutable active-goal ownership shared across background runtimes.
- [x] Create a goal column at goal creation, keep the plan title synchronized, route new Minion tabs/popups to the same goal without changing Space isolation, and persist through switching/restart.
- [x] Keep the existing Kanban modal and styling; add explicit goal selection and filter all display/creation/edit/move operations to their owner. Model-facing board context must be scoped too.
- [x] Allow narrowly evidenced research presentation controls in read-only work (close/decline overlay, expand product facts). Continue refusing purchases, sign-in, text entry, submissions and arbitrary coordinate mutations.
- [x] Verify two separate goals plus three research workers and a dependent recommendation with real Electron pages and deterministic local provider. Verify forbidden actions deliver no input, persistent ownership, task separation and existing legacy work.
- [x] Build/typecheck, inspect the rendered changed flow, package Windows artifact, and record precisely what was exercised. Do not claim the external Logitech goal completed based on local fixtures.

Results: `docs/VERIFICATION-2026-11-05.md`. Runnable Windows directory build: `release/goal-fixes-2026-11-05/win-unpacked/Tabinet.exe`.

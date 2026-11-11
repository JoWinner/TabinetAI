# Tabinet execution reliability

Approved brief: implement the six improvements proposed in this chat, preserving the existing browser workspace and independent Minion Spaces. User requested parallel implementation and only core behavioral checks.

Architecture: keep Electron/CDP as the browser engine; add explicit action evidence and observation coverage to existing contracts. Resolve shared decisions separately in each worker. Keep native desktop automation behind the existing adapter and optionally support an owner-configured pinned agent-desktop executable without automatic downloads.

Constraints: preserve existing uncommitted work; default 100 workers with arbitrary positive or unlimited setting; unlimited-by-default run budgets; existing approvals and personal-tab settings; no new visual direction or dashboard.

- [x] Browser worker: receipts distinguish non-delivery, uncertain delivery, dispatched input, and observed postconditions. Coverage records partial observations and frame omissions. Verify real browser input, stale targets, and cancellation with focused fixture checks.
- [x] Runtime worker: remove positional target remapping; match unique semantics per worker and inspect ambiguous targets. Persist receipts, enforce safe recovery, and ground completion in fresh evidence. Verify reordered controls and uncertain writes.
- [x] Desktop worker: retain native Windows fallback and add optional pinned sidecar integration. Preserve exact windows, qualified refs, honest coverage, cancellation, and delivery states. Verify the process protocol and existing native behavior where available.
- [x] Integrator: inspect all changes, build/typecheck, run one local end-to-end goal/workflow check and independent-Space checks. Record actual results and limitations; fix integration failures.

Review focus: wrong-worker targets; duplicate mutations after timeouts; partial trees mistaken for absence; cancelled operations reported as never delivered; browser work serialized by desktop locks; existing workflows and exports retaining truthful evidence.

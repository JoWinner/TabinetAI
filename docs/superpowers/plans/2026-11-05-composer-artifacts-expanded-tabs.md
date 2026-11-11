# Composer artifacts and expanded tabs

Approved: C1 v2 compact inline files and T1 v2 header tabs. The address-row grid becomes Search. Proceed directly in the existing checkout and preserve unrelated work.

1. Add a persistent file engine: AI-supplied document/data content becomes valid PDF, DOCX, CSV, JSON and text files; capable configured providers generate actual image/audio bytes. Save immutable versions, validate paths and file formats, propagate cancellation and failures.
2. Extend Master planning and final synthesis to request files when appropriate, attach only successfully created files to the response, preserve revision context, and expose goal-scoped preview/save IPC. Selected expanded-page context must come from the actual owned guest rather than renderer-supplied page text.
3. Add compact icon-action file rows and safe document/image/audio/data previews with real save/download confirmation. Keep files attached to the originating goal and response across restarts.
4. Expand existing mounted browser guests over the workspace without remounting. Header logo, Workspace/page tabs, existing icon menus and Master remain usable; Search submits address/search. Preserve selected viewport, identity, input state and AI control boundaries.
5. Verify the file engine and Master flow with focused deterministic fixtures, then Electron expand/return/search and preview/download interactions, typecheck and build. Review only changed features. Live provider generation requires the user's selected capable service; do not represent fixture responses as live generation.

Interfaces: GeneratedArtifact metadata is shared between engine and UI; MasterAPI previewArtifact(goalId,id), downloadArtifact(goalId,id), send(text,attachments?,{tabId}?). ExpandedTabsProvider exposes activePage.id for Master.

Review focus: stale async responses after switching goals, revision preservation, malicious file paths and generated HTML/SVG, unsupported media capability, live guest identity and viewport, direct current-page requests and cancellation.

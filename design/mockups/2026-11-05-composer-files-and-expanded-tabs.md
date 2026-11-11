# Composer files and full-workspace tabs — proposed UI

Status: owner approved revised C1 and T1 and authorized implementation. The address-row grid was replaced with Search. Implemented and verified; see docs/VERIFICATION-2026-11-05-COMPOSER.md.

## Owner's selected revisions

- C1: shrink inline files to compact rows and use icon-only preview/download controls. Retain filenames and useful metadata, with accessible names/tooltips in implementation.
- T1: move Workspace and expanded-page tabs into the top header; remove the side tab panel. Replace the Tabinet wordmark with the actual existing app logo. Remove New column and header action text buttons; use compact icons for existing app functions.
- The original floating Master capsule was a proposed composer reopener. The revision omits it to keep the page clear; Master remains reachable from its header icon.
- The original Open window control meant a separate Tabinet window, not opening the default browser. The revision omits this visible control; existing window functionality is not removed by a mockup.
- Return to the column workspace by selecting its header tab. Preserve live page state, Space/session, user agent and selected device view.

## Shared direction

Continue approved concept B in Tabinet navy, white and blue. Browser columns remain the main workspace. Master, Leader, Minions, existing History and Kanban retain their roles. This is functional app UI, so the public marketing-page direction draw and composition quotas do not apply.

References: existing master-working-b.png (layout only; replace purple with Tabinet blue), output/playwright/ui-master-hover.png (current visual tokens), owner's attached Target browser screenshot (full-page browsing reference, not instructions).

## Composer options

- C1: Files attached to Master's response. Inline previews and individual downloads; natural-language revisions in the same conversation.
- C2: Centered document/media preview over the workspace. Select another output, download, and ask for a revision within the preview.
- C3: Resizable bottom results tray beside the conversation. Browsing, files and follow-up remain visible together. No permanent sidebar.

Example files and contents shown in these mockups are illustrative design samples, not completed generations or execution telemetry.

## Expanded-tab options

- T1: Full-workspace browser page with a side tab and explicit Return to columns control.
- T2: Full-workspace browser page with source-column breadcrumb and compact Master composer.
- T3: Edge-to-edge browser page, compact side tab and revealable return/window controls.

All three interpret the request as expanding a live page over the main workspace, reachable through a side tab; separate Real Tab/Window remains available. Returning must retain source tab state, navigation, browser Space/session, chosen device view and user agent. Expanding must not silently give manual input control over an AI-controlled Minion.

## Intended file behavior after selection

The selected AI chooses or follows requested deliverables and supplies their content using the generation tools supported by its connection. Tabinet persists real files with conversation/goal ownership, filename, media type, size and actual creation status. Render text/data into proper file formats; image/audio generation requires a capable configured tool or provider. Unsupported generation must produce an honest actionable message, never a fake file or renamed extension. Preview, save/download, reopen after restart and follow-up revisions are required. Preserve earlier versions when revising.

## Motion

Use motion only for feedback and occasional preview spatial transitions. Stable readable content and actual status labels; no fabricated progress percentage. Reuse existing tokens. Modal preview may use a short opacity/transform transition; frequent tab switching and keyboard actions are immediate. Reduced motion removes spatial transforms. No decorative movement or hover-dependent essential controls.

## Focused verification after implementation

Verify AI request -> real saved artifact -> accurate preview -> downloaded bytes, supported format validity, restart persistence, revision behavior and truthful unsupported-tool handling. Verify expanded live-page input/navigation and returning without resetting source session/device settings. Run only focused core checks plus typechecking and real Electron/browser UI review for changed behavior. No tests have been run for these raster proposals.

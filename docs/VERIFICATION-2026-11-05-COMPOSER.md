# Composer files and expanded live tabs

Implemented approved C1 compact file rows and T1 header tabs, replacing the address-row grid control with Search.

## Behavior

- Master receives the selected expanded tab's actual observed page through the main process, along with original file specs when revising earlier outputs.
- The selected AI returns file specifications as part of planning or final synthesis. Local rendering creates valid PDF, DOCX, CSV/TSV, JSON, text/Markdown, HTML and SVG. OpenAI-compatible image and speech endpoints create raster images and narrated audio using the configured connection. Unsupported media reports a real error and produces no fake file.
- Files are saved atomically under the app profile, attached to the originating response and goal, retained through restart and long conversations, and revised into separate immutable versions.
- Compact eye/download actions open actual previews and a Save dialog. PDF pages render through a lazy-loaded PDF.js canvas; Word has an explicitly labeled text preview; CSV has a table; image/audio use actual decoded media; HTML is static and sandboxed.
- Expanded tabs use the original mounted guest. Forms, sessions, scroll, navigation, user agents and chosen device view survive expand, switch and return. Master opens over the active page. AI-controlled Spaces retain input protection.
- Generation uses actual status text, supports Stop and chosen run limits. Image/speech charges are separate from the displayed text-token cost estimate.

## Focused checks

- `npm run check:artifacts`: parse real Unicode PDF/DOCX and tables, CSV formula protection with numeric negatives preserved, saved versions/restart, invalid paths/formats, abort, media endpoint contracts and returned byte validation.
- `npm run check:composer`: selected-AI file output becomes a saved response attachment, original content reaches revision requests, earlier versions persist after restart and more than 400 conversation messages.
- `node scripts/composer-ui-check.cjs`: actual composer and IPC to selected live page, PDF/Word/CSV files, painted PDF pixels plus extracted text, preview/download/saved bytes, decoded PNG and WAV from local media endpoints, static hostile HTML, unsupported media and cancellation.
- `node scripts/expanded-tabs-check.cjs`: live guest identity, form/scroll/session retention, header switching, source retention on close, declared mobile viewport, URL and natural-language Search, Master overlay and controlled-Space input protection. Includes delayed-selection regression fixture.
- `npm run build:app`: TypeScript and production build. Focused ESLint runs only on changed React components.

Tests use isolated temporary profiles and deterministic AI/media fixtures. No live paid image/speech generation, external model-quality evaluation, 100-worker load test or new installer validation is claimed.

## Review fixes

- Preserve artifact-bearing messages when compacting ordinary chat history.
- Escape potentially executable CSV strings while retaining genuine numeric negative values.
- Cancel pending expanded-tab selection when a newer choice or close supersedes it.
- Replace the unreliable native PDF frame with verified rendered PDF pages; wait for compositor frames before capturing hidden-window screenshots.

Screenshots: `output/playwright/composer-files-live.png`, `composer-pdf-live.png`, `expanded-tabs-live.png`, `expanded-tabs-narrow.png`. They contain explicitly test-generated sample data, not live research findings.

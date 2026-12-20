# Qualivern — authenticated service redesign

## Scope

The existing Java API, database, authentication, route names, score calculations,
job-provider support and stored-record formats are unchanged. The single warm
cream / blue / vermilion / mustard brand remains. No new packages, generated
user data, new score formulas, or artificial waiting states were introduced.

The previous universal card component was replaced with open semantic service
sections. Content is grouped with headings, whitespace, dividers, selective
accent surfaces and source/document views; bordered containers remain where
appropriate for input fields, document paper, dialogs and actionable feedback.

## Page-by-page implementation

| Route | Workspace and behavior |
| --- | --- |
| Overview | Continuous performance strip, recommended next action, trend chart, opportunity and application ledgers. |
| Resumes | Searchable document library and separate document reader with zoom, all existing resume actions and version history. |
| Analysis | Collapsible input setup, document/analysis companion panes, prominent genuine score, filterable qualification distribution and expandable evidence. Find a literal source passage in the submitted document with a matching highlight, or an explicit unmatched notice. |
| Comparison | Ranked opportunities retain their separate expansion controls; detailed evidence uses the same report vocabulary and source reader. |
| ATS | Diagnostic console with source tabs, verified coverage gauge, category selection, searchable-by-status findings disclosures, recommendations and extracted text. Category selection intersects with the existing status filter. Text-only coverage remains explicitly limited. |
| Jobs | Dedicated import composer, optional location/type disclosure, required description editor and independent searchable opportunity list. URL import/paste/upload fallback is unchanged; draft survives internal navigation. |
| Profile | Extraction controls, editable professional record and independent structured preview. Unsaved profile edits survive internal navigation. |
| Tracker | Application ledger with an accessible stage filter and contextual edit workspace; stage counts are actual stored applications, not invented metrics. |
| Gap | Structured comparison of qualification recommendations and cited resume evidence. The existing AI response contains titles, details and optional evidence; no fabricated priority values are assigned. |
| Roadmap | Progressively expandable ordered pathway based on generated stages. Stage order follows returned items; durations, dependencies and completion statuses are not invented. |
| Interview | Expandable practice prompts and supporting evidence. |
| Copilot | Reading-oriented question and answer workspace with supporting quotations. |
| Tailoring | Editable document is primary, with contextual suggestion review, source location, accepted/rejected/undo state, separate version save and existing text export. |
| History | Open comparison log and detailed evidence archive; filtering, disclosure, export and deletion are retained. |
| Settings | Simple account/data sections rather than nested panels; export and destructive confirmations remain intact. |

Guidance inputs collapse after results while preserving selections. Mobile
match, ATS and tailoring workspaces have dedicated view switches so users can
read a report or document without scrolling through both. The user can change
context and regenerate when needed. Guidance, ATS, job and analysis drafts
remain in memory during authenticated workspace navigation; they are not saved
to browser storage or silently persisted to the backend. Reloading or signing
out clears unsaved drafts. Existing confirmed record-deletion actions remain.

## Implementation and tests

- `web/src/ServiceViews.jsx` renders qualification evidence, ATS diagnostics,
  capability maps, roadmaps, interview items and copilot answers.
- `web/src/service-insights.mjs` contains pure helpers for actual evidence
  counts, filtering and literal source highlighting; matching never invents
  evidence when the quoted passage can't be found.
- `web/src/Workspace.jsx`, `TailorEdit.jsx`, and `RecordActions.jsx` connect
  these views to the existing request, navigation and save flows.
- Scoped `.service-shell` styles in `web/style.css` keep the public experience
  intact and implement desktop and mobile workspaces, including reduced motion.
- `tests/service-insights.test.mjs` covers counts, filtering, ordering,
  punctuation/whitespace source lookup and unmatched evidence.
- `scripts/browser-smoke.cjs` now tests populated report interactions as well as
  all workspace routes and public paths at 1920, 1440, 1280, 1024, 768, 390, 375
  and 320 px. The fixture is isolated and fictional, not production data.

### Local verification results

- Unit suite: **106 Java checks plus 34 JavaScript tests passed** (140 total).
- Local client compilation and public page prerendering succeeded using the
  available alternative Vite/React toolchain.
- Three synthetic browser passes succeeded, with the final pass checking all
  15 authenticated routes, public pages, eight viewport sizes, populated match
  and comparison results, exact source highlighting, ATS categories, resume
  reading, draft preservation, tracker filters, guidance and evidence history.
  The mobile source/report controls, tailoring acceptance/rejection/undo,
  recovery fixture, record-dialog interactions and settings accessible names
  were also exercised. Representative desktop/mobile screenshots were reviewed.
- `git diff --check` passed (only Windows line-ending conversion notices).
- Final local unthrottled synthetic public LCP was approximately 568 ms desktop
  and 40 ms on a later mobile navigation; CLS was 0 in both measurements.
  These are fixture timings, not production Web Vitals or equivalent cold loads.

## Verification limitations

The pinned production esbuild dependencies were unavailable locally. The
available Vite/React toolchain can compile and prerender the project for local
browser verification; its output is not a replacement for the pinned deployment
build. Re-run `npm ci`, `npm run test:unit`, `npm run test:integration`,
`npm run test:browser` and the Docker build in a configured environment before
deploying. Browser fixtures do not exercise live AI/email delivery or a live
Supabase database. This change does not modify database or provider logic.

No Git push or Render deployment was performed.

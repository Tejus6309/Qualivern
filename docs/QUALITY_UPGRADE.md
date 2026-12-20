# Qualivern production-polish work report

## Scope and audit findings

The existing Java 17 / React architecture, Supabase Auth and PostgreSQL,
Render Docker deployment and warm editorial brand were preserved. The initial
code inspection found that many core functions already existed: evidence-based
AI matching, mandatory/preferred weights, ATS diagnostics, PDF/DOCX/text
extraction, saved documents, job imports through fixed Greenhouse/Lever API
hosts, profile and career guidance, application tracking, private owner-scoped
queries, HTTPS/TLS validation, secure cookies, origin checks, rate budgets and
health checks. The work builds on those rather than replacing them with mocks.

Priority gaps were public product proof, guest access, indexable tool content,
password recovery, individual data management, contextual next actions, redundant
overview requests and the incorrect reject/accepted tailoring state.

## Implementation coverage

| Brief area | Changes and boundaries |
| --- | --- |
| Brand / landing | Warm cream, blue, vermilion, mustard and periwinkle retained; interactive product proof above the fold, editorial image lazy-loaded, useful evidence explanation and resources. |
| Guest demo | Fully local fictional examples, two jobs, computed weighted compatibility, evidence expansion, sample text diagnostics, sample resume edit acceptance, skills, roadmap checklist and interview framework. No anonymous AI, database or session calls. |
| Navigation / onboarding | Existing mega menu and mobile accordion retained; explicit demo and deep-link CTAs, keyboard Escape and focus return, next-action dashboard, contextual resume/job handoff after a match. |
| Auth | Username/email sign-in and sign-up retained. Added recovery, reset and verification resend using Supabase APIs; provider callback tokens are removed from the URL and not consumed/stored. Recovery requires configured code email template and flag. OAuth not configured or simulated. |
| Dashboard | Actual saved records and scores, personalized next action (including overdue applications, qualification gaps and upcoming interviews), existing priorities and application pipeline. Loaded overview records survive route navigation; relevant writes invalidate cached overview data. |
| Documents / ATS | Existing source-specific diagnostic scoring and extraction protections retained. Rename, preview, separate versions and confirmed individual resume/ATS deletion added. No OCR; text-only checks cannot assess original layout. |
| Job match / import | Existing real listing imports and grounded requirement evidence preserved; malformed provider response handled, contextual guidance and application actions added. Unsupported domains retain manual-paste path. New detailed archives and score history committed together. |
| Tailoring | Correctly separate accepted/rejected/pending states, allow per-suggestion editing and safe undo, protect manual drafts from ambiguous replacements, reject AI edits introducing unsupported numeric claims. Original and separate version retained. Models may still make non-numeric mistakes; users must verify content. |
| Skills / roadmap / interview / copilot | Existing selected-document grounded guidance retained. Sample demo illustrates skill gap and plan; actual generation still uses configured AI. Learning suggestions use search terms rather than invented links. |
| Tracking | Real status, date, follow-up, notes, resume association retained; search, stage filters, deadline/follow-up/recent sorting and contextual job handoff added. In-app reminders highlight deadlines and follow-ups within seven days, including overdue dates; no automatic email or push notifications. |
| Performance | Prerender public pages with React, hydrate matching routes; no guest session request; concurrent GET dedup, persistent overview records, batched database record query, static pages use gzip/ETag; existing workspace code split. Analysis offers honest stop-waiting behavior; server work may still complete. |
| Responsive / accessibility | Existing adaptive navigation and single theme retained; new responsive demo/guide/dialog/filter layouts, native dialog focus management, menu Escape return, explicit names and labels. The browser suite checks overflow and interaction states. Not a formal WCAG audit. |
| Trust / privacy | Public privacy/data, terms, support/FAQ, methodology, supported sources, factual limitations; JSON export excluding credentials/session tokens, individual deletion and existing full-data/account deletion. Privacy and terms content describes current behavior; operator/legal review is required before commercial launch. |
| Security | Owner-scoped prepared SQL, confirmed destructive operations, per-owner mutation serialization on each instance, transactional match archives, private export, rate-limited recovery using provider-verified OTP, no browser token handling, privacy-conscious I/O error logs. Existing strict hosting/security controls remain. No claim of penetration-test or dependency audit clearance. |
| SEO | Seven named public tool routes plus demo/privacy/terms/support/methodology, actual prerender, unique title/description/canonical/OG metadata, favicon, sitemap and robots. Workspace content remains behind authentication. |
| Reliability | Server responses validated, GETs deduplicated without retaining private response cache globally, contextual failure messages, original data preserved, explicit provider configuration errors, individual owner mutations protected from same-instance races. Durable job cancellation/queue and multi-instance quotas are still future work. |
| Quality | Expanded Java, JS, isolated PostgreSQL integration assertions, and portable Chrome synthetic browser smoke suite. The database/provider flows must still be tested on a configured environment. |

## Database and deployment changes

The schema initializer adds nullable match_history.analysis_key and resume_id
columns and owner-scoped indexes. Existing rows are untouched. New runs link
summary entries and archive; deleting a resume removes directly linked entries
and clears derived cache while retaining separate document versions, and detaches
application resume references. Deleting a job removes its linked application,
guidance and match rows but retains other jobs in multi-job comparisons.
Old unlinked history summaries or previously saved standalone report text
cannot reliably be mapped to a specific deleted resume. Users can delete legacy
summaries separately or use the complete career-data deletion control. Saved
profile text is separately editable. Full account deletion needs the server-only
Supabase service role key.

Before deployment, take a database backup, ensure Supabase email confirmation
and verified SMTP are configured, customize the recovery email to display
{{ .Token }} and the #reset URL, and only then set
CAREER_RECOVERY_OTP_ENABLED=true. No secrets belong in the repository. For a
custom public origin, set CAREER_CANONICAL_ORIGIN at frontend build time and the
allowed hosts/site URL at runtime. See RENDER_DEPLOYMENT.md.

## How to run and verify

From the existing repository with Node 22+ and JDK 17+:

- npm ci
- npm run build
- npm run test:unit
- npm run test:integration (dedicated local PostgreSQL, SUPABASE_TEST_DB_PASSWORD,
  never the production database)
- npm run test:browser (Chrome installed; CHROME_PATH if necessary). Browser
  tests intercept requests against an isolated synthetic origin.
- npm run dev (existing local .env with Supabase and provider configuration)

The production Dockerfile copies the prerendered public pages and modules.
Deploy only after the tests pass in the target environment and the user approves
the push. For actual production, use always-on Render compute, configure
monitoring and provider quotas, review the privacy/terms pages, measure actual
cold/warm Lighthouse and Core Web Vitals and test real auth/email/API flows.

## Verification results (local, 20 December 2026)

- `npm run test:unit`: passed 106 Java checks (compiled for Java 17 using a locally available JDK) and 31 JavaScript tests, 137 total.
- `git diff --check`: passed, excluding routine Windows line-ending warnings.
- A locally installed Vite/React toolchain produced a client bundle and prerendered public pages successfully. The pinned esbuild production build and `npm ci` could not run because the npm registry was unreachable (ENOTFOUND) and the exact dependencies were not cached. No dependency versions were changed to bypass this.
- The isolated synthetic Chrome browser suite passed across seven widths (1920, 1440, 1024, 768, 390, 375 and 320 px), covering 15 workspace routes and public pages. Guest demo interactions passed without backend requests; simulated recovery, deletion dialog, tailoring acceptance/rejection/undo, settings accessible names and keyboard menu dismissal also passed.
- In that local browser experiment, LCP was approximately 512 ms on desktop and 84 ms on a subsequent mobile navigation; measured CLS was 0 on both. These are unthrottled synthetic fixture measurements, not deployed performance or live Lighthouse scores, and should not be compared as equivalent cold loads.
- The integration suite was expanded but could not run: the pinned build dependencies and an isolated PostgreSQL test instance were unavailable. Do not run against production.
- No live Lighthouse, production provider-auth/email delivery, full dependency advisory audit, load test, or penetration test was performed.

## Important remaining constraints

- Render Free still spins down; a frontend optimization cannot eliminate that
  infrastructure startup latency. No automatic keepalive or hosting-plan change
  was introduced.
- Production OAuth, real OTP email delivery, actual AI results, provider outages,
  database transaction behavior and deployment are credential/infrastructure
  dependent. No fake integrations or claims of guaranteed hiring were added.
- Large/multi-job analyses can continue on the server after the browser stops
  waiting. The application says so rather than presenting a false cancellation.
  A durable background job queue, distributed rate limit and connection pool
  would be appropriate for higher production scale.
- Browser smoke results are synthetic. They cannot demonstrate live performance,
  Lighthouse targets, WCAG compliance, real email delivery, security clearance,
  or database performance under load.
- No Git push or Render deployment has been executed.

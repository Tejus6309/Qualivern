# Qualivern — career intelligence workspace

A Java 17 / React career workspace for evidence-based resume analysis, actual job
listings, and application planning. No predefined skill vocabulary is used by the
main analysis workflow. The previous keyword matcher remains for legacy unit tests.

## Product features

- Responsive public landing page, shared service mega menu with mobile
  accordion navigation, focused sign-in and account creation screens, and
  branded not-found pages. The single warm ivory theme uses royal blue for
  primary actions and mustard, vermilion and periwinkle for distinct tool families.
  The editorial photograph is served locally and lazy-loaded below the interactive product preview.
- Save and preview pasted or text-based PDF/DOCX resumes; extract a draft profile
  across any industry and review/edit it before saving. No OCR for scanned files.
- Import public Greenhouse and Lever postings via their published APIs; save an
  original listing URL and paste/upload the job text for unsupported sites.
  Sites such as LinkedIn, Indeed, Naukri and Glassdoor are not scraped or bypassed.
- Analyze one or up to ten saved jobs, with evidence-backed requirements and
  mandatory coverage, category scores, transferable strengths, and unverified
  or explicitly unmet qualifications.
- Review detailed analysis history, download or save text reports, and view priority
  improvements, saved opportunities and application progress.
- Generate targeted skill-gap guidance, career roadmaps, interview questions and
  answer feedback, career Q&A, and job-specific resume edits. Accept/reject/edit
  proposed changes and save a separate version; text export is supported.
- Track saved, preparing, applied, interview, offer, rejected and withdrawn stages,
  dates, follow-ups, notes and selected resume versions. Dates are displayed in the
  tracker; notifications are not automatically sent.
- Supabase username/email and password authentication, private PostgreSQL storage, and data
  deletion. Account deletion additionally requires a server-side service-role key.

## Setup

Requirements: JDK 17+, Node.js 22+ (for .env loading), npm, a Supabase project,
and an AI provider supporting OpenAI-compatible chat completions with JSON object
output. No local database required for normal operation.

1. Run npm ci.
2. In your Supabase project, enable email/password Auth and set your confirmation
   redirect/site URL appropriately. The application uses username or email/password sign-in with
   server-side token validation; access sessions are limited to at most one
   hour and users sign in again when they expire.
   Signup requires a unique username and email address. Username capitalization is
   preserved, while sign-in and uniqueness checks ignore case. Confirm the email, then
   sign in with the username or email. Older accounts receive a username derived
   from their email address on their next sign-in or session refresh, with a
   unique suffix if needed. Settings lets users change their username without
   changing their email or ownership of career data. If a new username is not
   available immediately after email confirmation, sign in with email first.
3. In Supabase **Connect**, copy the session pooler host, user, port and database
   name (direct connection works if your network supports it). Download the root
   certificate from Database settings. See
   [connection documentation](https://supabase.com/docs/guides/database/connecting-to-postgres)
   and [TLS documentation](https://supabase.com/docs/guides/database/psql).
4. Copy .env.example to .env and fill in the server configuration:

   | Setting | Value |
   | --- | --- |
   | SUPABASE_DB_HOST / PORT / NAME / USER | Connect panel values |
   | SUPABASE_DB_PASSWORD | Database password |
   | SUPABASE_DB_SSL_MODE | verify-full |
   | SUPABASE_DB_SSL_ROOT_CERT | Absolute path to root CA |
   | SUPABASE_URL | https://your-project-ref.supabase.co |
   | SUPABASE_PUBLISHABLE_KEY | Project publishable (or legacy anon) key |
   | SUPABASE_SERVICE_ROLE_KEY | Optional server-only admin key for account deletion |
   | CAREER_AI_ENDPOINT | HTTPS chat completions endpoint |
   | CAREER_AI_MODEL | A model supporting JSON mode |
   | CAREER_AI_KEY | Your provider API key |

   Never commit .env or put keys in the browser. Confirm that your AI provider's
   data processing/retention terms suit sensitive resume and profile data. AI
   operations intentionally send selected document text to the configured provider.
5. Run npm run dev and open http://127.0.0.1:8080. Use npm run dev -- 8081
   if the port is in use. The public landing page links to sign-in and signup;
   direct workspace links prompt for sign-in and resume the requested tool after
   authentication. Sign up using a username and email address; confirm if required.

The app initializes/migrates the private resume_analyzer schema idempotently at
startup. It uses parameterized queries and owner filtering, foreign keys on the
core relational entities, RLS enabled with default-deny public access, and a
trusted backend role. Do not expose the private schema through the Data API.
Existing legacy username/password accounts are not automatically mapped to
Supabase Auth UUIDs; an administrator must explicitly migrate ownership after
verifying identity. No old database data is deleted during startup.

## Scoring and AI architecture

1. Structured profile extraction identifies skills, experience, education,
   certifications, projects, achievements, leadership and industry knowledge.
2. Structured requirement extraction identifies required, preferred and unspecified
   qualifications using verbatim job evidence.
3. AI classifies each requirement as demonstrated/equivalent, transferable,
   unverified, or explicitly contradicted. The backend checks coverage, enum
   values, duplicate indices and literal evidence quotes (whitespace normalized).
   Model interpretation is still fallible; users must review the evidence.
4. Deterministic score: weighted credit / total weight x 100. Required
   requirements have weight 3; preferred or unspecified have weight 1.
   Demonstrated = 1, transferable = .35, unverified/contradicted = 0.
   No qualifications => N/A. This is **not an ATS score, hiring probability, or
   interview probability**.
5. Per-owner hashed-input/model/task cache in Supabase avoids repeated AI requests.
   Bounded input/output, request timeouts, upstream retries, per-account AI rate
   limit, and strict evidence/shape validation protect the pipeline. Imported
   documents are untrusted input, never instructions. No fallback fabricates an
   analysis when the provider is unavailable.

Public ATS APIs: [Greenhouse Job Board API](https://docs.greenhouse.io/job-board),
[Lever Postings API](https://github.com/Lever/postings-api). Import only constructs
fixed HTTPS API hosts from validated path tokens; it never follows redirects or
fetches arbitrary user-provided hosts. Unavailable fields are left blank; check
company and listing details before saving.

## Storage

Core tables: users (auth UUID mapping), resumes, jobs, match_history, reports,
and legacy test sessions. Private JSONB career_records stores verified profiles,
detailed matches, application records, version metadata, and AI guidance sessions;
career_cache stores validated structured model results. Original files are parsed
in memory; extracted text and generated versions are persisted in Supabase. Binary
file preservation, pgvector, dedicated relational tables for every extracted
entity, and OCR are future enhancements. RLS denies public access by default;
the trusted JDBC backend enforces the authenticated owner on all data queries.

## Verification

- npm run build bundles the frontend.
- npm run test:unit checks parsing, scoring, evidence validation, import allowlists,
  and authentication identity validation with no live service.
- npm run test:integration creates a random isolated schema in a dedicated local
  PostgreSQL server. It uses local test-only auth, checks private records and
  persistence, and verifies that absent AI configuration cannot fabricate results.
  Set SUPABASE_TEST_DB_HOST (loopback only), SUPABASE_TEST_DB_PORT, SUPABASE_TEST_DB_NAME,
  SUPABASE_TEST_DB_USER and SUPABASE_TEST_DB_PASSWORD. CI provisions PostgreSQL.
- Live end-to-end verification needs Supabase Auth/database and AI credentials;
  test actual imports against currently published job links.

## Deploy to Render

The Dockerfile builds React and Java into one service. Render provides HTTPS, the public hostname and port; Supabase supplies authentication and PostgreSQL. See [the Render deployment guide](docs/RENDER_DEPLOYMENT.md) for the complete setup, environment variables and limitations. Local development remains loopback-only by default.

Historical documentation in docs/ describes the earlier application; this README
describes the current implementation.

## ATS document readiness

Open **ATS readiness** in the workspace navigation or use **ATS check** from a saved resume.
Upload the actual PDF/DOCX (up to 5 MB, 50 PDF pages) for document diagnostics, or
select/paste text for a limited assessment. A check runs locally on the Java server without
an AI provider, and does not upload resume content to a third-party model.

The deterministic score is independent of job compatibility. Checks are weighted to
100 points: selectable text (20), character integrity (10), recognizable email (8),
phone-like number (4), recognizable English section headings (10), contact near the
start (7), extracted content volume (5), column/reading-order risk (12), tables (6),
text boxes (5), header/footer contact placement (5), and small text (8). Pass earns
full weight; review warnings earn half weight; an extraction failure earns zero.
**Readiness estimate = earned points / assessed points × 100**, rounded. Unverifiable
checks are excluded: a pasted/saved text-only assessment checks just 44% of the
total weight. Uploading a DOCX allows structural checks; a PDF uses positioned-text
heuristics and cannot reliably reconstruct Word table, text-box or header semantics.
The report displays coverage, findings and fixes, extracted text for the current
scan, observed font names, and a downloadable text report. Font sizes in inherited
Word styles, advanced PDF reading order, non-English headings, and image OCR are
not comprehensively assessed. Short resumes and omitted phone numbers can be
appropriate. Review findings rather than optimizing for the number.

The heuristic is inspired by general career-center formatting guidance, such as
[University of Denver ATS guidance](https://career.du.edu/resources/applicant-tracking-systems/);
it does not replicate any proprietary employer parser, guarantee a pass or predict hiring.
Use Job match separately for keyword/qualification relevance. Diagnostic reports
are saved under the authenticated owner in Supabase career_records (kind ats);
the original document bytes and the current extracted-text preview are not
saved by this checker. No schema change or additional API key is required.

## Production polish update

- Interactive, fictional guest demo at /demo with two sample job descriptions,
  calculated compatibility, ATS text checklist, skills, example edits, roadmap
  and interview practice. The demo is client-only and makes no AI or workspace API requests.
- Public tool guides, privacy, usage terms, methodology and support content are
  prerendered by npm run build. Public URLs have unique metadata, a sitemap and
  favicon. See docs/RENDER_DEPLOYMENT.md for canonical origin configuration.
- Email verification resend is available after a signup requiring confirmation or
  from Forgot password. Secure email-code password recovery is available
  through the auth provider. **Recovery must be configured before enabling it:** set
  the Supabase reset-password email template to include the token code
  {{ .Token }}, provide the #reset URL, then set CAREER_RECOVERY_OTP_ENABLED=true.
- Resume names, individual deletion, JSON data export, application filtering and
  sorting, and contextual next actions use actual workspace data.
- Run npm run test:browser for the isolated Chrome smoke suite (set CHROME_PATH
  if Chrome is not on the default path). It uses synthetic responses and does not
  exercise live Supabase or AI. See docs/QUALITY_UPGRADE.md for verification and
  remaining production requirements.

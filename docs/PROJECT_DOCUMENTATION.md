# Smart Resume Analyzer — technical documentation

## Objective and scope

The application compares resume skills with recognized job requirements, identifies skill gaps and ranks jobs. It assists human review rather than predicting hiring decisions. Each authenticated account has an isolated workspace. The Java backend connects to a private schema in Supabase PostgreSQL.

## Architecture

```mermaid
flowchart TD
    A[React interface] --> B[Java HTTP API]
    B --> C[Document extraction]
    B --> D[Skill extraction and matching]
    B --> E[Login service]
    B --> F[JDBC database manager]
    E --> F
    F --> G[Supabase PostgreSQL]
    B --> H[Report manager]
    H --> F
```

| Class/module | Responsibility |
| --- | --- |
| WebMain | HTTP routing, validation, JSON responses and error handling |
| LoginService | Registration, salted PBKDF2 password verification and session tokens |
| DatabaseManager | SQL schema initialization, prepared statements, persistent CRUD inserts/reads and history transactions |
| Resume, Job | Domain models; skill sets are defensively copied |
| SkillExtractor | Case-insensitive matching of dictionary skills with word boundaries |
| Matcher, MatchResult | Set intersection/difference, percentage calculation, ranking and recommendations |
| Reportable, ReportManager | Report interface, report formatting and cloud persistence |
| ResumeFileReader | Bounded PDFBox and DOCX XML extraction |
| document-details.mjs | Conservative name, title and employer suggestions from uploaded text |

## Data design

| Table | Key | Main fields |
| --- | --- | --- |
| users | username | salt, password_hash |
| sessions | token_hash | owner, expires_at |
| resumes | id | owner, candidate_name, resume_text |
| jobs | id | owner, title, company, description, required_skills |
| match_history | id | owner, candidate_name, job_id, match_percentage, matched_skills, missing_skills, matched_at |
| reports | owner + report_key | resume_id (nullable), body, updated_at |

```mermaid
erDiagram
    USERS ||--o{ SESSIONS : owns
    USERS ||--o{ RESUMES : owns
    USERS ||--o{ JOBS : owns
    USERS ||--o{ MATCH_HISTORY : owns
    USERS ||--o{ REPORTS : owns
    JOBS ||--o{ MATCH_HISTORY : has
    RESUMES o|--o{ REPORTS : links
```

The history and reports use owner-aware foreign keys. History stores a candidate-name snapshot, including unsaved resumes. Passwords and session bearer tokens are not stored in plaintext. A private schema and enabled RLS provide additional defense against accidental API exposure; the trusted table-owning Java backend enforces account ownership on every workspace query. Database settings come from environment variables and remote connections verify the server certificate and hostname.

## Matching logic

1. Extract distinct skills from the resume and job description.
2. Matched skills = required skills intersect resume skills.
3. Missing skills = required skills minus matched skills.
4. Score = 100 × matched skill count / recognized required skill count.
5. Return N/A if no job skills are recognized. Rank numeric scores descending, with N/A last.

Example: resume Java and Git, job Java, SQL and Git. Matched: Java and Git; missing: SQL; score: 66.67%.

## API summary

| Method | Route | Purpose |
| --- | --- | --- |
| POST | /register, /login, /logout | Account and session management |
| GET | /session | Current session status |
| GET | /workspace | Saved jobs and resumes |
| POST | /jobs | Save a job |
| POST | /extract?pdf or /extract?docx | Parse document content |
| POST | /match | Compare or rank jobs; optionally save a resume |
| GET | /history | Retrieve newest-first comparison history |
| POST | /report | Save or append a cloud report |

Workspace routes require authentication; mutation requests also require the app's request header. Errors use 400 for invalid form data, 401 for authentication, 404 for unknown routes, 405 for unsupported methods, 422 for unreadable documents and 500 for unexpected failures.

## Reliability and limitations

- Required-field and length checks run server-side; malformed and duplicate form fields and invalid saved IDs are rejected.
- File extraction limits upload size and PDF page count and blocks external XML entities in DOCX.
- SQL values use prepared statements; ranked history inserts use one transaction.
- Accounts, unexpired sessions, jobs, resumes, history and saved reports survive server restarts. Session tokens expire after eight hours and logout revokes the database record.
- Matching recognizes a predefined skill dictionary; it does not perform semantic AI analysis or OCR on scanned images.
- The HTTP server is local-only. A public deployment would require HTTPS, secure-cookie configuration, rate limiting and additional operational security controls.

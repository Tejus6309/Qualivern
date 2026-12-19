# Reliability, testing and code quality

## Running tests

```powershell
npm run test:unit
# With a dedicated local PostgreSQL test instance (see README for test credentials):
npm run test:integration
```

The core suite compiles all Java production sources with the JDK 17 target, runs Java assertions and executes the Node test runner. It needs no database. Integration verification creates a randomly named PostgreSQL schema and uses an isolated filesystem directory, then removes both. It does not use real workspace data.

## Test coverage

| Area | Representative inputs | Expected outcome | Suite |
| --- | --- | --- | --- |
| Skills | JavaScript vs Java; C++ vs C; repeated and mixed-case skills | Accurate distinct skill sets | Core |
| Scoring | Full, partial, zero and no recognized requirements | 100%, 66.67%, 0%, N/A | Core |
| Ranking | Mixed scores and empty list | Descending scores; N/A last | Core |
| Recommendations | Full, partial, low and N/A results | Correct guidance branch | Core |
| Form validation | Blank, long, duplicate, malformed fields; unusual IDs | Rejection with validation error | Core / integration |
| Serialization | Quotes, newlines and Unicode | Data survives encoding | Core |
| Login | Invalid username and short password | Rejected before database access | Core |
| Extraction | PDF/DOCX fixtures; corrupt, empty and oversized input | Text extraction or controlled error | Core / integration |
| XML safety | DOCX external entity declarations | Rejected | Core |
| Reports | Same resume and standalone reports | Correct report contents; append or unique database row | Core / integration |
| Account isolation | Two users, direct ID attempts | Only account-owned records accessible | Integration |
| Autofill | Structured, ambiguous, Unicode and empty headers | Correct details; uncertain fields left blank | Frontend |
| Authentication | Anonymous access, duplicate registration, wrong password, logout | Expected HTTP statuses and session handling | Integration |
| JDBC persistence | Register, save jobs/resumes, compare and restart | Records and unexpired sessions persist | Integration |
| History | Ranked results including N/A | Correct history count and descending order, IST timestamp | Integration |

## Verification evidence

| Check | Result |
| --- | --- |
| Java compilation (release 17) | Passed |
| Java core assertions | 51/51 passed |
| JavaScript frontend tests | 12/12 passed |
| React production build | Passed |
| Database/HTTP integration | Not run locally: no dedicated PostgreSQL test server or configured Supabase project |

The database integration tests use PostgreSQL in CI, without requiring a live Supabase project. A separate manual test against the configured Supabase project is needed to verify remote connectivity, TLS and permissions.

## Manual demonstration checklist

- [ ] Register, log out, and sign back in.
- [ ] Upload both sample documents from `tests/fixtures/`.
- [ ] Add a job requiring Java, SQL and Git.
- [ ] Compare a resume containing Java and Git; confirm 66.67% and missing SQL.
- [ ] Save the resume and run a comparison using the saved record.
- [ ] Verify match history and export a report.
- [ ] Restart the server; sign in again and verify saved records remain.
- [ ] Try invalid inputs; verify readable messages and no unintended records.

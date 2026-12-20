# Deploy Qualivern to Render

The application is one Docker web service: React static files and the Java 17 API share an HTTPS origin, with Supabase PostgreSQL and Supabase Auth. No separate Vercel frontend or database container is needed. Render's free instance is suitable for a portfolio/demo, not a guaranteed always-on production service.

## 1. Prepare Supabase

1. Create a project in the [Supabase dashboard](https://supabase.com/dashboard).
2. Open **Connect** and choose the **Session pooler** connection (port 5432, IPv4-compatible). Copy the host, user, database name and database password. Do not use the transaction pooler or put the full connection URI in the host field.
3. Download the database root CA certificate from the database settings; retain the PEM contents. The app creates its own schema on first startup, so the connection user must have the necessary schema creation permissions.
4. Under project API settings, copy the project URL and publishable key (legacy anon key also works). The optional server-only service role key enables sign-in account deletion. Configure email authentication and update the allowed Site URL in Authentication > URL Configuration after Render assigns the live URL.

## 2. Push the source to GitHub

Use the project root containing Dockerfile, render.yaml, src/, web/, lib/, and package-lock.json. Do not upload node_modules, out, .env, private configuration, or the ZIP itself. The included .gitignore excludes local secrets and generated ZIPs.

If you extracted the ready-to-deploy ZIP into a new folder and the destination repository is empty:

```powershell
git init
git add .
git commit -m "Prepare Qualivern for Render"
git branch -M main
git remote add origin https://github.com/Tejus6309/SmartResumeAnalyzer.git
git push -u origin main
```

If your folder already has Git history, check git remote -v first; do not overwrite a remote or force-push blindly. If the destination repository is not empty, reconcile its history before pushing.

## 3. Create the Render web service

1. Sign in at [Render](https://dashboard.render.com/) and connect your GitHub account.
2. Select **New > Web Service**, connect SmartResumeAnalyzer, select branch main and runtime **Docker**. Use the repository root and the included Dockerfile. Choose Free for a demo or a paid instance for always-on use and higher capacity.
3. Under Environment, set the variables listed below. Add a **Secret File** named supabase-ca.crt and paste the downloaded Supabase CA certificate contents (including the PEM header and footer). Render makes it available at /etc/secrets/supabase-ca.crt.
4. Set the health check path to /healthz. Deploy; the service listens on Render's assigned PORT and recognizes its public hostname automatically. Do not set PORT or RENDER_EXTERNAL_HOSTNAME yourself.

| Name | Value |
| --- | --- |
| CAREER_PUBLIC_MODE | true |
| CAREER_SECURE_COOKIES | true |
| SUPABASE_DB_HOST | Session pooler hostname |
| SUPABASE_DB_PORT | 5432 |
| SUPABASE_DB_NAME | postgres (or your configured database) |
| SUPABASE_DB_USER | Exact session pooler username |
| SUPABASE_DB_PASSWORD | Your database password |
| SUPABASE_DB_SSL_MODE | verify-full |
| SUPABASE_DB_SSL_ROOT_CERT | /etc/secrets/supabase-ca.crt |
| SUPABASE_URL | Project HTTPS URL |
| SUPABASE_PUBLISHABLE_KEY | Publishable or legacy anon key |
| SUPABASE_SERVICE_ROLE_KEY | Optional, never expose to the browser |
| CAREER_AI_KEY | Optional, server-only AI provider credential |
| CAREER_AI_MODEL | Optional, defaults to gpt-4.1-mini |
| CAREER_AI_ENDPOINT | Optional, defaults to OpenAI chat completions endpoint |

Without CAREER_AI_KEY, ATS checks, resume storage and manual application tracking remain available; the advanced job matching and other AI operations require a configured provider and report missing configuration. Set the AI provider's own usage budget and use separate restricted credentials. Optional in-process limits CAREER_AI_REQUESTS_PER_MINUTE and CAREER_AI_REQUESTS_PER_DAY default to 30 and 150 actual upstream requests; retries count, cached results do not. These limits reset on restart and apply separately to each instance.

The included render.yaml can also be used through **New > Blueprint**. It prompts for required credentials; add the CA secret file in the service's Environment settings before starting or retrying deployment. The manual Web Service flow above allows all settings to be provided directly.

## 4. Verify deployment

Open the assigned https://...onrender.com URL. Confirm /healthz returns JSON status ok. Set this URL in Supabase Auth settings and test sign up, email confirmation, sign in, resume upload, ATS analysis, job matching, history, and sign out. AI features require a configured provider and billing. For a custom domain, set CAREER_ALLOWED_HOSTS to the comma-separated DNS hostname(s), without scheme or port, before attaching the domain. Add it in Supabase Auth settings too.

## Troubleshooting and limitations

- Startup SQL errors mean the connection details, schema permissions, certificate or network need attention. The session pooler avoids IPv6-only direct connections on hosts without IPv6.
- A 403 for Host means the requested hostname is not authorized. Use the assigned Render domain or configure your verified custom domain explicitly.
- A free instance can sleep, cold-start, and run out of memory under concurrent load. Persistent user data lives in Supabase rather than the container disk. Public mode uses secure cookies, origin/host validation, a bounded worker pool, global auth rate limits and two concurrent expensive operations.
- This is a deployment-ready configuration, not a security audit or capacity guarantee. Before broader production usage, add distributed rate limits, connection pooling, monitoring, durable usage quotas, load tests and an authentication refresh strategy. The health probe verifies that startup completed, not continuous database availability.
- Local development remains npm ci followed by npm run dev with your local .env. The Docker image expects runtime secrets and never copies .env.

## Password recovery, public guides and migration (production polish update)

1. In Supabase Authentication, enable email confirmation, configure a verified
   SMTP provider for real email delivery, and set the allowed Site URL to the
   actual HTTPS deployment. Keep the signup template provider confirmation link.
2. In the **Reset password** email template, replace the link-only recovery
   instructions with a code using {{ .Token }} and a link to
   https://qualivern.onrender.com/#reset (or your canonical deployment). The
   recipient enters the email, code, and new password. Do not expose the
   service role key or provider access token to the browser.
3. After verifying code delivery with a dedicated test account, set
   CAREER_RECOVERY_OTP_ENABLED=true in Render. If the flag is false, recovery
   reports that configuration is needed instead of claiming to send a usable code.
   Verification resend uses Supabase's signup confirmation.
4. The Docker frontend build prerenders public pages using the default canonical
   origin https://qualivern.onrender.com. For another domain, set the Docker
   build argument CAREER_CANONICAL_ORIGIN (or shell environment before npm run
   build) to the actual HTTPS origin; also update CAREER_ALLOWED_HOSTS and Auth
   Site URL. Verify /demo, /ats-checker, /privacy, /support, /sitemap.xml and
   /robots.txt without authentication.
5. Back up the database before deployment. The initializer adds nullable
   analysis_key and resume_id columns and owner-scoped indexes to match_history.
   Old rows remain unchanged; new match runs write detailed archives and linked
   summaries together. The app cannot safely associate older unlinked history
   rows or standalone exported report text with a newly deleted resume; those
   can be managed separately or removed using Settings' all-career-data deletion.
6. Test account registration, verification, login, recovery, resume upload and
   management, matching, export and deletion on an isolated account. Do not use
   real resumes in automated tests. The free Render plan still sleeps: select
   always-on compute for real production availability, configure provider quotas
   and monitoring, and measure both cold and warm traffic.

Run npm ci, npm run build, npm run test:unit, npm run test:integration (dedicated
local PostgreSQL only), and npm run test:browser (Chrome installed) before
deployment. The browser suite uses simulated HTTP responses to verify UI flows,
not actual email delivery or real AI responses.

# JobPilot v2.2

A multi-user career workspace with genuine company ATS feeds, configurable job scoring, optional Firecrawl web discovery, a private application pipeline, and reusable application answers.

## Quick start (Node.js)
Requires Node.js 22.13+. Install locked dependencies before running; PDF.js and fflate are used for private client-side résumé extraction. Node's SQLite module persists data.
```bash
npm ci --omit=optional
npm test
npm start
```
Open http://localhost:3000 and register a new account. Account data is persisted at `data/jobpilot.sqlite`. No personal profiles, credentials, or production data are included in this repository.

## What works
- Account registration, login, logout, password changes, and deletion; individual data isolation via authenticated sessions.
- SQLite/D1 persistence, optimistic concurrency protection, export/import backup, and CSV/ICS downloads.
- 23 preconfigured Greenhouse and Lever company job boards (subject to provider availability), plus custom Greenhouse, Lever and optional Ashby board slugs (Ashby reachability varies). Fetch live jobs across professions; results appear progressively, with actual posted/updated date filters. Optional 30-minute refresh and daily eligible shortlist while the workspace remains open.
- Import a text-based PDF, DOCX, TXT, or pasted résumé in Profile & answers. Review editable candidate fields before saving; unrecognized fields stay unchanged. Extraction runs in your browser, raw files and text are not uploaded, and no AI key is needed. Scanned/image-only PDFs require OCR elsewhere or text paste.
- Editable profile, preferred markets, skill-based fit score, eligibility evidence, remote/visa filters and reusable job-application answers.
- Pipeline stages, application and follow-up dates, deadlines, interviewer/recruiter details, salary notes, conversion metrics, duplicate prevention, and editable introduction/follow-up drafts.
- Firecrawl v2 web search is off by default. Turn it on under Live sources or Web search, enter your own API key for the session, then search. Results are labeled **unverified**; confirm openings on the employer website. No API key is saved. Search can consume the user's Firecrawl credits. Public ATS feeds don't require it.
- Responsive UI; account data is server-stored, not browser-local. Old JobPilot browser data may be imported explicitly in Account.

## Deployment (self-hosted)
Install dependencies with `npm ci --omit=optional`. Use a Node 22+ container or server with an HTTPS reverse proxy and a persistent volume for `DATABASE_FILE`.
```bash
NODE_ENV=production PUBLIC_ORIGIN=https://your-domain.example DATABASE_FILE=/var/lib/jobpilot/jobpilot.sqlite PORT=3000 npm start
```
Terminate TLS at a trusted reverse proxy. Set PUBLIC_ORIGIN to the real browser origin, never a request header. Configure TRUSTED_PROXY_IP only to the known IP of that proxy, which must overwrite X-Forwarded-For. Use a persistent disk, backups, and a single application instance when using SQLite; for horizontal scaling use the D1 worker deployment or migrate storage to a shared production database.

Cloudflare Worker: `npm run build` creates a server entry in `dist/server/index.js`; the worker requires a D1 binding named DB. Apply ordered SQL migrations in `drizzle/` before deployment, or use a deployment provider that applies them. The same application supports the Node server adapter. See `wrangler.example.toml` for a deployment configuration template (replace the database ID).

## Security and operations
- Server-side sessions use random opaque tokens, hashed token storage, expiry, HttpOnly/SameSite cookies and Secure cookies for HTTPS. Passwords use per-user random salts and PBKDF2-SHA256 (100,000 rounds to remain compatible with Workers' WebCrypto limits); choose long unique passwords. API endpoints enforce auth, account scoping, same-origin mutations, bounded request bodies and rate limits. Search only contacts known HTTPS provider endpoints; no arbitrary server-side URL fetcher. User-supplied strings are HTML escaped.
- Email addresses are not verified yet. Email verification, email-based reset, MFA, abuse monitoring, automated backups/restore tests, observability, privacy/legal review, accessibility testing and independent security/load testing are recommended before a large commercial launch. Password changes and account deletion require the current password. Not an employer or immigration service; jobs and compensation should be checked at source.
- The desktop Chrome/Edge extension fills reviewed, explicitly selected blank contact and experience fields on supported employer ATS forms. No unattended submissions, authenticated LinkedIn/Naukri scraping, CAPTCHA bypass, résumé attachment or legal/demographic guesses. It does not run background scans while closed. Firecrawl result verification is deliberately manual. Matching is heuristic, not a hiring probability.
- Set a unique HTTPS domain; do not expose the local HTTP development mode publicly. Configure backups and retain only data necessary for your service. No secrets in Git.

## Tests
```bash
npm test
npm run build
npm run validate
```
Tests cover résumé extraction and first-party assets, auth and unauthorized access, cookie attributes, cross-account state isolation, revision conflict, password change/logout/deletion, origin checks, safe workspace data validation, ATS normalization and mocked Firecrawl response parsing. Firecrawl live search needs a valid user key; tests don't spend credits.

## Browser autofill extension developer preview

Open JobPilot → Apply assistant → Download Chrome / Edge extension. Unzip and load the folder via chrome://extensions (Developer mode → Load unpacked). Import the JobPilot autofill profile JSON and confirm given/family names. On an employer application page, open the extension, Inspect form, verify/edit the suggestions, and Fill selected fields. Submit yourself and mark Applied in JobPilot. See extension/README.md for supported ATS hosts and privacy limitations. The extension is not published on the Chrome Web Store yet.

## ChatGPT / Claude MCP tools

JobPilot provides read-only MCP tools: list_job_sources and search_live_jobs. Searches use company ATS feeds, not fabricated listings; no application is submitted, and no saved account data is exposed through MCP. Search only filters public job descriptions after fetching the source. HTTP tool searches are rate-limited.

- Sites: publishing a Site with the mcp capability creates the native ChatGPT plugin for its owner. Connect under Plugins → Personal if available.
- Local Claude Desktop or compatible stdio MCP clients: configure a local MCP server to run node with the full path to mcp/server.mjs in this cloned repository. Example (replace absolute path; install Node 22+):
```json
{"mcpServers":{"jobpilot":{"command":"node","args":["C:/your/path/job-pilot/mcp/server.mjs"]}}}
```
Restart the client and look for list_job_sources and search_live_jobs. A remote /mcp JSON-RPC endpoint is provided, but third-party hosted Claude/ChatGPT connector distribution and OAuth setup are not verified. The local stdio bridge is tested with initialize and tools/list.

## Career Coach & Roadmap

Open **Career coach** after sign-in. Import a résumé or fill the profile, enter a goal, choose 4/8/12 weeks and weekly study hours, and create a roadmap with small actions, time estimates and measurable deliverables. Track completion, export the roadmap as JSON, and ask follow-up questions. The built-in guide and starter plans do not require an AI account; they are rule-based templates, not an LLM.

For open-ended AI career questions or tailored plans, toggle **Connect Gemini AI coach** and enter a personal API key from [Google AI Studio](https://aistudio.google.com/apikey). The default model ID is configurable (set one available to your Gemini project). See [Gemini API model documentation](https://ai.google.dev/gemini-api/docs/models) for available models. The app stores the key only in the current browser session memory and never persists the key. The API uses a fixed Google endpoint, authorization and quota limits; it sends only selected career facts, stated goal, optional learning constraints, question and recent messages after explicit opt-in. Raw résumé, contact details and authentication data are not automatically sent. Avoid submitting sensitive facts in free-text prompts. AI output is unverified; cost, salary, immigration and job availability must be checked against appropriate sources.

Deployment operators may configure `GEMINI_API_KEY` and optionally `GEMINI_MODEL` in server environment/secrets, never in frontend code or Git; hosted AI has per-account and global daily quotas. Without an operator key, each visitor must supply their own key for AI mode. No key means guide mode remains usable. Account workspace storage includes roadmap and recent chat, and deleting the account removes it. The assistant does not submit applications, send external messages, or promise hiring outcomes.

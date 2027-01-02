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
- 68 preconfigured direct employer boards across Greenhouse, Lever, Ashby, and SmartRecruiters (subject to provider availability); supports up to 80 configurable feeds and custom company slugs. Existing lists get newly recommended feeds once without restoring previously removed legacy boards. Fetch live roles across professions with last-seven-days as the default. Greenhouse first-published timestamps are distinct from listing updates; Ashby last-published and SmartRecruiters release dates may reflect republication; Lever record creation and update-only dates are explicitly unconfirmed. Use the separate unconfirmed-date view or all open roles when appropriate. SmartRecruiters large boards are bounded to 300 global postings plus an India sample (deduplicated), disclose partial coverage, and load full requirements on demand. Optional 30-minute refresh and daily eligible shortlist while the workspace remains open.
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

## Direct employer discovery and referral outreach

The default view prioritizes employer publication signals within 24 hours, then seven days. An optional 8–30 day view and separate unconfirmed-date view keep older and unknown-date openings available. The First posted filter uses only explicitly reported first-publication timestamps. Published/released dates may reflect a reopened/reposted vacancy and are not necessarily the original date. Direct public ATS API docs: [Greenhouse](https://developers.greenhouse.io/job-board.html), [Lever](https://github.com/lever/postings-api), [Ashby](https://developers.ashbyhq.com/docs/public-job-posting-api), [SmartRecruiters](https://developers.smartrecruiters.com/docs/endpoints).

Open a live job's Review panel or a pipeline card and select Request referral. Create and edit a relevant LinkedIn message or cold email, save it to the private Referrals & email workspace, copy it or open the email composer, and record outcomes. Duplicate job/contact drafts are blocked, and messages are never bulk-sent. LinkedIn automatic messaging is not implemented because [LinkedIn prohibits unauthorized automated activities](https://www.linkedin.com/help/linkedin/answer/a1341543); the connection control is explicitly unavailable until approved messaging access exists. Manual copy and LinkedIn navigation work.

### Gmail connection (deployment operator setup)

1. In your Google Cloud project enable the [Gmail API](https://developers.google.com/workspace/gmail/api/guides/sending). Set up the OAuth consent screen and create a **Web application** OAuth client. Register your exact production callback, `<PUBLIC_ORIGIN>/api/gmail/callback` (for this hosted preview, `https://jobpilot-shivakumar.kokkulashivakumar1.chatgpt.site/api/gmail/callback`; use your own domain for independent hosting). Follow [Google's OAuth web server guidance](https://developers.google.com/identity/protocols/oauth2/web-server) and its verification/publication requirements; development OAuth clients may be restricted to test accounts.
2. Configure the server secrets `GMAIL_CLIENT_ID`, `GMAIL_CLIENT_SECRET` and a strong random `GMAIL_TOKEN_SECRET` of at least 32 characters. Never store them in Git or browser code. Apply the database migration in `drizzle/0001_gmail.sql`. For the standalone Node server, migrations run automatically.
3. Sign in to JobPilot, go to Referrals & email and click Connect Gmail. Approve the narrow [gmail.send scope](https://developers.google.com/workspace/gmail/api/auth/scopes). No inbox, contact list or reading permission is requested. The OAuth state is short-lived and bound to the signed-in account, PKCE is enforced, and the refresh token is AES-GCM encrypted and never returned to the browser.
4. Review individual messages, choose the email channel, provide a real recipient, and explicitly confirm Send this email via Gmail. Each account has a three-per-hour and ten-per-day request limit. A server-side duplicate key prevents repeated sends for the same job and recipient, including ambiguous network outcomes. If delivery is Unknown, check Gmail Sent instead of assuming or retrying. Disconnect removes the local token and attempts provider revocation. Manual drafting and email composer work without OAuth setup.

The Gmail OAuth flow and send/dedup behavior are tested using synthetic credentials and mocked responses. A genuine Google OAuth client, consent setup, and real authorization are necessary before live sending can be validated. No email is sent on setup. Use targeted, respectful outreach and comply with applicable anti-spam and provider requirements.

## Find hiring contacts (website and Chrome/Edge extension)

Every live result and tracked job has a **Find contacts** button. It fetches the selected posting from its supported ATS (Greenhouse, Lever, Ashby or SmartRecruiters), extracts explicitly published recruiting email, hiring phone/WhatsApp and linked professional/social channels, and shows their source and context in a modal. Generic company contacts are labeled as unverified for referrals; privacy, fraud, accommodations and no-contact addresses are excluded. Click **Use in referral draft** only for a recruiting email to prefill the recipient, then review the actual message. No messages are sent automatically. If an employer does not publish contact information, JobPilot reports that fact and supplies the original job link and a manual recruiting-channel search rather than guessing addresses.

For custom or incompletely indexed public job pages, turn on optional Firecrawl in Live sources, enter your key and explicitly select Scan public job page. This fetches exactly that selected public employer URL through [Firecrawl's scrape API](https://docs.firecrawl.dev/features/scrape), may use credits, and does not send account/profile data. It does not crawl LinkedIn, private accounts, other pages or contact databases. Alternatively use the Chrome/Edge extension v0.2 locally: open the vacancy, click the extension, then Find hiring contacts. It reads only visible public text and links, skips form/input and hidden content, and works without résumé import. It uses the same parser as the website and retains the original activeTab-only permissions. Contact results are ephemeral and not saved unless the user explicitly creates a referral draft.

## One-click application automation (extension v0.5)

The extension now has a separate **Auto-apply to this job** workflow that genuinely triggers the selected employer's normal final submit button, after the applicant has reviewed the exact job, values and résumé, confirmed that the employer permits automated assistance, and given explicit permission for this single application. It is not a universal background/bulk apply bot.

1. Open JobPilot → Apply assistant, export the reviewed autofill profile, and install the v0.5 Chrome/Edge extension (unpacked developer preview; not yet published to a store).
2. Open a real employer's **actual single-step public application form**, not just the vacancy description. Select a PDF or DOCX résumé (up to 5 MB). Confirm the employer permits automated assistance. The extension supports eligible same-origin POST forms on Lever, Greenhouse and Ashby, and explicitly verified custom employer career domains. Some forms on these providers are unsupported.
3. Click Inspect for auto-apply. Review the exact employer, job title, proposed values and existing page answers. The extension maps known fields, matches common unfamiliar questions, lets you select a verified profile fact, and learns exact question-to-profile mappings locally when explicitly saved. Optional on-device Chrome AI proposes mappings without seeing profile values. The extension offers editable text for non-sensitive questions and native dropdown choices for explicit review. Sensitive/unsupported required screening questions must be completed on the employer page, then re-inspected. It never guesses work authorization, sponsorship, demographic, compensation-history, consent, or sensitive answers.
4. Click Auto-apply to this job and confirm. The extension fills the reviewed fields, attaches the selected résumé locally, checks for required fields, normal browser validity, a stable same-origin POST destination and a final submit control, then activates the employer's actual submit button once. It does not access or alter CAPTCHA tokens, circumvent anti-bot protections, make hidden network POSTs, or retry automatically. Visible CAPTCHA, unsupported widgets, changing forms, or ambiguous destinations halt automation. If a provider challenges the candidate after the click, resolve it through the normal site UI; delivery remains unknown.
5. Check confirmation. Only an explicit employer success message is treated as confirmed. The local attempt ledger prevents repeated attempts on the same job. An uncertain submission is held until the user checks the employer page/email and explicitly confirms no application was submitted. Export confirmed receipts and import them in Apply assistant to mark only exact matching shortlisted jobs as Applied. Practice receipts are excluded. The extension still offers manual autofill separately.

### Test the working engine without contacting any employer

The **Try one-click auto-apply (practice)** page at /practice-apply runs the same submission engine in the browser with dummy candidate details and a synthetic résumé. The native form's submit handler is intercepted locally and the page visibly confirms completion. CSP forbids form transmission and network connections; the endpoint does not store or forward application data. This is a test, not a real job application.

Official ATS APIs are generally employer-facing: [Lever's application POST requires a company admin API key](https://github.com/lever/postings-api); [Greenhouse's Job Board API](https://developers.greenhouse.io/job-board.html) supports company-authorized custom career sites. No employer key is embedded, no private endpoint is reverse-engineered, and the applicant-controlled browser uses the normal public form. We did not submit a real third-party application in development tests.

## Guided applications (v0.5)
Upload a PDF/DOCX/TXT résumé directly into the extension and review extracted facts, or import the existing JSON. Legal name parts and optional address fields are explicitly reviewed and saved locally. For Workday and Oracle Candidate Experience, open the actual application step after sign-in, confirm employer permission, inspect the current step and fill only selected blank fields. Native visible résumé fields can receive a separately reviewed attachment; custom upload widgets must use the employer UI. Continue and submit manually; this workflow never clicks Next or Submit, enters verification codes, or bypasses restrictions. Try /practice-guided for a controlled synthetic step.

## Targeted discovery
JobPilot opens without fetching employer boards. Choose up to six countries (UAE + Ireland preset), role phrases, city, date freshness, work arrangement, visa evidence, experience and score; then click Search jobs. Criteria persist privately. Country-specific remote constraints override broad global copy. SmartRecruiters adds bounded targeted country samples to its global sample; other ATS boards return full public listings and are filtered by posting location. Optional 30-minute refresh runs only after the first explicit scan in the session. New boards include Delivery Hero group (including talabat) and Fin (Intercom); additional direct career pages are linked for UAE and Ireland, not scanned automatically.

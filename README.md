# JobPilot v2.1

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
- 23 preconfigured Greenhouse and Lever company job boards (subject to provider availability), plus custom board slugs. Fetch results live, inspect descriptions, open employer applications, and shortlist up to ten eligible matches.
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
- This version does not submit applications or scrape authenticated job portals. It does not run background scans while closed. Firecrawl result verification is deliberately manual. Matching is heuristic, not a hiring probability.
- Set a unique HTTPS domain; do not expose the local HTTP development mode publicly. Configure backups and retain only data necessary for your service. No secrets in Git.

## Tests
```bash
npm test
npm run build
npm run validate
```
Tests cover résumé extraction and first-party assets, auth and unauthorized access, cookie attributes, cross-account state isolation, revision conflict, password change/logout/deletion, origin checks, safe workspace data validation, ATS normalization and mocked Firecrawl response parsing. Firecrawl live search needs a valid user key; tests don't spend credits.

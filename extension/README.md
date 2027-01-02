# JobPilot Application Autofill (developer preview)

Chrome/Edge desktop only. Download from JobPilot → Apply assistant, extract the ZIP, open chrome://extensions (or edge://extensions), enable Developer mode, and choose Load unpacked. Select the extracted folder containing manifest.json. No Chrome Web Store publication yet.

1. Import your résumé into JobPilot and save reviewed fields.
2. In Apply assistant, export the small autofill profile JSON. Open the extension and import it. Explicitly enter given and family names.
3. Open a genuine employer application on a supported ATS host, then click the extension icon and Inspect form.
4. Review/edit/check each suggested value and click Fill selected fields. Only empty visible text inputs are filled. Review everything on the employer page, upload documents yourself, and submit yourself. Repeat on later pages if necessary.
5. Mark the job Applied in JobPilot once you actually submit it.

Supported host families: Greenhouse, Lever, Ashby, Workday, Workable, SmartRecruiters, iCIMS, Jobvite, BambooHR. On custom employer career domains, explicitly verify the domain and select the custom-page checkbox. Authenticated job boards are excluded. Forms with custom controls, embedded cross-origin iframes or changed layouts may not work. No LinkedIn/Naukri automation, CAPTCHA solving, credentials, demographics, visa/legal answers, file uploads, button clicks, or submissions. No background scraping.

Permissions: activeTab, scripting, storage. We inspect a page only on your click; profiles are stored in Chrome's local extension storage (not encrypted by JobPilot). The extension does not call our backend. When you fill, the selected values enter the employer's webpage, which may process them. Delete the downloaded JSON when no longer needed and use Delete local profile before sharing your device.

## Version 0.2: Find hiring contacts

On a public employer job page, open JobPilot and click **Find hiring contacts**. No résumé profile import is needed for this feature. Supported public ATS domains work directly; for a custom employer career page, verify its domain and use the dedicated checkbox. The extension reads only visible text and links in the active tab; it excludes form fields, hidden content, account/navigation pages and unsupported job portals. It displays explicitly published recruiting emails/phone/WhatsApp and professional/social links, distinguishes hiring contacts from general company pages, and offers copy/open actions. No results means no eligible detail was found, not that the employer has no contacts. No data is uploaded or saved by this scan, and it never sends a message or calls a number. Re-download and replace the unpacked extension folder, then click Reload on chrome://extensions.


## Version 0.4: One-click auto-apply

Open the selected real employer's actual public single-step form, confirm employer permission, select your PDF/DOCX résumé (5 MB max) and click Inspect for auto-apply. Import your reviewed profile first, or enter the supported known fields in the preview. Complete unsupported required answers manually on the employer page, then inspect again. Review all proposed and existing answers plus attachment, and authorize exactly one submission. Click Auto-apply to this job: the extension fills, attaches, validates and activates the normal final Submit button once.

No background crawling, credential collection, CAPTCHA bypass or guessed legal/demographic answers. Multi-step and private account forms are excluded; not every Lever, Greenhouse or Ashby form qualifies. Any visible challenge, changed form, unresolved requirement or unverified destination prevents submission. Use manual autofill when blocked.

Only explicit employer confirmation counts as success. Unknown attempts are retained to avoid duplicate submits; check the employer confirmation page/email before clearing a failed attempt. Export confirmed receipts into JobPilot's Apply assistant. The résumé is selected in the popup and stays local until the reviewed employer receives it; the attempt ledger stores only job metadata and confirmation status. Re-download v0.4 and Reload the unpacked extension in chrome://extensions.

## Adaptive AI and learning

Inspect first; JobPilot fills common paraphrased questions from verified profile facts with deterministic local matching. For unfamiliar non-sensitive questions, select a profile fact in the review screen or type your own answer. Explicitly choose native dropdown options. Save an exact question-to-profile-key mapping to reuse on future applications; values always come from the latest imported profile. Delete all learned mappings at any time.

Optional **Suggest with on-device AI** uses the Chrome Prompt API when available (see [Chrome documentation](https://developer.chrome.com/docs/ai/prompt-api)). A compatible desktop Chrome installation and a downloaded local model may be required. It receives only bounded question labels, types and available profile field names, not the actual profile values or résumé. Model output is constrained to known keys and checked locally. It cannot submit applications. All proposals remain editable and require explicit review; no remote AI credentials or extra extension host permissions are required. If AI is not supported, local matching remains usable. No work-authorization, demographic, financial, consent or sensitive screening answers are inferred. Never submit if a mapping is wrong.

## Version 0.5: guided multi-step applications
Import PDF/DOCX/TXT directly or JSON, review extracted facts and save. Workday and Oracle/JPMorgan use Guided apply: inspect the actual current application step, review and fill known blank text fields, manually answer custom dropdowns and sensitive questions, and click Next yourself. Attach a PDF/DOCX only to a unique visible native résumé field after confirming the destination. File selection alone does not upload; custom upload controls must be used manually. The extension never signs in, handles verification, or submits multi-step applications.

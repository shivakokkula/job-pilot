# JobPilot Application Autofill (developer preview)

Chrome/Edge desktop only. Download from JobPilot → Apply assistant, extract the ZIP, open chrome://extensions (or edge://extensions), enable Developer mode, and choose Load unpacked. Select the extracted folder containing manifest.json. No Chrome Web Store publication yet.

1. Import your résumé into JobPilot and save reviewed fields.
2. In Apply assistant, export the small autofill profile JSON. Open the extension and import it. Explicitly enter given and family names.
3. Open a genuine employer application on a supported ATS host, then click the extension icon and Inspect form.
4. Review/edit/check each suggested value and click Fill selected fields. Only empty visible text inputs are filled. Review everything on the employer page, upload documents yourself, and submit yourself. Repeat on later pages if necessary.
5. Mark the job Applied in JobPilot once you actually submit it.

Supported host families: Greenhouse, Lever, Ashby, Workday, Workable, SmartRecruiters, iCIMS, Jobvite, BambooHR. On custom employer career domains, explicitly verify the domain and select the custom-page checkbox. Authenticated job boards are excluded. Forms with custom controls, embedded cross-origin iframes or changed layouts may not work. No LinkedIn/Naukri automation, CAPTCHA solving, credentials, demographics, visa/legal answers, file uploads, button clicks, or submissions. No background scraping.

Permissions: activeTab, scripting, storage. We inspect a page only on your click; profiles are stored in Chrome's local extension storage (not encrypted by JobPilot). The extension does not call our backend. When you fill, the selected values enter the employer's webpage, which may process them. Delete the downloaded JSON when no longer needed and use Delete local profile before sharing your device.

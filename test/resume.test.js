import test from 'node:test';
import assert from 'node:assert/strict';
import {parseResume} from '../worker/resume-parser.js';
import {sanitizeState} from '../worker/api.js';
import worker from '../worker/index.js';

test('resume fills evidence-backed profile and sections, not absent preferences',()=>{
 const input='Alex Rivera\nSenior Software Engineer\nEmail: alex@example.test\nPhone: +1 415 555 0102\nLocation: Toronto, Canada\nCurrent employer: Example Labs\nLinkedIn: linkedin.com/in/alex-rivera\nGitHub: github.com/alex-rivera\nSummary\nBackend engineer with 4+ years of experience.\nSkills\nPython, Node.js, PostgreSQL, AWS\nWork Experience\nSoftware Engineer, Example Co\nEducation\nB.Tech in Computer Science\nCertifications\nAWS Developer Associate\nProjects\nInvoice parser\nLanguages\nEnglish, Spanish';
 const p=parseResume(input);
 assert.equal(p.name,'Alex Rivera');assert.equal(p.email,'alex@example.test');assert.equal(p.phone,'+1 415 555 0102');assert.equal(p.experience,'4');assert.equal(p.currentEmployer,'Example Labs');assert.equal(p.currentTitle,'Senior Software Engineer');assert.equal(p.currentLocation,'Toronto, Canada');assert.match(p.skills,/Python.*PostgreSQL/);assert.equal(p.linkedin,'https://linkedin.com/in/alex-rivera');assert.equal(p.github,'https://github.com/alex-rivera');assert.match(p.workHistory,/Example Co/);assert.match(p.education,/Computer Science/);assert.match(p.certifications,/AWS/);assert.match(p.projects,/Invoice/);assert.match(p.languages,/Spanish/);
 for(const k of ['notice','target','visa','preferred','targetRegions'])assert.equal(p[k],undefined);
 const restored=sanitizeState({profile:p}).profile;
 assert.equal(restored.workHistory,p.workHistory);assert.equal(restored.education,p.education);assert.equal(restored.currentEmployer,p.currentEmployer);
});
test('explicit preferences only; missing and unrelated data is not invented',()=>{
 assert.deepEqual(parseResume(''),{});
 const p=parseResume('ANITA SHAH\nExpected CTC: INR 25 LPA\nNotice period: 60 days\nVisa status: Requires sponsorship\nSkills: Excel, accounting');
 assert.equal(p.target,'INR 25 LPA');assert.equal(p.notice,'60 days');assert.equal(p.visa,'Requires sponsorship');assert.equal(p.skills,'Excel, accounting');
 assert.equal(p.experience,undefined);
});
test('resume assets are first-party and securely served',async()=>{
 for(const path of ['resume-client.js','resume-parser.js','pdf.mjs','pdf.worker.mjs','fflate.js']){
  const response=await worker.fetch(new Request('https://jobpilot.test/assets/'+path),{});
  assert.equal(response.status,200);assert.match(response.headers.get('content-type'),/javascript/);
  assert.ok((await response.text()).length>100);
 }
 const page=await worker.fetch(new Request('https://jobpilot.test/'),{});
 assert.match(page.headers.get('content-security-policy'),/worker-src 'self'/);
});

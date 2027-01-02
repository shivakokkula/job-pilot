import {portalAction} from './form.js';
import {readResume,parseResume} from './resume-client.js';
const $=id=>document.getElementById(id);
// Small valid synthetic PDF, with no personal data or network access.
function syntheticPDF(){
 const stream='BT /F1 18 Tf 50 750 Td (Example Candidate) Tj 0 -30 Td (candidate@example.invalid) Tj ET';
 const objects=['<< /Type /Catalog /Pages 2 0 R >>','<< /Type /Pages /Kids [3 0 R] /Count 1 >>','<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>','<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>','<< /Length '+stream.length+' >>\nstream\n'+stream+'\nendstream'];
 let pdf='%PDF-1.4\n',offsets=[0];
 for(let i=0;i<objects.length;i++){offsets.push(pdf.length);pdf+=(i+1)+' 0 obj\n'+objects[i]+'\nendobj\n'}
 const xref=pdf.length;pdf+='xref\n0 '+offsets.length+'\n0000000000 65535 f \n'+offsets.slice(1).map(o=>String(o).padStart(10,'0')+' 00000 n \n').join('')+'trailer\n<< /Size '+offsets.length+' /Root 1 0 R >>\nstartxref\n'+xref+'\n%%EOF\n';
 return new File([pdf],'practice.pdf',{type:'application/pdf'});
}
$('run').onclick=async()=>{
 const out=$('outcome');$('run').disabled=true;
 try{
  out.textContent='Reading synthetic PDF locally…';const file=syntheticPDF(),parsed=parseResume(await readResume(file));if(parsed.name!=='Example Candidate'||parsed.email!=='candidate@example.invalid')throw Error('Sample PDF parsing did not return expected values');
  const p=portalAction('scan');if(p.error)throw Error(p.error);
  const facts={firstName:'Example',lastName:'Candidate',addressLine1:'100 Example Road',currentLocation:'Example City',postalCode:'123456',phone:'5550100100'};
  const approved=p.records.filter(r=>r.key&&facts[r.key]&&r.blank).map(r=>({i:r.i,key:r.key,fingerprint:r.fingerprint,value:facts[r.key]}));
  const filled=portalAction('fill',approved,p.url);if(filled.error)throw Error(filled.error);
  const count=filled.results.filter(x=>x.status==='Filled').length;
  const next=portalAction('scan'),r=next.records.find(x=>x.resume&&x.blank);
  const attach=portalAction('attach',[],next.url,'',{i:r.i,fingerprint:r.fingerprint,name:'practice.pdf',type:'application/pdf',base64:btoa(await file.text())});
  if(!attach.attached)throw Error(attach.error);
  if(count!==6||$('visa').value||$('source').value)throw Error('Unexpected field result');
  out.textContent='Verified: synthetic PDF parsed locally, '+count+' reviewed fields filled and a dummy résumé attached. Custom and sensitive answers untouched. No application submitted.';
 }catch(e){out.textContent='Stopped: '+e.message;$('run').disabled=false}
};

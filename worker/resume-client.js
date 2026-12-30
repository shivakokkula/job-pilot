export {parseResume} from '/assets/resume-parser.js';
const maxBytes=10*1024*1024;
function bounded(text){return text.replace(/\u0000/g,'').slice(0,100000);}
export async function readResume(file){
 if(!file||!file.size)throw Error('Select a nonempty résumé.');
 if(file.size>maxBytes)throw Error('Choose a file under 10 MB.');
 const name=file.name.toLowerCase();
 if(name.endsWith('.txt'))return bounded(await file.text());
 const bytes=new Uint8Array(await file.arrayBuffer());
 if(name.endsWith('.docx')){
  const {unzipSync,strFromU8}=await import('/assets/fflate.js');
  let files=unzipSync(bytes,{filter:f=>/^word\/(?:document|header\d+|footer\d+)\.xml$/.test(f.name)&&f.originalSize<=2_000_000});
  if(!files['word/document.xml'])throw Error('Could not read the Word document. Try a smaller DOCX or paste its text.');
  let parts=[];
  for(const key of Object.keys(files).sort((a,b)=>a==='word/document.xml'?-1:b==='word/document.xml'?1:a.localeCompare(b))){
   const doc=new DOMParser().parseFromString(strFromU8(files[key]),'application/xml');
   if(doc.querySelector('parsererror'))throw Error('Invalid DOCX content.');
   const ns='http://schemas.openxmlformats.org/wordprocessingml/2006/main';
   parts.push([...doc.getElementsByTagNameNS(ns,'p')].map(p=>[...p.getElementsByTagNameNS(ns,'t')].map(t=>t.textContent).join('')).join('\n'));
  }
  return bounded(parts.join('\n'));
 }
 if(name.endsWith('.pdf')){
  const pdfjs=await import('/assets/pdf.mjs');
  pdfjs.GlobalWorkerOptions.workerSrc='/assets/pdf.worker.mjs';
  const task=pdfjs.getDocument({data:bytes,isEvalSupported:false,useWasm:false,disableFontFace:true,stopAtErrors:false});
  try{
   const doc=await task.promise;
   if(doc.numPages>25)throw Error('Choose a résumé with at most 25 pages.');
   const chunks=[];let linkText=[];
   for(let i=1;i<=doc.numPages;i++){
    const page=await doc.getPage(i),content=await page.getTextContent();let line='',prevY=null;
    for(const item of content.items){if(typeof item.str!=='string')continue;const y=item.transform?.[5];if(prevY!==null&&y!==undefined&&Math.abs(y-prevY)>3&&line.trim()){chunks.push(line.trim());line='';}line+=(line?' ':'')+item.str;prevY=y??prevY;if(item.hasEOL&&line.trim()){chunks.push(line.trim());line='';prevY=null;}}
    if(line.trim())chunks.push(line.trim());
    // Link annotations are read as text only; nothing is opened or sent.
    for(const a of await page.getAnnotations()){if(typeof a.url==='string'&&(/^https?:\/\/(?:www\.)?(?:linkedin\.com|github\.com)\//i.test(a.url)))linkText.push(a.url);}
    page.cleanup();
   }
   const extracted=chunks.join('\n').trim();
   if(extracted.length<25)throw Error('This PDF appears scanned or image-only. Export a text-based PDF or paste the résumé text instead.');
   return bounded(extracted+'\n'+linkText.join('\n'));
  }finally{await task.destroy();}
 }
 throw Error('Choose a PDF, DOCX or TXT file.');
}

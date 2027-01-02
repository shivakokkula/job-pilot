import {readFile,writeFile} from 'node:fs/promises';
import {zipSync} from 'fflate';
const path = p=>new URL('../'+p,import.meta.url);
const files={
 '/assets/resume-client.js':'worker/resume-client.js',
 '/assets/auto-apply.js':'extension/auto-apply.js',
 '/assets/adaptive.js':'extension/adaptive.js',
 '/assets/application-key.js':'extension/application-key.js',
 '/assets/practice-apply.js':'worker/practice-apply.js',
 '/assets/form.js':'extension/form.js',
 '/assets/practice-guided.js':'worker/practice-guided.js',
 '/assets/resume-parser.js':'worker/resume-parser.js',
 '/assets/pdf.mjs':'node_modules/pdfjs-dist/build/pdf.min.mjs',
 '/assets/pdf.worker.mjs':'node_modules/pdfjs-dist/build/pdf.worker.min.mjs',
 '/assets/fflate.js':'node_modules/fflate/esm/browser.js',
 '/assets/pdfjs-license.txt':'node_modules/pdfjs-dist/LICENSE',
 '/assets/fflate-license.txt':'node_modules/fflate/LICENSE'
};
const assets=Object.fromEntries(await Promise.all(Object.entries(files).map(async ([k,v])=>[k,await readFile(path(v),'utf8')])));
const extensionFiles=['manifest.json','popup.html','popup.js','form.js','contact-parser.js','visible-contacts.js','auto-apply.js','adaptive.js','application-key.js','README.md'];
const extensionEntries=Object.fromEntries(await Promise.all(extensionFiles.map(async name=>[name,new Uint8Array(await readFile(path('extension/'+name)))])));
for(const asset of ['resume-parser.js','resume-client.js','pdf.mjs','pdf.worker.mjs','fflate.js','pdfjs-license.txt','fflate-license.txt']){
 let content=assets['/assets/'+asset];
 if(asset==='resume-client.js')content=content.replaceAll('/assets/','./');
 extensionEntries[asset]=new TextEncoder().encode(content);
}
const zip=zipSync(extensionEntries);
assets['/assets/jobpilot-autofill.zip']=Buffer.from(zip).toString('base64');
const target=path('worker/resume-assets.generated.js');
await writeFile(target,'// Generated from locked local dependencies; do not edit.\nexport default '+JSON.stringify(assets)+';\n');

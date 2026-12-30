import test from 'node:test';
import assert from 'node:assert/strict';
import {compatible,localSuggestions,memoryKey,suggestWithAI,validateAI} from '../extension/adaptive.js';
const profile={currentLocation:'Mumbai',currentTitle:'Backend Engineer',experience:'4',email:'private@example.invalid',skills:'Python, PostgreSQL'};
const base={blank:true,adaptable:true,key:'',type:'text',maxLength:200};
const records=[
 {...base,i:1,label:'Where are you currently based?'},
 {...base,i:2,label:'What is your current job title?'},
 {...base,i:3,label:'Are you authorized to work here?',adaptable:false},
 {...base,i:4,label:'Tell us why you are interested in this specific opening'},
 {...base,i:5,label:'Current role designation'},
 {...base,i:6,label:'Years',type:'number'},
 {...base,i:7,label:'Employer',type:'select-one'},
 {...base,i:8,label:'Email address',key:'email',type:'email'},
];
test('deterministic question matching works with unfamiliar names, and learns exact reviewed mappings',()=>{
 const learned={[memoryKey(records[4])]:'currentTitle'};
 const result=localSuggestions(records,profile,learned);
 assert.deepEqual(Object.keys(result),['1','2','5']);
 assert.equal(result[1].key,'currentLocation');
 assert.equal(result[5].source,'Saved mapping');
 assert.equal(localSuggestions(records,{...profile,currentTitle:''},learned)[5],undefined);
});
test('mapping validation rejects sensitive fields, unknown keys, incompatible values and invented text',()=>{
 const result=validateAI({mappings:[{i:3,key:'email'},{i:2,key:'invented'},{i:5,key:'currentTitle'},{i:6,key:'skills'},{i:7,key:'currentTitle'},{i:8,key:'email'},{i:999,key:'email'},{i:1,key:'currentLocation',value:'wrong'}]},records,profile);
 assert.deepEqual(Object.keys(result),['1','5']);
 assert.equal(result[1].key,'currentLocation');
 assert.equal(compatible({...base,type:'number'},'experience',profile),true);
 assert.equal(compatible({...base,type:'url'},'email',profile),false);
});
test('on-device API receives only field labels, types and available key names; invalid guesses are discarded',async()=>{
 let prompt='',destroyed=false,options;
 const model={availability:async()=> 'available',create:async()=>({prompt:async(a,b)=>{prompt=a;options=b;return JSON.stringify({mappings:[{i:5,key:'currentTitle'},{i:3,key:'email'}]})},destroy(){destroyed=true}})};
 const result=await suggestWithAI(records,profile,model);
 assert.equal(result.suggestions[5].key,'currentTitle');assert.equal(result.suggestions[3],undefined);
 assert(!prompt.includes(profile.email));assert(!prompt.includes(profile.currentTitle));assert(!prompt.includes(profile.currentLocation));assert(!prompt.includes('authorized to work'));assert(options.responseConstraint);assert(destroyed);
 const noAI=await suggestWithAI(records,profile,{availability:async()=> 'unavailable',create(){throw Error('must not call')}});
 assert.deepEqual(noAI.suggestions,{});assert.match(noAI.message,/unavailable/);
});

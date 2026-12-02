import { build } from 'esbuild';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFile } from 'node:fs/promises';
import { formatContentShareText } from '../src/utils/contentShareText.js';
import { isCompleteBlock, newBlock, normalizeBlocks, toCompatibleBody } from '../src/utils/contentBlocks.js';

const divider = normalizeBlocks([newBlock('divider')])[0];
assert.equal(divider.type,'divider');
assert.ok(isCompleteBlock(divider));
assert.equal(toCompatibleBody([{type:'text',html:'<p>Intro</p>'}, divider, {type:'text',html:'<p>Next</p>'}]),'<p>Intro</p>\n<hr>\n<p>Next</p>');
const compiled = await build({
 stdin:{resolveDir:process.cwd(),loader:'jsx',contents:`import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {ContentBlocks} from './src/components/common/content/ContentBlocks.jsx';
import {fetchContentPrograms,fetchContentProgramOptions} from './src/api/contentBlockPrograms.js';
const options=[{id:11,title:'Visible program',category:'PROGRAM',is_private:false},{id:12,title:'Invisible program',category:'PROGRAM',is_private:true}];
const render=(ids,preview=false)=>renderToStaticMarkup(<ContentBlocks blocks={[{id:'only',type:'programs',title:'Linked programs',ids}]} programCatalog={options} preview={preview}/>);
const renderDivider=(preview=false)=>renderToStaticMarkup(<ContentBlocks blocks={[{id:'div',type:'divider'},{id:'info',type:'info',title:'Next section',text:'Details'}]} preview={preview}/>);
export {render,renderDivider,fetchContentPrograms,fetchContentProgramOptions};`},
 platform:'node',bundle:true,write:false,format:'cjs',loader:{'.css':'empty'},external:['react','react-dom/server','lucide-react'],
 plugins:[{name:'fixture-queries',setup(b) {
  b.onResolve({filter:/(?:supabaseClient|programReadApi|programSessionsApi)$/},args=>({path:args.path.split('/').at(-1),namespace:'fixture'}));
  b.onLoad({filter:/.*/,namespace:'fixture'},({path})=>({contents:{
   supabaseClient:`const rows=[{id:11,title:'Visible program',category:'PROGRAM',is_private:false},{id:12,title:'Invisible program',category:'PROGRAM',is_private:true},{id:13,title:'Not a program',category:'NOTICE',is_private:false}]; export const supabase={from(table){if(table!=='notices')throw Error('unexpected source');let data=rows;return {select(){return this},eq(k,v){data=data.filter(r=>r[k]===v);return this},or(expr){if(!expr.startsWith('is_private'))throw Error('expected public restriction');data=data.filter(r=>r.is_private!==true);return this},order(){return this},in(k,ids){return Promise.resolve({data:data.filter(r=>ids.includes(String(r[k])))})},range(a,z){return Promise.resolve({data:data.slice(a,z+1)})}}}};`,
   programReadApi:`export const fetchProgramPreviews=async()=>[{id:12,title:'Invisible preview',category:'PROGRAM',is_private:true}]; export const mergeProgramPreviews=(rows,previews)=>[...new Map([...previews,...rows].map(r=>[r.id,r])).values()];`,
   programSessionsApi:`export const programSessionsApi={fetchToday:async()=>({})};`,
  }[path]}))
 }}],
});
const out={exports:{}};
new Function('require','module','exports',compiled.outputFiles[0].text)(createRequire(import.meta.url),out,out.exports);
const {render,renderDivider,fetchContentPrograms,fetchContentProgramOptions}=out.exports;
for(const preview of [false,true]) assert.match(renderDivider(preview),/<hr\b[^>]*>.*Next section/);
assert.deepEqual((await fetchContentProgramOptions()).map(p=>p.id),[11,12]);
assert.deepEqual((await fetchContentPrograms(['11','12'])).map(p=>p.id),[11]);
assert.match(render(['11','12']),/Visible program/);
assert.doesNotMatch(render(['11','12']),/Invisible program|\/p\/12/);
for(const preview of [false,true]) assert.doesNotMatch(render(['12'],preview),/Linked programs|Invisible program|<section/);
const saved=normalizeBlocks([{id:'only',type:'programs',title:'Linked programs',ids:['12']}]);
assert.deepEqual(saved[0].ids,['12']);
assert.equal(toCompatibleBody(saved),'');
const url='https://app.schoolchurchimpact.org/c/44';
assert.equal(formatContentShareText('  JESUS, WHAT DO YOU WANT?  ','2026 CHRISTMAS POP-UP',url),`[JESUS, WHAT DO YOU WANT?]\n2026 CHRISTMAS POP-UP\n\n${url}`);
assert.equal(formatContentShareText('Post title','  ',url),`[Post title]\n\n${url}`);
assert.equal(formatContentShareText('Post title','Intro\r\n wrapped',url),`[Post title]\nIntro wrapped\n\n${url}`);
const share=await readFile('src/components/common/ContentShareButton.jsx','utf8');
for(const code of ['navigator.share({text:message})','clipboard.writeText(message)','value={message}']) assert.ok(share.includes(code));
const editor=await readFile('src/components/common/content/BlockEditor.jsx','utf8');
assert.ok(editor.includes('fetchContentProgramOptions()')&&editor.includes('program?.is_private===true'));
const admin=await readFile('src/components/admin/contents/AdminContents.jsx','utf8');
assert.match(admin,/value=\{form\.name\}[^\n]+font-bold/u);
console.log('PASS admin private options, mixed/all-private public rendering and preview, saved private IDs, share format and editor title.');

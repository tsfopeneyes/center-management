import { build } from 'esbuild';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFile } from 'node:fs/promises';
import { contentProgramHref } from '../src/utils/contentBlocks.js';
import { confirmApp } from '../src/utils/appDialog.js';
const bundle=await build({
 stdin:{resolveDir:process.cwd(),loader:'jsx',contents:`import React from 'react';import {renderToStaticMarkup} from 'react-dom/server';import {ContentBlocks} from './src/components/common/content/ContentBlocks.jsx';
 const sample={type:'cards',id:'cards',columns:2,title:'Sample',items:['24 GIFTS','HAPPY LETTER','HAIFN FACE'].map((title,i)=>({id:String(i),title,tone:'rose',link:i===0?'https://app.schoolchurchimpact.org/p/175':'',url:i===1?'https://example.org/photo.png':''}))};
 export const desktop=renderToStaticMarkup(<ContentBlocks blocks={[sample]}/>);
 export const preview=renderToStaticMarkup(<ContentBlocks blocks={[sample]} preview/>);
 export const single=renderToStaticMarkup(<ContentBlocks blocks={[{...sample,columns:1}]}/>);
 export const image=renderToStaticMarkup(<ContentBlocks blocks={[{id:'img',type:'image',url:'https://example.org/inline.png'}]}/>);`},
 platform:'node',bundle:true,write:false,format:'cjs',loader:{'.css':'empty'},external:['react','react-dom/server','lucide-react'],
 plugins:[{name:'isolate-program-catalog',setup(b){
  b.onResolve({filter:/contentBlockPrograms$/},()=>({path:'catalog',namespace:'fixture'}));
  b.onLoad({filter:/.*/,namespace:'fixture'},()=>({contents:'export const visibleProgram=()=>true; export const fetchContentPrograms=async()=>[];'}));
 }}]
});
const module={exports:{}};
new Function('require','module','exports',bundle.outputFiles[0].text)(createRequire(import.meta.url),module,module.exports);
const {desktop,preview,single,image}=module.exports;
assert.equal((desktop.match(/grid-cols-3/g)||[]).length,1);
assert.equal((single.match(/grid-cols-1/g)||[]).length,3);
assert.ok(desktop.includes('href="/p/175?view=public"'));
assert.ok(preview.includes('aria-disabled="true"'));
assert.ok(desktop.includes('https://example.org/photo.png'));
assert.ok(image.includes('https://example.org/inline.png'));
assert.equal(contentProgramHref('/p/175?feedback=1#info'),'/p/175?feedback=1&view=public#info');
assert.equal(contentProgramHref('https://example.org/p/175'),'https://example.org/p/175');
globalThis.window=new EventTarget();
window.addEventListener('app-confirm',event=>{assert.equal(event.detail.tone,'danger');event.detail.resolve(false)},{once:true});
assert.equal(await confirmApp('test',{tone:'danger'}),false);
const editor=await readFile('src/components/common/content/BlockEditor.jsx','utf8');
assert.ok(editor.includes('await confirmApp(')&&editor.includes('text-sm font-normal'));
assert.ok(!editor.includes('window.confirm'));
const admin=await readFile('src/components/admin/contents/AdminContents.jsx','utf8');
assert.ok(admin.includes('noValidate')&&admin.includes('<aside')&&admin.includes('role="alert"'));
console.log('Content editor: image render, three cards, preview, direct URL, in-app confirmation, regular inputs and inline validation passed.');

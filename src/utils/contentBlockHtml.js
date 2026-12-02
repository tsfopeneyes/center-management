import { safeContentUrl } from './contentBlocks.js';

// New rich-text blocks use only the existing editor's document elements and
// limited presentational CSS. Legacy rendering is unchanged.
const tags = new Set('P BR STRONG B EM I U S STRIKE DEL H1 H2 H3 H4 BLOCKQUOTE OL UL LI SPAN MARK A IMG FIGURE FIGCAPTION PRE CODE HR DIV'.split(' '));
const drop = new Set('SCRIPT STYLE SVG MATH IFRAME OBJECT EMBED TEMPLATE LINK FORM INPUT BUTTON'.split(' '));
const allowedStyles={
 'text-align':/^(left|center|right|justify)$/,
 'font-weight':/^(bold|normal|[1-9]00)$/,
 'font-size':/^(?:[1-3](?:\.\d+)?em|(?:1[0-9]|2[0-9]|3[0-9])px)$/,
 'line-height':/^[1-3](?:\.\d+)?$/,
 'color':/^(?:#[a-f\d]{3,8}|rgba?\([\d.,\s]+\))$/i,
 'background-color':/^(?:#[a-f\d]{3,8}|rgba?\([\d.,\s]+\))$/i,
};
export const sanitizeBlockHtml = (value,doc=globalThis.document) => {
 if(!doc?.createElement || typeof value!=='string')return '';
 const template=doc.createElement('template');template.innerHTML=value;
 const clean=(parent)=>[...parent.childNodes].forEach(el=>{
  if(el.nodeType===3)return;
  if(el.nodeType!==1||drop.has(el.tagName)){el.remove();return;}
  clean(el);
  if(!tags.has(el.tagName)){el.replaceWith(...el.childNodes);return;}
  const {tagName}=el;
  const attributes=Object.fromEntries([...el.attributes].map(a=>[a.name,a.value]));
  const style=Object.entries(allowedStyles).map(([key,test])=>[key,el.style?.getPropertyValue(key)||'',test]);
  for(const a of [...el.attributes])el.removeAttribute(a.name);
  for(const [key,val,test] of style)if(test.test(val))el.style.setProperty(key,val);
  if(/^[1-4]$/.test(attributes['data-editor-heading']||''))el.setAttribute('data-editor-heading',attributes['data-editor-heading']);
  if(tagName==='SPAN' && attributes['data-editor-normal-weight']==='true') { el.setAttribute('data-editor-normal-weight','true'); el.style.setProperty('font-weight','400'); }
  if(tagName==='OL' && /^\d{1,5}$/.test(attributes.start||''))el.setAttribute('start',attributes.start);
  if(tagName==='IMG'){
   const src=safeContentUrl(attributes.src,true);if(!src){el.remove();return;}
   el.setAttribute('src',src);el.setAttribute('alt',(attributes.alt||'').slice(0,200));el.setAttribute('loading','lazy');
  }
  if(tagName==='A'){
   const href=safeContentUrl(attributes.href);if(!href){el.replaceWith(...el.childNodes);return;}
   el.setAttribute('href',href); if(/^https?:/.test(href)){el.setAttribute('target','_blank');el.setAttribute('rel','noopener noreferrer');}
  }
 });
 clean(template.content);return template.innerHTML;
};

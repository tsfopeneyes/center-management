export const BLOCK_TYPES = { text:'텍스트', image:'이미지', info:'정보 박스', cards:'카드 묶음', programs:'프로그램 연결', divider:'구분선' };
export const CONTENT_TONES = {"neutral":{"name":"기본","color":"#f9fafb"},"ivory":{"name":"아이보리","color":"#fbf3e5"},"sand":{"name":"크림","color":"#fffbeb"},"oat":{"name":"오트","color":"#eee2d2"},"rose":{"name":"로즈","color":"#fff1f2"},"pink":{"name":"핑크","color":"#f9dce8"},"peach":{"name":"피치","color":"#fce0d1"},"lemon":{"name":"레몬","color":"#f8edb3"},"mint":{"name":"민트","color":"#ecfdf5"},"sage":{"name":"세이지","color":"#dcebd3"},"olive":{"name":"올리브","color":"#e7e9bc"},"teal":{"name":"청록","color":"#d1ece5"},"sky":{"name":"스카이","color":"#dceefa"},"blue":{"name":"블루","color":"#dce2fb"},"lavender":{"name":"라벤더","color":"#f5f3ff"},"lilac":{"name":"라일락","color":"#e9dcf5"}};
export const getContentTone = key => Object.prototype.hasOwnProperty.call(CONTENT_TONES,key) ? CONTENT_TONES[key] : CONTENT_TONES.neutral;
const trim = (v,n) => typeof v === 'string' ? v.trim().slice(0,n) : '';
export const newId = () => globalThis.crypto?.randomUUID?.() ?? Date.now().toString(36)+Math.random().toString(36).slice(2);
const id = (v,i,prefix) => trim(v,80) || `${prefix}-${i}`;
export const programId = v => {
 const s=String(v??'').trim();
 return /^(?:[1-9]\d{0,14}|[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12})$/i.test(s) ? s : '';
};
export const safeContentUrl = (input, image = false) => {
 const value=trim(input,2048);
 if(!value || /[\u0000-\u0020\u007f\\]/.test(value)) return '';
 if(!image && /^\/(?!\/)/.test(value)) return value;
 try { const u=new URL(value); return /^https?:$/.test(u.protocol)&&!u.username&&!u.password ? u.href : ''; }
 catch {return '';}
};
export function contentProgramHref(input, origin = globalThis.location?.origin) {
 const link=safeContentUrl(input);
 if(!link)return '';
 try{
  const canonical='https://app.schoolchurchimpact.org';
  const url=new URL(link,origin||canonical);
  if(url.origin!==canonical&&url.origin!==origin)return link;
  const path=url.pathname.match(/^\/p\/([^/]+)\/?$/i);
  if(!path||!programId(path[1]))return link;
  url.searchParams.set('view','public');
  return url.pathname+url.search+url.hash;
 }catch{return link}
}

export const newCard=()=>({id:newId(),title:'',caption:'',detail:'',link:'',linkLabel:'',url:'',alt:'',tone:'neutral'});
export const newBlock=(type)=>({id:newId(),type,title:'',...(type==='divider'?{}:type==='text'?{html:''}:type==='image'?{url:'',alt:'',caption:''}:type==='info'?{text:'',tone:'neutral'}:type==='cards'?{columns:2,items:[newCard()]}:{ids:[]})});
export const legacyToBlocks = body => [{...newBlock('text'), html: typeof body==='string' ? body : ''}];
export const normalizeBlocks = input => !Array.isArray(input) ? [] : input.slice(0,60).flatMap((b,i)=>{
 if(!b || !Object.prototype.hasOwnProperty.call(BLOCK_TYPES,b.type)) return [];
 const common={id:id(b.id,i,'block'),type:b.type,title:trim(b.title,150)};
 const tone=v=>Object.prototype.hasOwnProperty.call(CONTENT_TONES,v)?v:'neutral';
 if(b.type==='text') return [{...common,html:trim(b.html,100000)}];
 if(b.type==='divider') return [{...common,title:''}];
 if(b.type==='image') return [{...common,url:safeContentUrl(b.url,true),alt:trim(b.alt,200),caption:trim(b.caption,500)}];
 if(b.type==='info') return [{...common,text:trim(b.text,3000),tone:tone(b.tone)}];
 if(b.type==='programs') return [{...common,ids:[...new Set((Array.isArray(b.ids)?b.ids:[]).map(programId).filter(Boolean))].slice(0,20)}];
 return [{...common,columns:b.columns===1?1:2,items:(Array.isArray(b.items)?b.items:[]).slice(0,24).flatMap((c,j)=>c&&typeof c==='object'?[{
  id:id(c.id,j,'card'),title:trim(c.title,120),caption:trim(c.caption,280),detail:trim(c.detail,5000),
  link:safeContentUrl(c.link),linkLabel:trim(c.linkLabel,60),url:safeContentUrl(c.url,true),alt:trim(c.alt,200),tone:tone(c.tone),
 }]:[])}];
});
export const moveItem=(rows,index,delta)=>{
 const target=index+delta;
 if(index<0||target<0||index>=rows.length||target>=rows.length)return rows;
 const copy=[...rows]; [copy[index],copy[target]]=[copy[target],copy[index]];return copy;
};
export const isCompleteBlock=b=>({
 text:()=>Boolean(b.html.replace(/<[^>]*>/g,'').replace(/&(?:nbsp|#160);/g,' ').trim() || /<img\s/i.test(b.html)),
 image:()=>Boolean(b.url),info:()=>Boolean(b.title&&b.text),
 cards:()=>Boolean(b.items.length&&b.items.every(c=>c.title)),
 programs:()=>Boolean(b.ids.length),
 divider:()=>true,
}[b.type]?.());
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export const toCompatibleBody=blocks=>blocks.map(b=>b.type==='text'?b.html:b.type==='image'?(
 `<figure><img src="${esc(b.url)}" alt="${esc(b.alt)}">${b.caption?`<figcaption>${esc(b.caption)}</figcaption>`:''}</figure>`
):b.type==='info'?`<h3>${esc(b.title)}</h3><p>${esc(b.text).replace(/\n/g,'<br>')}</p>`:b.type==='cards'?
 `<h3>${esc(b.title||'콘텐츠')}</h3>`+b.items.map(c=>`<p><strong>${esc(c.title)}</strong><br>${esc(c.caption)}</p>`).join(''):
 b.type==='divider'?'<hr>':'' // Linked programs are resolved at display time.
).filter(Boolean).join('\n');

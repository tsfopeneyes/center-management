import React,{useEffect,useMemo,useState} from 'react';
import {ChevronDown, ChevronRight, CalendarDays} from 'lucide-react';
import {fetchContentPrograms,visibleProgram} from '../../../api/contentBlockPrograms';
import {getRecruitment} from '../../../utils/programRecruitment';
import {sanitizeBlockHtml} from '../../../utils/contentBlockHtml';

import './blockFields.css';
import {contentProgramHref,getContentTone} from '../../../utils/contentBlocks';
export const blockImage=(url,alt,cls)=>url?<img src={url} alt={alt||''} loading="lazy" className={cls}/>:null;
const date=(s)=>!s||!Number.isFinite(Date.parse(s))?'':new Intl.DateTimeFormat('ko-KR',{timeZone:'Asia/Seoul',month:'numeric',day:'numeric',weekday:'short'}).format(new Date(s));

export function ContentBlocks({blocks, programCatalog=null, preview=false, onFollowProgram, openedCard}) {
 const [remote,setRemote]=useState(null);
 const ids=useMemo(()=>[...new Set(blocks.flatMap(b=>b.type==='programs'?b.ids:[]))], [blocks]);
 const lookupKey=programCatalog?'':ids.join(',');
 useEffect(()=>{
  setRemote(null);if(!lookupKey)return;
  let active=true;
  fetchContentPrograms(lookupKey.split(',')).then(rows=>{if(active)setRemote(rows)}).catch(()=>{if(active)setRemote([])});
  return ()=>{active=false;};
 },[lookupKey]);
 const programs=new Map((programCatalog||remote||[]).filter(visibleProgram).map(p=>[String(p.id),p]));
 return <div className="space-y-7 break-words text-tossGrey900">{blocks.map(b=>{
  if(b.type==='divider')return <hr key={b.id} className="w-full border-0 border-t border-tossGrey200"/>;
  if(b.type==='text')return <div key={b.id} className="prose prose-sm max-w-none text-tossGrey800" dangerouslySetInnerHTML={{__html:sanitizeBlockHtml(b.html)}}/>;
  if(b.type==='image')return b.url&&<figure key={b.id}>{blockImage(b.url,b.alt,'w-full rounded-2xl')}{b.caption&&<figcaption className="mt-2 text-center text-xs text-tossGrey600">{b.caption}</figcaption>}</figure>;
  if(b.type==='info')return <aside key={b.id} className="rounded-2xl p-4" style={{backgroundColor:getContentTone(b.tone).color}}>{b.title&&<h3 className="font-extrabold">{b.title}</h3>}<p className="mt-1 whitespace-pre-wrap text-sm leading-6">{b.text}</p></aside>;
  if(b.type==='cards'){
   return <section key={b.id} className="space-y-3">
    {b.title&&<h3 className="text-xl font-black tracking-tight">{b.title}</h3>}
    <CardGrid block={b} preview={preview} onFollowProgram={onFollowProgram} initialOpen={openedCard?.blockId===b.id?openedCard.cardId:null}/>
   </section>;
  }
  if(b.type==='programs'){
   const resolved=b.ids.map(k=>programs.get(k)).filter(Boolean);
   if(!resolved.length)return null;
   return <section key={b.id} className="space-y-3">
    {b.title&&<h3 className="text-xl font-black tracking-tight">{b.title}</h3>}
    {resolved.map(p=>{
     const status=getRecruitment(p);
     const when=[date(p.program_date),date(p.program_end_date)].filter(Boolean);
     const href=`/p/${encodeURIComponent(String(p.id))}`;
     return <article key={p.id} className="flex min-w-0 items-center gap-3 rounded-2xl border border-gray-100 p-3">
      {blockImage(p.image_url,p.title,'h-14 w-14 shrink-0 rounded-lg object-cover')}
      <div className="min-w-0 flex-1"><h4 className="text-sm font-extrabold">{p.title}</h4>
      {when.length>0&&<p className="mt-1 flex items-center gap-1 text-xs text-tossGrey600"><CalendarDays size={13}/>{[...new Set(when)].join(' ~ ')}</p>}
      {status.label&&<p className="mt-1 text-xs font-bold text-tossGrey700">{status.label}</p>}</div>
      {status.canViewDetails&&(!preview?<a href={contentProgramHref(href)} onClick={event=>onFollowProgram?.(event,contentProgramHref(href))} className="shrink-0 rounded-full bg-rose-50 px-3 py-2 text-xs font-bold text-rose-800">상세 보기</a>:<span className="shrink-0 text-xs font-bold text-rose-800">상세 보기</span>)}
     </article>;
    })}
   </section>;
  }
  return null;
 })}</div>;
}
function CardGrid({block,preview,onFollowProgram,initialOpen}) {
 const [opened,setOpened]=useState(initialOpen);
 const columns=block.columns===1?1:block.items.length===3?3:2;
 const groups=Array.from({length:Math.ceil(block.items.length/columns)},(_,i)=>block.items.slice(i*columns,(i+1)*columns));
 return groups.map((group,i)=>{
  const detail=group.find(c=>c.id===opened);
  return <div key={i} className="space-y-2">
   <div className={`grid gap-2 ${columns===3?'haifn-card-row-three grid-cols-3':columns===2?'grid-cols-2':'grid-cols-1'}`}>
   {group.map(c=>{
    const face=<>{c.url?blockImage(c.url,c.alt,'mb-2 aspect-[2/1] w-full rounded-lg object-cover'):null}
     <span className="haifn-card-heading flex items-start justify-between gap-1 text-[13px] font-extrabold"><span className="min-w-0 break-words">{c.title}</span>{c.detail?<ChevronDown size={14} className="shrink-0"/>:c.link?<ChevronRight size={14} className="shrink-0"/>:null}</span>
     {c.caption&&<span className="haifn-card-caption mt-1 block text-xs leading-5 text-tossGrey600">{c.caption}</span>}
     {!c.detail&&c.link&&c.linkLabel&&<span className="haifn-card-cta haifn-card-cta--compact">{c.linkLabel}</span>}</>;
    const style={backgroundColor:getContentTone(c.tone).color};
    const cls=`block min-w-0 w-full rounded-xl border p-2.5 text-left ${opened===c.id?'border-rose-400':'border-gray-200'}${c.url?'':' haifn-title-card'}`;
    return c.detail?<button type="button" key={c.id} id={`block-card-${block.id}-${c.id}`} aria-expanded={opened===c.id} aria-controls={`block-panel-${block.id}-${c.id}`} className={cls} style={style} onClick={()=>setOpened(v=>v===c.id?null:c.id)}>{face}</button>
     :c.link?(preview?<div key={c.id} role="link" aria-disabled="true" className={cls} style={style}>{face}</div>:<a key={c.id} href={contentProgramHref(c.link)} onClick={event=>onFollowProgram?.(event,contentProgramHref(c.link))} className={cls} style={style}>{face}</a>):<div key={c.id} className={cls} style={style}>{face}</div>;
   })}
   </div>
   {detail&&<div id={`block-panel-${block.id}-${detail.id}`} role="region" aria-labelledby={`block-card-${block.id}-${detail.id}`} className="rounded-xl border border-gray-200 p-4" style={{backgroundColor:getContentTone(detail.tone).color}}>
    <h4 className="text-sm font-black text-tossGrey900">{detail.title}</h4>
    <p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-tossGrey800">{detail.detail}</p>
    {detail.link&&(preview
      ?<span role="link" aria-disabled="true" className="haifn-card-cta">{detail.linkLabel||'자세히 보기'}</span>
      :<a className="haifn-card-cta" href={contentProgramHref(detail.link)} onClick={event=>onFollowProgram?.(event,contentProgramHref(detail.link),{blockId:block.id,cardId:detail.id})}>{detail.linkLabel||'자세히 보기'}</a>)}
   </div>}
  </div>;
 });
}

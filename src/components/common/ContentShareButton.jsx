import React,{useState,useId} from 'react';
import {createPortal} from 'react-dom';
import {Copy, Share2, X} from 'lucide-react';
import { publicContentPostUrl } from '../../utils/publicContentPosts';
import { formatContentShareText } from '../../utils/contentShareText';
import useModalClose from '../../hooks/useModalClose';

export default function ContentShareButton({id,title,summary,shareNumber,location}){
 const [open,setOpen]=useState(false),[notice,setNotice]=useState('');
 const titleId=useId();
 useModalClose(open,()=>setOpen(false),{priority:150});
 const url=publicContentPostUrl(id,shareNumber);
 if(!url)return null;
 const intro=summary;
 const message=formatContentShareText(title,intro,url);
 const copy=async()=>{
   try{await navigator.clipboard.writeText(message);setNotice('공유 문구를 복사했어요.');}
   catch{setNotice('아래 문구를 선택해서 복사해 주세요.');}
 };
 const share=async()=>{
   if(navigator.share){try{await navigator.share({title,text:formatContentShareText(title,intro,''),url});return}catch(e){if(e?.name==='AbortError')return;}}
   await copy();
 };
 return <>
  <button type="button" onClick={()=>{setNotice('');setOpen(true)}} aria-label="콘텐츠 공유" className="flex min-h-10 min-w-10 shrink-0 items-center justify-center rounded-full bg-tossGrey100 p-2.5 text-tossGrey700 hover:bg-tossGrey200" title="공유"><Share2 size={18} aria-hidden="true"/></button>
  {open&&createPortal(<div className="fixed inset-0 z-[650] flex items-end justify-center bg-black/50 sm:items-center sm:p-5" onClick={event=>{event.stopPropagation();setOpen(false)}}>
    <section role="dialog" aria-modal="true" aria-labelledby={titleId} className="w-full max-w-md rounded-t-2xl bg-white p-5 sm:rounded-2xl" onClick={event=>event.stopPropagation()}>
     <div className="flex items-center justify-between"><h2 id={titleId} className="text-lg font-bold text-tossGrey900">콘텐츠 공유</h2><button type="button" aria-label="공유 닫기" className="rounded-full p-2 text-tossGrey600 hover:bg-tossGrey100" onClick={()=>setOpen(false)}><X size={20}/></button></div>
     <div className="mt-4 rounded-xl bg-tossGrey50 p-4"><p className="break-words text-base font-bold text-tossGrey900">{title}</p>{summary&&<p className="mt-1 text-sm leading-6 text-tossGrey700">{summary}</p>}{location&&<p className="mt-2 text-xs text-tossGrey700">{location}</p>}<p className="mt-3 break-all text-xs text-tossGrey600">{url}</p></div>
     <div className="mt-4 grid grid-cols-2 gap-2"><button type="button" className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg bg-tossGrey100 text-sm font-bold text-tossGrey900" onClick={copy}><Copy size={16}/>공유 문구 복사</button><button type="button" className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg bg-haifnRed text-sm font-bold text-white" onClick={share}><Share2 size={16}/>공유하기</button></div>
     {notice&&<p role="status" className="mt-3 text-sm text-tossGrey700">{notice}</p>}
     {notice?.includes('선택해서')&&<textarea aria-label="공유 문구" className="mt-2 w-full rounded-lg border p-2 text-sm" rows={4} readOnly value={message} onFocus={event=>event.target.select()}/>}
    </section>
  </div>,document.body)}
 </>;
}

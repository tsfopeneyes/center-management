import React,{useState} from 'react';
import { Share2 } from 'lucide-react';
import { publicContentPostUrl } from '../../utils/publicContentPosts';

import { formatContentShareText } from '../../utils/contentShareText';

export default function ContentShareButton({id,title,summary}){
 const [notice,setNotice]=useState(''),[showUrl,setShowUrl]=useState(false);
 const url=publicContentPostUrl(id);
 if(!url)return null;
 const message=formatContentShareText(title,summary,url);
 const share=async()=>{
  setShowUrl(false);setNotice('');
  if(navigator.share && window.matchMedia("(pointer: coarse)").matches){try{await navigator.share({text:message});return}catch(e){if(e?.name==='AbortError')return;}}
  try{await navigator.clipboard.writeText(message);setNotice('공유 문구를 복사했어요.');}
  catch{setShowUrl(true);}
 };
 return <div className="relative shrink-0">
  <button type="button" onClick={share} aria-label="콘텐츠 공유" className="flex min-h-10 min-w-10 items-center justify-center rounded-full bg-tossGrey100 p-2.5 text-tossGrey700 hover:bg-tossGrey200 focus-visible:outline focus-visible:outline-2 focus-visible:outline-haifnRed" title="공유"><Share2 size={18} aria-hidden="true"/></button>
  {notice&&<span role="status" className="absolute right-0 top-full z-10 mt-1 whitespace-nowrap rounded-lg border bg-white px-2 py-1 text-xs shadow">{notice}</span>}
  {showUrl&&<div className="absolute right-0 top-full z-10 mt-1 rounded-lg border bg-white p-2 shadow"><textarea rows={4} className="w-56 rounded border px-2 py-1 text-xs" aria-label="공유 문구" readOnly value={message} onFocus={e=>e.target.select()}/></div>}
 </div>;
}

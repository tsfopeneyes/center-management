import React,{useEffect,useLayoutEffect,useRef} from "react";
import {useNavigate} from "react-router-dom";
import {followContentProgram,getInternalContentProgramId} from "../../../utils/contentProgramReturn";
import {readLinkedContentProgram} from "../../../api/programReadApi";
import { MapPin, Pencil, Trash2, X } from "lucide-react";
import {ContentBlocks} from '../../common/content/ContentBlocks';
import ContentShareButton from "../../common/ContentShareButton";
import ContentImage from "../../common/ContentImage";
import useModalClose from '../../../hooks/useModalClose';

export default function ContentPostModal({ post, onClose, onEdit, onDelete, preview=false, returnScope, returnRegion, restore, onOpenProgram, programDetailOpen=false, viewerId=null }) {
  const navigate=useNavigate();
  const scrollRef=useRef(null);
  useLayoutEffect(()=>{if(restore&&scrollRef.current)scrollRef.current.scrollTop=restore.scrollTop||0;},[restore]);
  const openRequest=useRef(null);
  const pausedScroll=useRef(null);
  useLayoutEffect(()=>{
    if(!programDetailOpen && pausedScroll.current!==null && scrollRef.current){
      scrollRef.current.scrollTop=pausedScroll.current;
      pausedScroll.current=null;
    }
  },[programDetailOpen]);
  useEffect(()=>()=>{openRequest.current=null;},[post.id]);
  const close=()=>{openRequest.current=null;onClose();};
  const follow=(event,href,card)=>{
    const programId=onOpenProgram && getInternalContentProgramId(event,href);
    if(!programId) return followContentProgram(event,href,{scope:returnScope,region:returnRegion,id:String(post.id),scrollTop:scrollRef.current?.scrollTop||0,card},navigate);
    event.preventDefault();
    const request=Symbol();
    openRequest.current=request;
    readLinkedContentProgram(programId,viewerId).then(program=>{
      if(openRequest.current!==request)return;
      if(!program){alert('지금은 이 프로그램의 상세를 볼 수 없어요.');return;}
      pausedScroll.current=scrollRef.current?.scrollTop||0;
      onOpenProgram(program);
    }).catch(()=>{
      if(openRequest.current===request)alert('프로그램을 불러오지 못했어요. 잠시 후 다시 시도해 주세요.');
    }).finally(()=>{
      if(openRequest.current===request)openRequest.current=null;
    });
  };
  // Keep the content card and its scroll state mounted under the native program layer.
  useModalClose(Boolean(post), close, {priority:onOpenProgram?5:100});

  return (
    <div aria-hidden={programDetailOpen || undefined} className={programDetailOpen ? 'hidden' : 'fixed inset-0 z-[500] flex items-end justify-center bg-black/50 p-0 sm:items-center sm:p-5'} onClick={close}>
      <article ref={scrollRef} className={`max-h-[92vh] w-full ${preview?'max-w-[390px]':'max-w-lg'} overflow-y-auto rounded-t-[28px] bg-white shadow-2xl [scrollbar-width:none] [&::-webkit-scrollbar]:hidden sm:rounded-[28px]`} onClick={(event) => event.stopPropagation()}>
        {post.image_url && (
          <ContentImage src={post.image_url} alt={`${post.name} 대표 이미지`} className="w-full" imageClassName="block h-auto" />
        )}
        <div className="p-6">
          <div className="flex items-start justify-between gap-4">
            <div>
              <h2 className="text-2xl font-black tracking-tight text-tossGrey900">{post.name}</h2>
              {post.short_description && <p className={`mt-2 text-sm font-medium leading-6 ${preview||Array.isArray(post.blocks)?'text-tossGrey900':'text-tossGrey600'}`}>{post.short_description}</p>}
            </div>
            <div className="flex shrink-0 items-start gap-1">{!preview&&post.is_active===true&&<ContentShareButton id={post.id} title={post.name} summary={post.short_description} location={post.location} shareNumber={post.share_number}/>}<button type="button" onClick={close} aria-label="콘텐츠 상세 닫기" className="shrink-0 rounded-full bg-tossGrey100 p-2.5 text-tossGrey500"><X size={20} /></button></div>
          </div>
          {post.location&&<p className="mt-3 flex items-start gap-1.5 text-sm text-tossGrey700"><MapPin size={15} className="mt-0.5 shrink-0 text-haifnRed" aria-hidden="true"/>{post.location}</p>}
          <div className="mt-5 border-t border-tossGrey100 pt-4">{Array.isArray(post.blocks) ? <ContentBlocks blocks={post.blocks} preview={preview} onFollowProgram={follow} openedCard={restore?.card}/> : <div className="prose prose-sm max-w-none text-tossGrey800" dangerouslySetInnerHTML={{ __html: post.body }} />}</div>
          {(onEdit || onDelete) && (
            <div className="mt-7 flex gap-2 border-t border-tossGrey100 pt-5">
              {onEdit && <button type="button" onClick={onEdit} className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-blue-600 py-3.5 text-sm font-bold text-white"><Pencil size={16} />수정</button>}
              {onDelete && <button type="button" onClick={onDelete} className="flex items-center justify-center gap-2 rounded-xl bg-red-50 px-5 py-3.5 text-sm font-bold text-red-500"><Trash2 size={16} />삭제</button>}
            </div>
          )}
        </div>
      </article>
    </div>
  );
}

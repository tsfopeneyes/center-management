import {useRestoreContentCard} from '../../../hooks/useRestoreContentCard';
import React,{useEffect,useMemo,useRef,useState} from 'react';
import {ArrowDown,ArrowLeft,ArrowUp,Eye,ImagePlus,MapPin,Pencil,Plus,Store,Trash2} from 'lucide-react';
import {supabase} from '../../../supabaseClient';
import AdminPageHeader from '../common/AdminPageHeader';
import ModernEditor from '../../common/ModernEditor';
import BlockEditor,{RequiredMark} from '../../common/content/BlockEditor';
import {isCompleteBlock,legacyToBlocks,normalizeBlocks,toCompatibleBody,newBlock} from '../../../utils/contentBlocks';
import {sanitizeBlockHtml} from '../../../utils/contentBlockHtml';
import {centerLabel,parseContentPost,serializeContentPost,sortContentPosts} from '../../../utils/contentPosts';
import {compressImage} from '../../../utils/imageUtils';
import {cachedAccountProfileId,uploadAccountImage} from '../../../auth/accountMedia';
import {isAccountAuthEnabled} from '../../../auth/accountAuthRuntime';
import ContentPostModal from '../../student/modals/ContentPostModal';
import ContentImage from '../../common/ContentImage';
import { confirmApp } from '../../../utils/appDialog';

const HAIFN_LOCATIONS=['B1F STAGE','2F SQUARE','3F ROUND','4F CONNECT 1','4F CONNECT 2','4F CONNECT 3','4F CONNECT ROOM','6F LOUNGE'];
const blank={school_id:'',name:'',locations:[],short_description:'',body:'',blocks:null,image_url:'',is_active:true,sort_order:null};

const uploadContentImage=async imageFile=>{
 const file=await compressImage(imageFile);
 const profileId=cachedAccountProfileId();
 if(!isAccountAuthEnabled()||!profileId)throw new Error('관리자 계정 인증 상태를 확인하지 못했습니다. 다시 로그인해주세요.');
 return uploadAccountImage({profileId,kind:'notice',file});
};

export default function AdminContents({onOpenProgram,programDetailOpen=false,viewerId=null}={}){
 const [rows,setRows]=useState([]),[schools,setSchools]=useState([]),[filter,setFilter]=useState('ALL');
 const [form,setForm]=useState(blank),[editing,setEditing]=useState(null),[writing,setWriting]=useState(false),[selected,setSelected]=useState(null),[saving,setSaving]=useState(false),[reordering,setReordering]=useState(false);
 const {restore,clearRestore}=useRestoreContentCard('admin',rows,setSelected);
 const [imageFile,setImageFile]=useState(null),[preview,setPreview]=useState(false);
 const [formError,setFormError]=useState(''),[coverPreview,setCoverPreview]=useState('');
 const errorRef=useRef(null);
 useEffect(()=>{if(formError)errorRef.current?.focus()},[formError]);
 useEffect(()=>{
  if(!imageFile){setCoverPreview('');return}
  const localUrl=URL.createObjectURL(imageFile);
  setCoverPreview(localUrl);
  return ()=>URL.revokeObjectURL(localUrl);
 },[imageFile]);
 const [visibilityPending,setVisibilityPending]=useState(null),[visibilityNotice,setVisibilityNotice]=useState(null);
 const load=async()=>{const [a,b]=await Promise.all([supabase.from('contents').select('*,schools(name,region)').order('created_at',{ascending:false}),supabase.from('schools').select('id,name,region').in('region',['강동','강서']).order('region')]);if(a.error)throw a.error;setRows(sortContentPosts((a.data||[]).map(parseContentPost).filter(Boolean)));setSchools(b.data||[])};
 useEffect(()=>{load().catch(()=>alert('콘텐츠를 불러오지 못했습니다.'));},[]);
 const visible=useMemo(()=>rows.filter(r=>filter==='ALL'||r.schools?.region===filter),[rows,filter]);
 const centerSchools=useMemo(()=>['강동','강서'].map(region=>schools.find(s=>s.region===region&&s.name===region)||schools.find(s=>s.region===region)).filter(Boolean),[schools]);
 const start=(row=null)=>{const sid=row?.school_id||centerSchools[0]?.id||'';setEditing(row?.id||null);setImageFile(null);setPreview(false);setFormError('');setForm(row?{school_id:row.school_id,name:row.name,locations:row.locations?.length?row.locations:(row.location?[row.location]:[]),short_description:row.short_description,body:row.body,blocks:row.blocks,image_url:row.image_url||'',is_active:row.is_active===true,sort_order:row.sort_order}:{...blank,blocks:[newBlock('text')],school_id:sid,locations:[centerSchools.find(s=>s.id===sid)?.region==='강서'?'이높플레이스':'2F SQUARE']});setWriting(true)};
 const save=async e=>{e.preventDefault();setFormError('');
 const blocks=Array.isArray(form.blocks)?normalizeBlocks(form.blocks).map(b=>b.type==='text'?{...b,html:sanitizeBlockHtml(b.html)}:b):null;
 const valid=blocks?blocks.some(b=>b.type!=='divider')&&blocks.every(isCompleteBlock):Boolean(form.body.replace(/<[^>]*>/g,'').trim());
 if(!form.name.trim())return setFormError('글 제목을 입력해 주세요.');
 if(!form.locations.length)return setFormError('세부 위치를 하나 이상 선택해 주세요.');
 if(!valid)return setFormError('본문을 입력해 주세요. 필수 항목이 빠진 블록은 채우거나 지워 주세요.');
 const compiled=blocks?toCompatibleBody(blocks):form.body;setSaving(true);try{let imageUrl=form.image_url.trim()||null;if(imageFile)imageUrl=await uploadContentImage(imageFile);const sortOrder=form.sort_order??(rows.filter(row=>row.school_id===form.school_id).length+1);const payload={school_id:form.school_id,name:form.name.trim(),category:'보드게임',image_url:imageUrl,is_active:form.is_active,description:serializeContentPost({...form,body:compiled,blocks,sort_order:sortOrder})};const r=editing?await supabase.from('contents').update(payload).eq('id',editing):await supabase.from('contents').insert(payload);if(r.error)throw r.error;setWriting(false);setImageFile(null);await load()}catch(error){console.error('Failed to save content post:',error);const detail=error?.message?`\n${error.message}`:'';setFormError('저장하지 못했어요. 다시 시도해 주세요.'+detail)}finally{setSaving(false)}};
 const changeVisibility=async(row,isActive)=>{
  if(visibilityPending || row.is_active===isActive)return;
  setVisibilityPending(row.id);setVisibilityNotice(null);
  try{
   const {data,error}=await supabase.from('contents').update({is_active:isActive}).eq('id',row.id).select('id,is_active').single();
   if(error || !data || data.is_active!==isActive)throw error || new Error('저장된 공개 상태를 확인하지 못했습니다.');
   setRows(current=>current.map(item=>item.id===row.id?{...item,is_active:data.is_active}:item));
   setSelected(current=>current?.id===row.id?{...current,is_active:data.is_active}:current);
   setVisibilityNotice({text:`‘${row.name}’을 ${isActive?'공개':'비공개'}로 변경했습니다.`});
  }catch(error){
   console.error('Failed to change content visibility:',error);
   setVisibilityNotice({error:true,text:'공개 상태를 바꾸지 못했습니다. 다시 시도해 주세요.'});
  }finally{setVisibilityPending(null);}
 };
 const remove=async row=>{if(!await confirmApp(row.name+' 게시글을 삭제하면 이용자 화면에서도 사라져요.',{title:'게시글을 삭제할까요?',confirmText:'삭제',tone:'danger'}))return;const r=await supabase.from('contents').delete().eq('id',row.id);if(r.error)return alert('삭제하지 못했습니다.');setSelected(null);load()};
 const move=async(row,direction)=>{const index=visible.findIndex(item=>item.id===row.id),target=index+direction;if(index<0||target<0||target>=visible.length||reordering)return;const reordered=[...visible];[reordered[index],reordered[target]]=[reordered[target],reordered[index]];setReordering(true);try{const results=await Promise.all(reordered.map((item,order)=>supabase.from('contents').update({description:serializeContentPost({...item,sort_order:order+1})}).eq('id',item.id)));const failed=results.find(result=>result.error);if(failed)throw failed.error;await load()}catch(error){console.error('Failed to reorder contents:',error);alert('콘텐츠 순서를 저장하지 못했습니다.')}finally{setReordering(false)}};

 if(writing)return <div className="haifn-editor-page"><form noValidate onSubmit={save}>
   <header className="mb-5 flex flex-wrap items-end justify-between gap-3 border-b border-tossGrey200 pb-4">
    <div><button type="button" onClick={()=>setWriting(false)} className="mb-2 inline-flex min-h-8 items-center gap-1.5 rounded-md text-sm font-semibold text-tossGrey700"><ArrowLeft size={16}/> 콘텐츠 목록</button>
    <h2 className="text-2xl font-extrabold tracking-tight text-tossGrey900">{editing?'콘텐츠 수정':'새 콘텐츠 작성'}</h2></div>
    <div className="flex flex-wrap items-center gap-2">
     <button type="button" onClick={()=>setPreview(true)} className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-tossGrey200 bg-white px-4 text-sm font-semibold text-tossGrey900 hover:bg-tossGrey50"><Eye size={17}/> 이용자 화면 보기</button>
     <button disabled={saving} className="min-h-11 rounded-lg bg-haifnRed px-5 text-sm font-bold text-white hover:bg-haifnRedHover disabled:opacity-50">{saving?'저장 중…':'저장'}</button>
    </div>
   </header>
   {formError&&<p ref={errorRef} tabIndex={-1} role="alert" className="mb-4 rounded-lg bg-red-50 px-4 py-3 text-sm text-red-800">{formError}</p>}
<div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_minmax(260px,320px)]">
    <section aria-label="글 작성" className="haifn-compose-main min-w-0 overflow-hidden space-y-4 rounded-2xl border border-tossGrey200 bg-white p-4 sm:p-6">
     <label className="block"><span className="mb-1 block text-xs font-bold text-gray-700">글 제목<RequiredMark/></span><input value={form.name} onChange={e=>setForm({...form,name:e.target.value})} placeholder="제목을 입력하세요" required className="h-14 w-full rounded-xl border border-gray-100 bg-gray-50 px-4 text-base font-bold outline-none transition focus:border-blue-500 focus:bg-white md:text-lg"/></label>
     <input value={form.short_description} onChange={e=>setForm({...form,short_description:e.target.value})} placeholder="리스트에 보여질 한 줄 소개 멘트를 입력하세요" maxLength={100} className="w-full rounded-xl border border-gray-100 bg-gray-50 p-3 text-sm outline-none transition focus:border-blue-500 focus:bg-white md:text-base"/>
      <div className="border-t border-tossGrey200 pt-5">{Array.isArray(form.blocks)?<BlockEditor blocks={form.blocks} onChange={change=>setForm(f=>({...f,blocks:change(f.blocks)}))} onUpload={uploadContentImage} region={centerSchools.find(s=>s.id===form.school_id)?.region}/>:<>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2"><h3 className="text-base font-bold text-tossGrey900">본문</h3>
       <button type="button" className="rounded-xl bg-rose-50 px-4 py-2 text-sm font-bold text-rose-800" onClick={()=>setForm(f=>({...f,blocks:legacyToBlocks(f.body)}))}>블록으로 편집</button>
      </div>
      <div className="min-h-[300px]"><ModernEditor content={form.body} onChange={body=>setForm(f=>({...f,body}))} onImageUpload={uploadContentImage} placeholder="내용을 입력하세요..."/></div>
     </>}</div>
    </section>

    <aside aria-label="게시 설정과 대표 이미지" className="space-y-4"><section className="rounded-2xl border border-tossGrey200 bg-white p-4 sm:p-5"><h3 className="mb-4 text-base font-bold text-tossGrey900">게시 설정</h3>
     <div className="space-y-4">
      <div className="grid gap-4">
       <Field label="센터"><select value={form.school_id} onChange={e=>{const s=centerSchools.find(x=>x.id===e.target.value);setForm({...form,school_id:e.target.value,locations:[s?.region==='강서'?'이높플레이스':'2F SQUARE']})}}>{centerSchools.map(s=><option key={s.id} value={s.id}>{centerLabel(s.region)}</option>)}</select></Field>
       <Field label="공개 상태"><select value={form.is_active?'public':'private'} onChange={e=>setForm(current=>({...current,is_active:e.target.value==='public'}))}><option value="public">공개</option><option value="private">비공개</option></select></Field>
       <div><p className="ml-1 text-xs font-bold text-gray-400">세부 위치<RequiredMark/> </p><div className="mt-2 grid gap-1 sm:grid-cols-2 xl:grid-cols-1">{(centerSchools.find(s=>s.id===form.school_id)?.region==='강서'?['이높플레이스']:HAIFN_LOCATIONS).map(location=><label key={location} className={`flex cursor-pointer items-center gap-2 rounded-lg border px-3 py-2 text-xs font-bold transition ${form.locations.includes(location)?'border-gray-200 bg-tossGrey50 text-tossGrey900':'border-transparent bg-white text-gray-600 hover:border-gray-200'}`}><input type="checkbox" checked={form.locations.includes(location)} onChange={()=>setForm(current=>({...current,locations:current.locations.includes(location)?current.locations.filter(item=>item!==location):[...current.locations,location]}))} className="h-4 w-4 accent-haifnRed"/><span>{location}</span></label>)}</div></div>
      </div>
     </div>
    </section>
    <section className="space-y-3 rounded-2xl border border-tossGrey200 bg-white p-4 sm:p-5"><h3 className="text-base font-bold text-tossGrey900">대표 이미지</h3><div className="grid gap-3"><Field label="이미지 주소"><input value={form.image_url} onChange={e=>{setForm({...form,image_url:e.target.value});if(e.target.value)setImageFile(null)}} placeholder="https://"/></Field><label className="block"><span className="ml-1 text-xs font-bold text-gray-400">파일 업로드</span><span className="mt-2 flex min-h-[46px] cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-blue-200 bg-blue-50 px-4 text-sm font-bold text-blue-600 hover:bg-blue-100"><ImagePlus size={17}/>{imageFile?imageFile.name:'이미지 선택'}<input type="file" accept="image/*" className="hidden" onChange={e=>{const file=e.target.files?.[0]||null;setImageFile(file);if(file)setForm(f=>({...f,image_url:''}))}}/></span></label></div>{(coverPreview||form.image_url)&&<ContentImage src={coverPreview||form.image_url} alt="대표 이미지 미리보기" className="max-h-44 w-full rounded-2xl" imageClassName="max-h-44"/>}</section>
</aside></div></form>
   {preview&&<ContentPostModal preview post={{...form,image_url:coverPreview||form.image_url,name:form.name||'게시글 제목',location:form.locations.join(', '),blocks:Array.isArray(form.blocks)?normalizeBlocks(form.blocks):null}} onClose={()=>setPreview(false)}/>}
  </div>;

 return <div className="space-y-6 animate-fade-in-up">
  <AdminPageHeader title="콘텐츠 관리" subtitle="센터의 콘텐츠를 게시글로 작성하고 관리합니다." icon={<Store/>} actions={<button onClick={()=>start()} className="flex items-center gap-2 rounded-xl bg-blue-600 px-5 py-3 text-sm font-bold text-white"><Plus size={17}/>새 콘텐츠 작성</button>}/>
  {visibilityNotice&&<p role={visibilityNotice.error?'alert':'status'} className={`rounded-xl px-4 py-3 text-sm font-semibold ${visibilityNotice.error?'bg-red-50 text-red-700':'bg-blue-50 text-blue-700'}`}>{visibilityNotice.text}</p>}
  <section className="rounded-3xl bg-white p-6 shadow-sm"><header className="mb-6 flex items-center justify-between"><h3 className="text-lg font-black">콘텐츠 게시글</h3><div className="flex rounded-xl bg-gray-100 p-1">{[['ALL','전체'],['강동','하이픈'],['강서','이높플레이스']].map(([v,l])=><button key={v} onClick={()=>setFilter(v)} className={`rounded-lg px-3 py-2 text-xs font-bold ${filter===v?'bg-white text-blue-600 shadow-sm':'text-gray-500'}`}>{l}</button>)}</div></header>
   {visible.length?<div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">{visible.map((row,index)=><article key={row.id} onClick={()=>setSelected(row)} className="group cursor-pointer overflow-hidden rounded-3xl border border-gray-100 bg-white shadow-sm transition hover:shadow-lg">{row.image_url?<img src={row.image_url} alt="" className="aspect-[16/9] w-full object-cover"/>:<div className="flex aspect-[16/9] items-center justify-center bg-blue-50 text-blue-500"><Store size={36}/></div>}<div className="p-5"><div className="mb-3 flex gap-2"><b className="rounded-md bg-blue-50 px-2 py-1 text-[10px] text-blue-600">{centerLabel(row.schools?.region)}</b><label className="ml-auto inline-flex items-center gap-2 text-xs font-semibold text-gray-600" onClick={event=>event.stopPropagation()}><span className="sr-only">{row.name} 공개 상태</span><select value={row.is_active===true?'public':'private'} disabled={visibilityPending!==null} onChange={event=>changeVisibility(row,event.target.value==='public')} className={`rounded-lg border px-2 py-1 text-xs font-bold outline-none focus-visible:ring-2 focus-visible:ring-blue-600 disabled:opacity-50 ${row.is_active===true?'border-blue-200 bg-blue-50 text-blue-800':'border-gray-200 bg-gray-50 text-gray-700'}`}><option value="public">공개</option><option value="private">비공개</option></select>{visibilityPending===row.id&&<span>저장 중…</span>}</label></div><h4 className="text-lg font-extrabold transition group-hover:text-blue-600">{row.name}</h4><p className="mt-2 line-clamp-2 min-h-10 text-sm text-gray-500">{row.short_description}</p><div className="mt-4 flex items-center gap-1 border-t pt-4 text-sm font-semibold text-gray-600"><MapPin size={15}/><span className="mr-auto">{row.location}</span><button type="button" disabled={index===0||reordering} aria-label={`${row.name} 위로 이동`} onClick={e=>{e.stopPropagation();move(row,-1)}} className="rounded-lg p-2 text-gray-400 hover:bg-blue-50 hover:text-blue-600 disabled:opacity-20"><ArrowUp size={15}/></button><button type="button" disabled={index===visible.length-1||reordering} aria-label={`${row.name} 아래로 이동`} onClick={e=>{e.stopPropagation();move(row,1)}} className="rounded-lg p-2 text-gray-400 hover:bg-blue-50 hover:text-blue-600 disabled:opacity-20"><ArrowDown size={15}/></button><button type="button" aria-label={`${row.name} 수정`} onClick={e=>{e.stopPropagation();start(row)}} className="p-2 text-gray-300 hover:text-blue-600"><Pencil size={15}/></button><button type="button" aria-label={`${row.name} 삭제`} onClick={e=>{e.stopPropagation();remove(row)}} className="p-2 text-gray-300 hover:text-red-500"><Trash2 size={15}/></button></div></div></article>)}</div>:<div className="py-24 text-center font-semibold text-gray-400">작성된 콘텐츠 게시글이 없습니다.</div>}
  </section>
  {selected&&<ContentPostModal post={selected} returnScope="admin" onOpenProgram={onOpenProgram} programDetailOpen={programDetailOpen} viewerId={viewerId} restore={restore?.id===String(selected.id)?restore:null} onClose={()=>{clearRestore();setSelected(null)}} onEdit={()=>start(selected)} onDelete={()=>remove(selected)}/>}
 </div>;
}

function Field({label,children}){return <label className="block"><span className="ml-1 text-xs font-bold text-gray-400">{label}</span>{React.cloneElement(children,{className:`mt-2 w-full rounded-xl border border-gray-100 bg-gray-50 p-3 text-sm font-normal text-gray-800 outline-none transition focus:border-blue-500 focus:bg-white ${children.props.className||''}`})}</label>}

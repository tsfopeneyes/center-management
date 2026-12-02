import React,{useEffect,useId,useState} from 'react';
import {ArrowUp,ArrowDown,Plus,Trash2} from 'lucide-react';
import './blockFields.css';
import { confirmApp } from '../../../utils/appDialog';
import ModernEditor from '../ModernEditor';
import {BLOCK_TYPES,CONTENT_TONES,getContentTone,moveItem,newBlock,newCard} from '../../../utils/contentBlocks';
import {fetchContentProgramOptions} from '../../../api/contentBlockPrograms';

const input='haifn-compose-field w-full rounded-lg border border-gray-200 bg-white px-3 py-2 text-sm font-normal';
const button='rounded-lg border border-gray-200 bg-white px-2.5 py-2 text-xs font-bold disabled:opacity-30';
export const RequiredMark=()=> <span aria-hidden="true" className="haifn-required-mark">*</span>;

const Field=({label,value,set,area=false,placeholder,required=false})=><label className="block text-xs font-bold text-gray-700">
 <span className="mb-1 block">{label}{required&&<RequiredMark/>}</span>{area?<textarea required={required} rows={3} className={input} value={value} placeholder={placeholder} onChange={e=>set(e.target.value)}/>:<input required={required} className={input} value={value} placeholder={placeholder} onChange={e=>set(e.target.value)}/>}
</label>;
const Select=({label,value,set,children})=><label className="block text-xs font-bold text-gray-700"><span className="mb-1 block">{label}</span><select className={input} value={value} onChange={e=>set(e.target.value)}>{children}</select></label>;
const Icons=({index,total,onMove,onDelete,label})=><div className="flex shrink-0 gap-1">
 <button type="button" className={button} aria-label={`${label} 위로`} disabled={index===0} onClick={()=>onMove(-1)}><ArrowUp size={15}/></button>
 <button type="button" className={button} aria-label={`${label} 아래로`} disabled={index===total-1} onClick={()=>onMove(1)}><ArrowDown size={15}/></button>
 <button type="button" className={`${button} text-red-600`} aria-label={`${label} 삭제`} onClick={onDelete}><Trash2 size={15}/></button>
</div>;
function InsertBlock({onAdd,disabled}){
 const [open,setOpen]=useState(false);
 return <div className="py-1">
  <button type="button" className="flex w-full items-center justify-center gap-1 rounded-xl border border-dashed border-gray-300 bg-gray-50 py-2 text-xs font-bold text-gray-600 disabled:opacity-30" aria-expanded={open} disabled={disabled} onClick={()=>setOpen(!open)}><Plus size={14}/> 블록 추가</button>
  {open&&<div className="mt-2 flex flex-wrap justify-center gap-2">{Object.entries(BLOCK_TYPES).map(([type,label])=><button key={type} type="button" className={button} onClick={()=>{onAdd(type);setOpen(false)}}>{label}</button>)}</div>}
 </div>;
}
function Upload({onUpload,onChange,cardRatio=false}){
 const [busy,setBusy]=useState(false),[error,setError]=useState('');
 return <label className="block text-xs font-bold text-gray-700"><span className="mb-1 block">{busy?'업로드 중…':'이미지 파일 선택'}{cardRatio&&<span className="haifn-ratio-note">권장 가로 2:1</span>}</span><input type="file" accept="image/*" aria-label="이미지 파일" disabled={busy} className="block max-w-full text-xs" onChange={async e=>{
  const file=e.target.files?.[0];e.target.value='';if(!file)return;setError('');setBusy(true);
  try{const url=await onUpload(file);if(!url)throw Error();onChange(url)}catch{setError('이미지를 올리지 못했어요. 다시 시도해 주세요.')}finally{setBusy(false)}
 }}/>{error&&<span role="alert" className="mt-1 block text-red-700">{error}</span>}</label>;
}
function Tone({value,set}){
 const group=useId(),active=getContentTone(value);
 return <fieldset className="haifn-color-picker">
  <legend className="haifn-color-legend">배경색 <span className="haifn-color-name" aria-hidden="true">{active.name}</span></legend>
  <div className="haifn-color-list">
   {Object.entries(CONTENT_TONES).map(([key,option])=><label key={key} className="haifn-color-choice" title={option.name}>
    <input type="radio" name={group} aria-label={option.name} checked={active===option} onChange={()=>set(key)}/>
    <span className="haifn-color-chip" style={{backgroundColor:option.color}} aria-hidden="true"><span>✓</span></span>
   </label>)}
  </div>
 </fieldset>;
}
const ProgramOptionTitle=({program})=><span className="flex min-w-0 flex-wrap items-center gap-1.5">
 <span className="break-words">{program?.title||'찾을 수 없는 프로그램'}</span>
 {program?.is_private===true&&<span className="rounded-md bg-gray-100 px-1.5 py-0.5 text-[11px] font-semibold text-gray-700">비공개</span>}
</span>;
function Programs({block,update,region}){
 const [data,setData]=useState([]),[search,setSearch]=useState(''),[state,setState]=useState('loading');
 useEffect(()=>{let on=true;fetchContentProgramOptions().then(rows=>{if(on){setData(rows);setState('ready')}}).catch(()=>{if(on)setState('error')});return()=>{on=false}},[]);
 const found=new Map(data.map(p=>[String(p.id),p]));
 const available=data.filter(p=>(!region||!Array.isArray(p.target_regions)||!p.target_regions.length||p.target_regions.includes(region))&&!block.ids.includes(String(p.id))&&String(p.title||'').toLocaleLowerCase().includes(search.trim().toLocaleLowerCase())).slice(0,100);
 return <div className="space-y-2">
  <Field label="프로그램 검색" placeholder="프로그램 이름으로 검색" value={search} set={setSearch}/>
  {state==='ready'&&available.length>0&&<ul className="haifn-program-results" aria-label="검색 결과">{available.map(p=><li key={p.id}>
   <button type="button" className="haifn-program-result" aria-label={p.title+' 연결'} disabled={block.ids.length>=20} onClick={()=>update({ids:[...block.ids,String(p.id)]})}>
    <ProgramOptionTitle program={p}/><span className="haifn-program-link"><Plus size={13} aria-hidden="true"/> 연결</span>
   </button>
  </li>)}</ul>}
  {(state!=='ready'||!available.length)&&<p role="status" className="text-xs text-gray-500">{state==='loading'?'프로그램을 불러오는 중…':state==='error'?'프로그램을 불러오지 못했어요.':'연결할 프로그램이 없어요.'}</p>}
  {block.ids.map((id,i)=><div className="flex items-center justify-between gap-2 border-t py-2 text-xs" key={id}><ProgramOptionTitle program={found.get(id)}/><Icons label="연결 프로그램" index={i} total={block.ids.length} onMove={d=>update({ids:moveItem(block.ids,i,d)})} onDelete={()=>update({ids:block.ids.filter(k=>k!==id)})}/></div>)}
 </div>;
}
function Cards({block,update,onUpload}){
 const setCard=(id,patch)=>update({items:block.items.map(c=>c.id===id?{...c,...patch}:c)});
 return <div className="space-y-3">
  <Select label="나열 방식" value={String(block.columns)} set={v=>update({columns:Number(v)})}><option value="2">자동 (카드 3장은 한 줄)</option><option value="1">한 열</option></Select>
  {block.items.map((c,i)=><fieldset key={c.id} className="space-y-3 rounded-xl border border-gray-200 p-3">
   <legend className="px-1 text-xs font-bold text-gray-500">카드 {i+1}</legend>
   <div className="flex justify-end"><Icons label={`카드 ${i+1}`} index={i} total={block.items.length} onMove={d=>update({items:moveItem(block.items,i,d)})} onDelete={()=>update({items:block.items.filter(x=>x.id!==c.id)})}/></div>
   <div className="grid gap-2 sm:grid-cols-2">
    <Field label="카드 제목" required value={c.title} set={title=>setCard(c.id,{title})}/>
    <Field label="한 줄 소개" value={c.caption} set={caption=>setCard(c.id,{caption})}/>
    <Field label="이미지 주소" value={c.url} set={url=>setCard(c.id,{url})}/>
    <Upload cardRatio onUpload={onUpload} onChange={url=>setCard(c.id,{url})}/>
    <Tone value={c.tone} set={tone=>setCard(c.id,{tone})}/>
   </div>
   <Field label="펼쳐 볼 설명" area value={c.detail} set={detail=>setCard(c.id,{detail})}/>
   <div className="grid gap-2 sm:grid-cols-2"><Field label="연결 주소" value={c.link} set={link=>setCard(c.id,{link})}/><Field label="링크 이름" value={c.linkLabel} set={linkLabel=>setCard(c.id,{linkLabel})}/></div>
  </fieldset>)}
  <button type="button" disabled={block.items.length>=24} className={button} onClick={()=>update({items:[...block.items,newCard()]})}>+ 카드 추가</button>
 </div>;
}
export default function BlockEditor({blocks,onChange,onUpload,region}){
 const patch=(target,delta)=>onChange(xs=>xs.map(b=>b.id===target?{...b,...delta}:b));
 const insert=(index,type)=>onChange(xs=>[...xs.slice(0,index),newBlock(type),...xs.slice(index)]);
 return <section aria-label="콘텐츠 블록" className="space-y-3">
  <h3 className="font-black text-gray-900">콘텐츠 블록</h3>
  <InsertBlock onAdd={type=>insert(0,type)} disabled={blocks.length>=60}/>
  {blocks.map((b,i)=>{
   const update=d=>patch(b.id,d);
   return <React.Fragment key={b.id}>
    <div className="space-y-3 rounded-2xl border border-gray-200 p-3 md:p-4">
     <div className="flex items-center justify-between"><h4 className="text-xs font-extrabold text-gray-700">{i+1}. {BLOCK_TYPES[b.type]}{['text','programs'].includes(b.type)&&<RequiredMark/>}</h4><Icons label={`${i+1}번 블록`} index={i} total={blocks.length} onMove={d=>onChange(xs=>moveItem(xs,i,d))} onDelete={async()=>{if(await confirmApp('이 블록에 작성한 내용이 함께 지워져요.',{title:'블록을 삭제할까요?',confirmText:'삭제',tone:'danger'}))onChange(xs=>xs.filter(x=>x.id!==b.id))}}/></div>
     {['info','cards','programs'].includes(b.type)&&<Field label="블록 제목" required={b.type==='info'} value={b.title} set={title=>update({title})}/>}
     {b.type==='text'&&<ModernEditor content={b.html} onChange={html=>update({html})} onImageUpload={onUpload} placeholder="내용을 입력하세요..."/>}
     {b.type==='image'&&<fieldset><legend className="mb-2 text-xs font-bold text-gray-700">이미지 (주소 또는 파일)<RequiredMark/></legend><div className="grid gap-2 sm:grid-cols-2"><Field label="이미지 주소" value={b.url} set={url=>update({url})}/><Upload onUpload={onUpload} onChange={url=>update({url})}/><Field label="캡션" value={b.caption} set={caption=>update({caption})}/></div></fieldset>}
     {b.type==='info'&&<><Field label="안내 내용" required area value={b.text} set={text=>update({text})}/><Tone value={b.tone} set={tone=>update({tone})}/></>}
     {b.type==='cards'&&<Cards block={b} update={update} onUpload={onUpload}/>}
     {b.type==='divider'&&<hr className="my-2 border-0 border-t border-tossGrey300"/>}
     {b.type==='programs'&&<Programs block={b} update={update} region={region}/>}
    </div>
    <InsertBlock onAdd={type=>insert(i+1,type)} disabled={blocks.length>=60}/>
   </React.Fragment>;
  })}
 </section>;
}

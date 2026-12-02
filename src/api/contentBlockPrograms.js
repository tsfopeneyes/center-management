import {supabase} from '../supabaseClient';
import {fetchAllPages} from '../utils/fetchAllPages';
import {fetchProgramPreviews,mergeProgramPreviews} from './programReadApi';
import {programSessionsApi} from './programSessionsApi';
import {usesDailySessionRsvp} from '../utils/dailyProgramSessions';

const columns='id,title,category,image_url,is_private,is_recruiting,is_challenge,program_date,program_end_date,program_status,target_regions,recruitment_start_at,recruitment_deadline,recruitment_details_ready,guest_properties';
export const visibleProgram=p=>Boolean(p && p.category==='PROGRAM' && p.is_private!==true);
const base=()=>supabase.from('notices').select(columns).eq('category','PROGRAM').or('is_private.is.null,is_private.eq.false').order('id');
 // Editor-only query. Keep the permitted authenticated client and existing RLS;
 // retrieve no body, form details, or application data.
export function fetchContentProgramOptions(){
 return fetchAllPages(()=>supabase.from('notices')
  .select('id,title,category,is_private,target_regions')
  .eq('category','PROGRAM').order('id'));
}
export async function fetchContentPrograms(ids=null){
 if(Array.isArray(ids)&&!ids.length)return [];
 const keys=ids?.map(String);
 const previews=fetchProgramPreviews().catch(()=>[]);
 const full=keys?(async()=>{const {data,error}=await base().in('id',keys);if(error)throw error;return data||[];})():fetchAllPages(base);
 const [rows,safe]=await Promise.all([full,previews]);
 const selected=mergeProgramPreviews(rows,keys?safe.filter(p=>keys.includes(String(p.id))):safe).filter(visibleProgram);
 if(!keys)return selected;
 const recurringIds=selected.filter(usesDailySessionRsvp).map(p=>p.id);
 if(!recurringIds.length)return selected;
 const today=await programSessionsApi.fetchToday(recurringIds).catch(()=>({}));
 return selected.map(p=>usesDailySessionRsvp(p)?{...p,today_session:today?.[p.id]||null}:p);
}

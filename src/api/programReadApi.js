import { supabase } from '../supabaseClient';
import { fetchAllPages } from '../utils/fetchAllPages';
import { challengeMissionsApi } from './challengeMissionsApi';
import { programSessionsApi } from './programSessionsApi';
import { usesDailySessionRsvp } from '../utils/dailyProgramSessions';
import { getRecruitment } from '../utils/programRecruitment';

const missingPreviewView = (error) => ['42P01', 'PGRST205'].includes(error?.code);

// Both paths are direct reads. Never fall back to an elevated RPC or service
// key: the original table enforces body access, the view contains safe fields.
export const fetchProgramPreviews = async () => {
    try {
        return await fetchAllPages(() => supabase.from('program_calendar_previews').select('*').order('id'));
    } catch (error) {
        if (missingPreviewView(error)) return []; // Pre-migration local environments.
        throw error;
    }
};

export const readNoticeWithPreview = async (id, columns = '*') => {
    const { data, error } = await supabase.from('notices').select(columns).eq('id', id).maybeSingle();
    if (error) throw error;
    if (data) {
        if (!data.is_challenge) return data;
        const challenge_missions = await challengeMissionsApi.fetchMissions(data.id, data.challenge_format || 'OFFLINE');
        return { ...data, challenge_missions };
    }
    const preview = await supabase.from('program_calendar_previews').select('*').eq('id', id).maybeSingle();
    if (preview.error && !missingPreviewView(preview.error)) throw preview.error;
    return preview.data || null;
};

export const readProgramForEdit = async (id) => {
    const notice = await readNoticeWithPreview(id);
    if (!notice || notice.is_program_preview || notice.category !== 'PROGRAM') {
        throw new Error('프로그램 편집 정보를 불러올 수 없어요. 관리자 계정과 권한을 확인해 주세요.');
    }
    if (!Number.isInteger(notice.application_form_revision)) {
        throw new Error('프로그램 설정을 불러오지 못했어요. 잠시 후 다시 시도해 주세요.');
    }
    return notice;
};

export async function readLinkedContentProgram(id, viewerId = null) {
    const notice = await readNoticeWithPreview(id);
    if (!notice || notice.category !== 'PROGRAM' || notice.is_private === true
        || notice.is_program_preview || !getRecruitment(notice).canViewDetails) return null;
    if (!usesDailySessionRsvp(notice)) return notice;
    const active = (await programSessionsApi.fetchOpen([notice.id], viewerId))[notice.id] || null;
    return { ...notice, today_session: active, open_sessions: active?.open_sessions || [] };
}

export const mergeProgramPreviews = (notices, previews) => {
    const byId = new Map(previews.map(item => [String(item.id), item]));
    // Full authorized rows always win. A preview stays marked until the server
    // actually releases the full row, even if the device clock runs fast.
    notices.forEach(item => byId.set(String(item.id), item));
    return [...byId.values()];
};

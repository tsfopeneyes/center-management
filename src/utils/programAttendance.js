import { supabase } from '../supabaseClient';
import { getKSTDateString } from './dateUtils';
export const getProgramsScheduledForDate = (programs, dateString) => (programs || []).filter(program => {
    if (!program?.program_date || !dateString) return false;
    return String(program.program_date).slice(0, 10) === dateString;
});

/**
 * Marks every JOIN response for a program scheduled today as attended.
 * The operation is idempotent, so it is safe to call again when a QR scan
 * reconciles an existing check-in instead of creating a second visit log.
 */
export const markTodayProgramAttendance = async (userId, now = new Date()) => {
    if (!userId) return { matchedNoticeIds: [], programs: [] };

    const kstToday = getKSTDateString(now);
    const { data: programs, error: programsError } = await supabase
        .from('notices')
        .select('id, title, program_date')
        .eq('category', 'PROGRAM');
    if (programsError) throw programsError;

    const todayPrograms = getProgramsScheduledForDate(programs, kstToday);
    if (todayPrograms.length === 0) return { matchedNoticeIds: [], programs: [] };

    const programIds = todayPrograms.map(program => program.id);
    // Cross-profile guest matches are handled by the verified kiosk flow.
    const { data: responses, error: responsesError } = await supabase
        .from('notice_responses')
        .select('id, notice_id, user_id')
        .eq('user_id', userId)
        .in('notice_id', programIds)
        .eq('status', 'JOIN');
    if (responsesError) throw responsesError;

    // If duplicate responses exist for the same profile and program,
    // do not guess which response is genuine. An administrator can reconcile
    // that exceptional duplicate explicitly.
    const unambiguousResponses = (responses || []).filter(response =>
        responses.filter(candidate => candidate.notice_id === response.notice_id).length === 1
    );
    const matchedNoticeIds = [...new Set(unambiguousResponses.map(response => response.notice_id))];
    if (matchedNoticeIds.length === 0) return { matchedNoticeIds: [], programs: [] };

    const responseIds = unambiguousResponses.map(response => response.id);
    const { error: attendanceError } = await supabase
        .from('notice_responses')
        .update({ is_attended: true })
        .in('id', responseIds)
        .eq('status', 'JOIN');
    if (attendanceError) throw attendanceError;

    return {
        matchedNoticeIds,
        programs: todayPrograms.filter(program => matchedNoticeIds.includes(program.id)),
    };
};

import { formatDailySessionSchedule, usesDailySessionRsvp } from './dailyProgramSessions.js';
import { formatProgramSchedule } from './dateUtils.js';
export const SESSION_PREPARING_LABEL = '신청 회차 준비 중';
const weekdays = ['일', '월', '화', '수', '목', '금', '토'];
const challengeDay = value => {
    if (!value) return '';
    const date = new Date(String(value).slice(0,10) + 'T00:00:00Z');
    if (Number.isNaN(date.getTime())) return '';
    return (date.getUTCMonth() + 1) + '/' + date.getUTCDate() + '(' + weekdays[date.getUTCDay()] + ')';
};
export function formatProgramDetailSchedule(notice, activeSession, fallbackDuration) {
    if (usesDailySessionRsvp(notice)) return formatDailySessionSchedule(activeSession) || SESSION_PREPARING_LABEL;
    if (notice.is_challenge && notice.challenge_format === 'ONLINE') {
        const start = challengeDay(notice.program_start_date || notice.program_date);
        const end = challengeDay(notice.program_end_date);
        return start && end && start !== end ? start + ' ~ ' + end : start || end || '일정 미정';
    }
    return formatProgramSchedule(notice.program_date, notice.program_duration || fallbackDuration,
        notice.is_recruiting, notice.program_days, notice.program_start_date, notice.program_end_date);
}

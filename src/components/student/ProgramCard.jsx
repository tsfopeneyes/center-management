import React from 'react';
import { stripHtml } from '../../utils/textUtils';
import { parseISO, isWithinInterval, startOfDay, endOfDay } from 'date-fns';
import { MapPin, Calendar, Clock, ChevronRight, Users } from 'lucide-react';
import { parseDurationToMinutes, formatKoreanTimeRange } from '../../utils/dateUtils';
import { getRecruitment, getRecruitmentStart, formatRecruitmentStart } from '../../utils/programRecruitment';
import { useCurrentTime } from '../../hooks/useCurrentTime';
import RecruitmentBadge from './components/RecruitmentBadge';
import ContentImage from '../common/ContentImage';
import { usesDailySessionRsvp, isRecurringProgram, formatDailySessionSchedule } from '../../utils/dailyProgramSessions';

const ProgramCard = ({ program, onClick, compact = false, tourTarget, tourLabel }) => {
    const now = useCurrentTime();
    const recruitment = getRecruitment(program, now);
    // Card metadata is public before recruitment; body/form access stays gated.
    const thumb = program.image_url || program.images?.[0] || null;
    const description = program.short_description;
    const isScheduled = recruitment.status === 'SCHEDULED';
    const scheduledLabel = isScheduled ? formatRecruitmentStart(getRecruitmentStart(program), '모집 예정') : '';
    const isDailySessionProgram = usesDailySessionRsvp(program);
    const actionButtonClass = `w-full px-2 font-bold leading-relaxed transition-colors border border-transparent shadow-toss-subtle ${compact ? 'py-2 rounded-toss-md text-xs' : 'py-3.5 rounded-toss-xl text-sm'}`;

    // Check for "Closing Soon" (within 24 hours of recruitment_deadline)
    const isClosingSoon = (() => {
        if (!program.recruitment_deadline || !program.is_recruiting) return false;
        const deadline = parseISO(program.recruitment_deadline);
        const now = new Date();
        const diff = deadline - now;
        const oneDay = 24 * 60 * 60 * 1000;
        return diff > 0 && diff < oneDay;
    })();

    const formatDate = (dateString) => {
        if (!dateString) return '일정 미정';
        const date = new Date(dateString);
        
        const month = date.getMonth() + 1;
        const day = date.getDate();
        const days = ['일', '월', '화', '수', '목', '금', '토'];
        const dayOfWeek = days[date.getDay()];
        
        let hours = date.getHours();
        const minutes = date.getMinutes();
        const ampm = hours >= 12 ? '오후' : '오전';
        
        hours = hours % 12;
        hours = hours ? hours : 12;
        
        const minuteStr = minutes > 0 ? ` ${minutes}분` : '';
        return `${month}/${day}(${dayOfWeek}) ${ampm} ${hours}시${minuteStr}`;
    };

    const formatDateOnly = (dateString) => {
        if (!dateString) return '';
        const date = new Date(`${String(dateString).slice(0, 10)}T00:00:00+09:00`);
        if (isNaN(date.getTime())) return '';
        const days = ['일', '월', '화', '수', '목', '금', '토'];
        return `${date.getMonth() + 1}/${date.getDate()}(${days[date.getDay()]})`;
    };

    const formatCardSchedule = () => {
        if (isDailySessionProgram && program.open_sessions?.length) {
            return program.open_sessions
                .map(session => formatDailySessionSchedule(session))
                .filter(Boolean)
                .join(' · ');
        }
        if (!program.is_challenge && isRecurringProgram(program)) {
            const start = formatDateOnly(program.program_start_date);
            const end = formatDateOnly(program.program_end_date);
            const range = start && end && start !== end ? `${start} ~ ${end}` : (start || end);
            const weekdays = formatProgramDays(program.program_days);
            return [range, weekdays && `매주 ${weekdays}`].filter(Boolean).join(' · ') || '일정 미정';
        }
        if (!program.is_challenge) return formatDate(program.program_date);
        const start = formatDateOnly(program.program_start_date || program.program_date);
        const end = formatDateOnly(program.program_end_date);
        if (start && end && start !== end) return `${start} ~ ${end}`;
        if (program.challenge_format !== 'ONLINE' && program.program_date) {
            return formatDate(program.program_date);
        }
        return start || end || '일정 미정';
    };

    const formatProgramDays = (daysArray) => {
        if (!Array.isArray(daysArray)) return '';
        const labels = ['일', '월', '화', '수', '목', '금', '토'];
        const sortedDays = [...new Set(daysArray.map(String).filter(day => /^[0-6]$/.test(day)))].sort();
        return sortedDays.map(day => labels[day]).join(', ');
    };



    const pastReference = program.is_challenge
        ? (program.program_end_date || program.program_start_date || program.program_date)
        : (isRecurringProgram(program) ? program.program_end_date : program.program_date);
    const isPast = pastReference && new Date(pastReference) < startOfDay(new Date());

    const statusBadges = (
        <div className={`flex flex-wrap items-start gap-2 ${thumb ? 'flex-col' : ''}`}>
            <RecruitmentBadge program={program} now={now} />

            {recruitment.canViewDetails && program.is_leader_only && (
                <div className={`flex items-center bg-tossCaution text-tossGrey800 font-bold shadow-toss-subtle border border-tossCaution/20 w-fit ${compact ? 'gap-1 px-2 py-0.5 rounded-toss-md text-[10px]' : 'gap-1.5 px-2.5 py-1 rounded-toss-md text-[11px]'}`}>
                    <svg xmlns="http://www.w3.org/2000/svg" width={compact ? "10" : "12"} height={compact ? "10" : "12"} viewBox="0 0 24 24" fill="currentColor" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="lucide lucide-star"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2" /></svg>
                    리더전용
                </div>
            )}
        </div>
    );

    return (
        <div
            data-tour={tourTarget}
            data-tour-label={tourLabel}
            onClick={isScheduled ? undefined : () => onClick(program)}
            className={`group h-full bg-white overflow-hidden shadow-toss-standard transition-all duration-300 flex border border-[#E7D8C4] ${compact ? 'min-h-[176px] flex-row rounded-2xl' : 'flex-col rounded-toss-xl'} ${isScheduled ? 'cursor-default' : 'hover:shadow-toss-elevated active:scale-[0.98] cursor-pointer'}`}
        >
            {/* Thumbnail Section */}
            {thumb && (
                <div className={`relative overflow-hidden bg-tossGrey50 ${compact ? 'w-[34%] min-w-[112px] shrink-0 border-r border-[#E7D8C4]' : 'aspect-square border-b border-tossGrey100/50 rounded-t-toss-xl'}`}>
                    <ContentImage src={thumb} alt={program.title} fit="cover" className="absolute inset-0 h-full w-full" imageClassName="h-full" />
                    <div className={`absolute ${compact ? 'left-2.5 top-2.5' : 'left-4 top-4'}`}>
                        {statusBadges}
                    </div>
                </div>
            )}

            {/* Content Section */}
            <div className={compact ? "min-w-0 p-4 flex flex-col flex-1" : "p-6 pb-4"}>
                {!thumb && <div className={compact ? 'mb-3' : 'mb-4'}>{statusBadges}</div>}
                <div className={`flex flex-wrap items-center gap-x-2 gap-y-1.5 ${compact ? (description ? 'mb-1' : 'mb-3') : (description ? 'mb-2' : 'mb-4')}`}>
                    <h3 className={`min-w-0 font-bold text-tossGrey900 line-clamp-2 ${compact ? 'text-sm leading-snug' : 'text-xl leading-tight'}`}>
                        {program.title}
                    </h3>
                    {recruitment.canApply && isClosingSoon && !isPast && (
                        <span className={`inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full bg-orange-100 text-orange-800 font-bold ${compact ? 'px-2 py-1 text-[10px]' : 'px-2.5 py-1 text-xs'}`}>
                            <Clock size={compact ? 12 : 14} strokeWidth={2.5} aria-hidden="true" />
                            마감 임박
                        </span>
                    )}
                </div>
                {description && (
                    <p className={`text-tossGrey600 font-medium break-keep whitespace-normal ${compact ? 'text-[11px] mb-3 leading-snug' : 'text-[15px] mb-6 leading-relaxed'}`}>
                        {description}
                    </p>
                )}

                <div className={compact ? "space-y-1.5 mb-3 flex-1" : "space-y-3 mb-6"}>
                    {program.is_recruiting === false ? (
                        <>
                            <div className={`flex items-center text-tossGrey400 ${compact ? 'gap-2' : 'gap-3'}`}>
                                <Calendar size={compact ? 14 : 18} className="shrink-0 text-tossGrey400" />
                                <span className={`font-bold text-[#CF3A27] ${compact ? 'text-[11px]' : 'text-sm'}`}>
                                    {(() => {
                                        const start = isDailySessionProgram ? program.today_session?.starts_at : (program.program_start_date || program.program_date);
                                        const end = isDailySessionProgram ? null : program.program_end_date;
                                        
                                        if (start && end && start !== end) {
                                            const s = new Date(start);
                                            const e = new Date(end);
                                            if (!isNaN(s.getTime()) && !isNaN(e.getTime())) {
                                                const range = `${s.getMonth() + 1}/${s.getDate()} ~ ${e.getMonth() + 1}/${e.getDate()}`;
                                                const weekdays = formatProgramDays(program.program_days);
                                                return weekdays ? `${range} · 매주 ${weekdays}` : range;
                                            }
                                        }
                                        
                                        if (start) {
                                            const d = new Date(start);
                                            if (!isNaN(d.getTime())) {
                                                const days = ['일', '월', '화', '수', '목', '금', '토'];
                                                const dateLabel = `${d.getMonth() + 1}/${d.getDate()}(${days[d.getDay()]})`;
                                                return isDailySessionProgram
                                                    ? `${dateLabel} ${formatKoreanTimeRange(start, program.program_duration)}`
                                                    : dateLabel;
                                            }
                                        }
                                        const weekdays = formatProgramDays(program.program_days);
                                        return weekdays ? `매주 ${weekdays}` : '일정 미정';
                                    })()}
                                </span>
                            </div>
                            {!isDailySessionProgram && !(program.is_challenge && program.challenge_format === 'ONLINE') && (
                                <div className={`flex items-center text-tossGrey400 ${compact ? 'gap-2 mt-1' : 'gap-3'}`}>
                                    <Clock size={compact ? 14 : 18} className="shrink-0 text-tossGrey400" />
                                    <span className={`font-medium text-tossGrey700 ${compact ? 'text-[11px] line-clamp-1' : 'text-sm'}`}>
                                        {formatKoreanTimeRange(program.program_date || program.program_start_date, program.program_duration)}
                                    </span>
                                </div>
                            )}
                        </>
                    ) : (
                        <>
                            <div className={`flex items-center text-tossGrey400 ${compact ? 'gap-2' : 'gap-3'}`}>
                                <Calendar size={compact ? 14 : 18} className="shrink-0 text-tossGrey400" />
                                <span className={`font-medium text-tossGrey700 ${compact ? 'text-[11px] line-clamp-1' : 'text-sm'}`}>{formatCardSchedule()}</span>
                            </div>
                            {recruitment.canViewDetails && program.program_duration && !compact && (
                                <div className={`flex items-center text-tossGrey400 ${compact ? 'gap-2 mt-1' : 'gap-3'}`}>
                                    <Clock size={compact ? 14 : 18} className="shrink-0 text-tossGrey400" />
                                    <span className={`font-medium text-tossGrey700 ${compact ? 'text-[11px] line-clamp-1' : 'text-sm'}`}>소요시간: {program.program_duration}</span>
                                </div>
                            )}
                        </>
                    )}
                    {program.program_location && (
                        <div className={`flex items-center text-tossGrey400 ${compact ? 'gap-2 mt-1' : 'gap-3'}`}>
                            <MapPin size={compact ? 14 : 18} className="shrink-0 text-tossGrey400" />
                            <span className={`font-medium text-tossGrey700 ${compact ? 'text-[11px] line-clamp-1' : 'text-sm'}`}>{program.program_location}</span>
                        </div>
                    )}
                    {(program.is_recruiting && (recruitment.canViewDetails || program.max_capacity != null) || program.today_session?.status === 'OPEN') && (
                        <div className={`flex items-center text-tossGrey400 ${compact ? 'gap-2 mt-1' : 'gap-3'}`}>
                            <Users size={compact ? 14 : 18} className="shrink-0 text-tossGrey400" />
                            <span className={`font-medium text-tossGrey700 ${compact ? 'text-[11px] line-clamp-1' : 'text-sm'}`}>
                                정원: <span className="font-bold text-[#CF3A27]">{(program.today_session?.capacity ?? program.max_capacity) > 0 ? `${program.today_session?.capacity ?? program.max_capacity}명` : '제한 없음'}</span>
                            </span>
                        </div>
                    )}
                </div>

                {isDailySessionProgram ? (
                    <button className={`${actionButtonClass} mt-auto ${program.responseStatus === 'JOIN' ? 'bg-tossGrey100 text-tossGrey600 shadow-none' : program.responseStatus === 'WAITLIST' ? 'bg-amber-100 text-amber-700 shadow-none' : 'bg-[#CF3A27] text-white'}`}>
                        {program.responseStatus === 'JOIN' ? '신청 완료' : program.responseStatus === 'WAITLIST' ? '대기 중' : '신청하기'}
                    </button>
                ) : !program.is_recruiting ? (
                    <button className={`${actionButtonClass} mt-auto bg-tossSuccess/10 text-tossSuccess pointer-events-none shadow-none`}>
                        신청 없이 참여할 수 있어요!
                    </button>
                ) : (
                    <div className="flex items-stretch mt-auto">
                    <button
                        type="button"
                        onClick={isScheduled ? (event) => {
                            event.stopPropagation();
                            const capacity = program.max_capacity > 0 ? `${program.max_capacity}명` : '제한 없음';
                            window.dispatchEvent(new CustomEvent('app-alert', {
                                detail: {
                                    title: program.title || '프로그램',
                                    message: `일시: ${formatCardSchedule()}\n장소: ${program.program_location || '장소 미정'}\n정원: ${capacity}`,
                                    highlight: scheduledLabel
                                }
                            }));
                        } : undefined}
                        className={`${actionButtonClass} min-w-0 px-2 active:scale-95 ${isScheduled || (recruitment.canViewDetails && !recruitment.canApply) ? 'bg-[#CF3A27] text-white hover:bg-[#B83222] cursor-pointer' : program.responseStatus === 'JOIN' ? 'bg-tossGrey100 text-tossGrey500 pointer-events-none shadow-none' : (program.responseStatus === 'WAITLIST' ? 'bg-tossWarning/10 text-[#fe9800] pointer-events-none shadow-none' : 'bg-[#CF3A27] text-white hover:bg-[#B83222]')}`}
                    >
                        {isScheduled ? '모집 예정' : !recruitment.canViewDetails ? recruitment.message : !recruitment.canApply ? '상세 보기' : program.responseStatus === 'JOIN' ? '신청 완료' : (program.responseStatus === 'WAITLIST' ? '대기명단' : '신청하기')}
                    </button>
                    </div>
                )}
            </div>
        </div>
    );
};

// Recruitment dates, readiness and details may change while this card is open.
export default React.memo(ProgramCard);

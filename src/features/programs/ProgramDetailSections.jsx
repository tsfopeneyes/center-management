import React from 'react';
import { User } from 'lucide-react';
import { formatDailySessionSchedule } from '../../utils/dailyProgramSessions';
import { extractUrls } from '../../utils/textUtils';
import UserAvatar from '../../components/common/UserAvatar';
import LinkPreview from '../../components/common/LinkPreview';
import BalancedProgramHostRows from '../../components/common/BalancedProgramHostRows';

// Presentation only. The page and modal own data access, viewer permissions, and actions.
export function ProgramDetailTitle({ title, summary, accessory }) {
    return <div className="mb-4 flex items-start justify-between gap-3" data-program-detail-section="title">
        <div className="min-w-0 flex-1">
            <h1 className="text-2xl font-bold leading-tight text-tossGrey900">{title}</h1>
            {summary?.trim() && <p className="mt-2 whitespace-pre-wrap break-words text-sm font-medium leading-6 text-tossGrey600">{summary.trim()}</p>}
        </div>
        {accessory}
    </div>;
}

export function ProgramDetailSchedule({ formattedSchedule, location, capacityText, isOnlineChallenge, sessions = [], activeSession, onSelectSession }) {
    return (<div className="bg-tossGrey50 rounded-toss-xl p-5 space-y-4 mb-6" data-program-detail-section="schedule">
        {sessions.length > 1 && onSelectSession && (
            <div className="grid grid-cols-2 gap-2.5 border-b border-tossGrey200 pb-4">
                {sessions.map(session => {
                    const selected = activeSession?.id === session.id;
                    return (
                        <button
                            key={session.id}
                            type="button" aria-pressed={selected}
                            onClick={() => onSelectSession(session.id)}
                            className={`min-h-14 rounded-2xl border-2 px-3 py-2.5 text-sm font-black leading-snug shadow-sm transition active:scale-[0.98] ${selected
                                ? 'border-[#CF3A27] bg-[#CF3A27] text-white shadow-[#F4DDD4]'
                                : 'border-tossGrey200 bg-white text-tossGrey700 hover:border-[#CF3A27]/40 hover:bg-[#FBF3E7]'}`}
                        >
                            {formatDailySessionSchedule(session)}
                        </button>
                    );
                })}
            </div>
        )}
        <div className="flex text-sm leading-relaxed">
            <span className="w-16 text-tossGrey500 font-semibold shrink-0">일정</span>
            <span className="font-extrabold text-[#CF3A27]">{formattedSchedule}</span>
        </div>
        {!isOnlineChallenge && <div className="flex text-sm leading-relaxed">
            <span className="w-16 text-tossGrey500 font-semibold shrink-0">장소</span>
            <span className="text-tossGrey900 font-extrabold">{location || '미정'}</span>
        </div>}
        <div className="flex text-sm leading-relaxed">
            <span className="w-16 text-tossGrey500 font-semibold shrink-0">인원</span>
            <span className="text-tossGrey900 font-extrabold">
                {capacityText}
            </span>
        </div>
    </div>);
}

export function ProgramDetailHosts({ hostUsers, daily = false, challenge = false, sectionRef, scrollOffset = 'scroll-mt-20' }) {
    if (!hostUsers.length) return null;
    if (daily) return (<section className="mb-7" data-program-detail-section="hosts">
        <div className="mb-3 flex items-center gap-2">
            <div className="h-[14px] w-[3px] rounded-full bg-[#CF3A27]" />
            <h3 className="text-[15px] font-extrabold leading-none text-tossGrey900">프로그램 호스트</h3>
        </div>
        <div className="grid grid-cols-1 gap-3">
            {hostUsers.map(host => (
                <div key={host.id} className="flex w-full items-center gap-3.5 rounded-2xl border border-[#E7D8C4] bg-[#FBF3E7] p-4">
                    <div className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-full bg-white text-[#CF3A27] shadow-sm">
                        {host.profile_image_url ? <img src={host.profile_image_url} alt="" className="h-full w-full object-cover" /> : <User size={21}/>}
                    </div>
                    <div className="min-w-0">
                        <p className="truncate text-base font-black text-slate-900">{host.name}</p>
                        <p className="mt-1 line-clamp-2 text-sm font-semibold leading-relaxed text-slate-600">{host.one_liner || host.school || '이번 회차를 함께 진행해요.'}</p>
                    </div>
                </div>
            ))}
        </div>
    </section>);
    return (<div ref={sectionRef} data-program-detail-section="hosts" className={`${challenge ? 'mt-10' : ''} mb-6 ${scrollOffset} flex flex-col gap-3`}>
        {/* Hosts with one-liners: rendered individually */}
        {hostUsers.filter(h => h.one_liner && h.one_liner.trim() !== '').map(host => (
            <div key={host.id} className="flex items-center gap-3.5 bg-tossGrey50/85 border border-tossGrey100/40 rounded-toss-xl p-4 shadow-toss-subtle">
                <UserAvatar user={host} size="w-12 h-12" />
                <div className="flex flex-col min-w-0">
                    <span className="font-extrabold text-tossGrey900 text-sm leading-snug">{host.name}</span>
                    <span className="text-xs text-tossGrey600 font-semibold mt-1 break-keep leading-relaxed">{host.one_liner}</span>
                </div>
            </div>
        ))}
        
        <BalancedProgramHostRows
            hosts={hostUsers.filter(h => !h.one_liner || h.one_liner.trim() === '')}
            className="bg-tossGrey50/85 border border-tossGrey100/40 rounded-toss-xl shadow-toss-subtle"
            nameClassName="text-tossGrey900"
            renderAvatar={(host, size) => <UserAvatar user={host} size={size} textSize="text-xs" />}
        />
    </div>);
}

export function ProgramDetailSessionFields({ fields }) {
    if (!fields.length) return null;
    const todaySessionRows = Array.from({ length: Math.ceil(fields.length / 2) }, (_, index) => fields.slice(index * 2, index * 2 + 2));
    const getSessionFieldWeight = field => Math.max(12, Math.min(30, Array.from(field?.value || '').length + (Array.from(field?.label || '').length * .25)));
    const getSessionFieldMinWidth = field => Math.min(210, Math.max(164, (Array.from(field?.label || '').length * 10) + 48));
    return (<section className="mb-8" data-program-detail-section="session">
        <div className="flex items-center gap-2 mb-4">
            <div className="h-[14px] w-[3px] rounded-full bg-[#CF3A27]"></div>
            <h3 className="font-extrabold text-[15px] leading-none text-tossGrey900">오늘의 내용</h3>
        </div>
        <div className="space-y-3 border-b border-tossGrey100 pb-6">
            {todaySessionRows.map((row, rowIndex) => (
                <div key={rowIndex} className="flex w-full flex-wrap gap-3">
                    {row.map(field => (
                        <div
                            key={field.id}
                            className="min-w-0 rounded-toss-xl border border-[#f1ece3] bg-[#faf8f2] px-4 py-4 shadow-sm"
                            style={{
                                flexBasis: 0,
                                flexGrow: row.length === 1 ? 1 : getSessionFieldWeight(field),
                                minWidth: row.length === 1 ? '100%' : `${getSessionFieldMinWidth(field)}px`
                            }}
                        >
                            <p className="whitespace-nowrap text-[13px] font-extrabold leading-none text-[#e83b2f]">
                                {field.label}
                            </p>
                            <p
                                className="mt-4 whitespace-pre-wrap break-words text-center text-[17px] font-extrabold leading-snug tracking-[-0.025em] text-tossGrey900"
                                title={field.value}
                            >
                                {field.value}
                            </p>
                        </div>
                    ))}
                </div>
            ))}
        </div>
    </section>);
}

export function ProgramDetailIntro({ html, source, sectionRef, hasTabs, compact, scrollOffset = 'scroll-mt-20' }) {
    return <section ref={sectionRef} className={scrollOffset} data-program-detail-section="intro">
        <div className={`mb-4 flex items-center gap-2 ${hasTabs ? 'mt-4' : 'mt-8'}`}>
            <span className="h-[14px] w-[3px] rounded-full bg-[#CF3A27]" aria-hidden="true" />
            <h3 className="text-[15px] font-extrabold leading-none text-tossGrey900">소개</h3>
        </div>
        <div className={`prose max-w-none overflow-hidden text-tossGrey850 leading-snug prose-p:leading-snug prose-headings:leading-snug prose-li:leading-snug prose-p:my-1.5 ${compact ? 'mb-0' : 'mb-2'}`}>
            <div dangerouslySetInnerHTML={{ __html: html }} />
            {extractUrls(source).map((url, i) => <LinkPreview key={i} url={url} />)}
        </div>
    </section>;
}

export function ProgramDetailMissionSection({ children, sectionRef, tour, className = 'scroll-mt-20' }) {
    return <section ref={sectionRef} data-tour={tour} data-program-detail-section="missions" className={`mt-8 border-t border-tossGrey100 pt-8 ${className}`}>
        <div className="mb-4 flex items-center gap-2">
            <span className="h-[14px] w-[3px] rounded-full bg-[#CF3A27]" aria-hidden="true" />
            <h3 className="text-[15px] font-extrabold leading-none text-tossGrey900">미션 목록</h3>
        </div>
        {children}
    </section>;
}

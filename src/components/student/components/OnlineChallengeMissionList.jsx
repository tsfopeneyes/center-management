import React, { useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Sparkles, X } from 'lucide-react';
import useModalClose from '../../../hooks/useModalClose';
import { parseMissionDescription } from '../../../utils/missionDescriptionFormat';

const COMPACT_MISSION_COUNT = 6;
const missionNumber = index => String(index + 1).padStart(2, '0');
const focusStyle = 'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#CF3A27]';

function MissionDescription({ value, title, className = '' }) {
    return <div className={`space-y-3 whitespace-pre-wrap break-words ${className}`}>
        {parseMissionDescription(value, title).map((section, index) => {
            if (section.kind === 'heading') return <p key={index}><strong className="font-extrabold text-tossGrey900">{section.text}</strong></p>;
            if (section.kind === 'quote') return <blockquote key={index}>{section.text}</blockquote>;
            if (section.kind === 'list') return <ul key={index} className="list-disc space-y-1.5 pl-5">
                {section.items.map((item, itemIndex) => <li key={itemIndex}>{item}</li>)}
            </ul>;
            return <p key={index}>{section.text}</p>;
        })}
    </div>;
}

function MissionDetails({ mission, onClose, trigger }) {
    const titleId = useId();
    const closeRef = useRef(null);
    const bodyRef = useRef(null);
    useModalClose(true, onClose, { priority: 110 });

    useEffect(() => {
        closeRef.current?.focus({ preventScroll: true });
        return () => { if (trigger.isConnected) trigger.focus({ preventScroll: true }); };
    }, [trigger]);

    return createPortal(
        <div className="fixed inset-0 z-[300] flex items-center justify-center bg-black/50 p-4" onClick={event => {
            event.stopPropagation();
            if (event.target === event.currentTarget) onClose();
        }}>
            <section role="dialog" aria-modal="true" aria-labelledby={titleId}
                className="flex max-h-[80vh] w-full max-w-sm flex-col rounded-2xl bg-white shadow-xl" onKeyDown={event => {
                    if (event.key !== 'Tab') return;
                    event.preventDefault();
                    (document.activeElement === closeRef.current ? bodyRef.current : closeRef.current)?.focus();
                }}>
                <header className="flex items-start justify-between gap-3 border-b border-[#E7D8C4] px-5 pb-3 pt-4">
                    <h4 id={titleId} className="min-w-0 self-center break-words text-lg font-black text-tossGrey900">{mission.title}</h4>
                    <button ref={closeRef} type="button" onClick={onClose} aria-label="미션 설명 닫기"
                        className={`grid h-11 w-11 shrink-0 place-items-center rounded-xl text-tossGrey700 hover:bg-tossGrey100 ${focusStyle}`}>
                        <X size={19} aria-hidden="true" />
                    </button>
                </header>
                <div ref={bodyRef} tabIndex={0} aria-label="미션 설명"
                    className="min-h-0 overflow-y-auto overscroll-contain px-5 py-4 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[#CF3A27]">
                    <MissionDescription value={mission.description?.trim() || '등록된 미션 설명이 없습니다.'} title={mission.title} className="text-sm leading-relaxed text-tossGrey700" />
                </div>
            </section>
        </div>, document.body,
    );
}

export default function OnlineChallengeMissionList({ missions = [], plain = false }) {
    const [selection, setSelection] = useState(null);

    if (missions.length >= COMPACT_MISSION_COUNT) {
        const selected = selection && missions.find(mission => mission.id === selection.id);
        return (
            <>
                <ul className="grid grid-cols-4 gap-1.5 sm:gap-2.5">
                    {missions.map((mission, index) => (
                        <li key={mission.id} className="min-w-0">
                            <button type="button" aria-haspopup="dialog" onClick={event => setSelection({ id: mission.id, trigger: event.currentTarget })}
                                className={`relative flex h-full min-h-[76px] w-full flex-col gap-1.5 overflow-hidden rounded-[14px] border border-[#E7D8C4] bg-[#FFFDF9] px-1.5 py-2 text-left transition-colors hover:border-[#CF3A27]/60 hover:bg-[#FBF3E7] sm:px-3 ${focusStyle}`}>
                                <span className="relative z-[1] flex w-full items-center justify-between gap-0.5">
                                    <span className="grid h-6 w-6 shrink-0 place-items-center rounded-lg bg-[#CF3A27] text-white sm:h-7 sm:w-7">
                                        <Sparkles size={13} aria-hidden="true" />
                                    </span>
                                    <span className="text-[10px] font-black leading-none tracking-wide text-[#CF3A27] sm:text-[11px]">
                                        <span className="sr-only">미션 </span>{missionNumber(index)}
                                    </span>
                                </span>
                                <span className="relative z-[1] w-full break-words text-[11px] font-black leading-tight tracking-[-0.02em] text-tossGrey900 sm:text-[13px]">{mission.title}</span>
                                <span aria-hidden="true" className="pointer-events-none absolute -bottom-3 -right-0.5 text-[48px] font-black leading-none text-[#CF3A27] opacity-[0.055]">{index + 1}</span>
                            </button>
                        </li>
                    ))}
                </ul>
                {selected && <MissionDetails mission={selected} trigger={selection.trigger} onClose={() => setSelection(null)} />}
            </>
        );
    }

    return (
        <div className="space-y-3">
            {missions.map((mission, index) => plain ? (
                <div key={mission.id} className="rounded-2xl bg-gray-50 px-5 py-5 transition-colors hover:bg-gray-100">
                    <h4 className="text-[15px] font-extrabold tracking-[-0.01em] text-gray-900">{mission.title}</h4>
                    {mission.description && <MissionDescription value={mission.description} title={mission.title} className="mt-2 text-[13px] font-medium leading-5 text-gray-600" />}
                </div>
            ) : (
                <div key={mission.id} className="relative overflow-hidden rounded-[22px] border border-[#E7D8C4] bg-[#FFFDF9] p-5 shadow-[0_8px_24px_rgba(15,23,42,0.035)] transition-all hover:-translate-y-0.5 hover:shadow-[0_12px_30px_rgba(15,23,42,0.07)]">
                    <div className="relative z-[1] flex items-start gap-4">
                        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#CF3A27] text-white shadow-lg shadow-[#F4DDD4]"><Sparkles size={18} /></span>
                        <div className="min-w-0 flex-1 pt-0.5">
                            <p className="text-[10px] font-black uppercase tracking-[0.14em] text-[#CF3A27]">Mission {missionNumber(index)}</p>
                            <h4 className="mt-1.5 text-[16px] font-black tracking-[-0.02em] text-tossGrey900">{mission.title}</h4>
                            {mission.description && <MissionDescription value={mission.description} title={mission.title} className="mt-2 text-[13px] font-medium leading-5 text-tossGrey600" />}
                        </div>
                    </div>
                    <span aria-hidden="true" className="pointer-events-none absolute -bottom-5 -right-2 text-[72px] font-black leading-none text-[#CF3A27] opacity-[0.045]">{index + 1}</span>
                </div>
            ))}
        </div>
    );
}

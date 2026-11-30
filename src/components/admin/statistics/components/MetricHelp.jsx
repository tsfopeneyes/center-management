import React, { useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Info } from 'lucide-react';

export const VISIT_METRIC_HELP = Object.freeze({
    visitors: '선택한 기간과 공간을 1회 이상 방문한 사람 수. 같은 사람이 여러 번 오거나 여러 공간을 이용해도 전체에서는 1명으로 셉니다. 게스트는 포함하고 운영진은 제외합니다.',
    visits: '체크인을 기준으로 방문 1회를 셉니다. 체크아웃이 없어도 포함하며, 나갔다가 다시 체크인하면 별도 방문으로 셉니다. 한 방문 중 공간을 옮겨도 전체 방문 횟수는 늘지 않습니다.',
    duration: '체크인·이동부터 다음 이동·체크아웃까지 확인된 시간의 합계입니다. 종료 기록이 없는 마지막 구간은 합산하지 않습니다.',
    guest: '총 방문 횟수 중 게스트와 미가입 이용자의 방문 횟수입니다. 전체 합계에 이미 포함되어 있습니다.',
    retention: '선택한 기간에 이틀 이상 방문한 회원 수 ÷ 1일 이상 방문한 회원 수 × 100. 같은 날 여러 번 방문해도 1일로 셉니다.',
    active: '주 2일 이상 방문한 주가 2주 이상인 회원 수 ÷ 기간 내 방문한 회원 수 × 100.',
});

export default function MetricHelp({ label, metric }) {
    const id = useId();
    const anchor = useRef(null);
    const panel = useRef(null);
    const [hover, setHover] = useState(false);
    const [focus, setFocus] = useState(false);
    const [pinned, setPinned] = useState(false);
    const [dismissed, setDismissed] = useState(false);
    const [position, setPosition] = useState(null);
    const open = pinned || (!dismissed && (hover || focus));
    const close = () => { setPinned(false); setDismissed(true); };

    useEffect(() => {
        if (!open) { setPosition(null); return; }
        const update = () => {
            const rect = anchor.current?.getBoundingClientRect();
            if (!rect || !panel.current) return;
            const margin = 12;
            const width = Math.min(300, document.documentElement.clientWidth - 2 * margin);
            const height = panel.current.offsetHeight;
            const left = Math.max(margin, Math.min(rect.left, document.documentElement.clientWidth - width - margin));
            const below = rect.bottom + 3;
            const top = below + height <= window.innerHeight - margin
                ? below : Math.max(margin, rect.top - height - 3);
            setPosition({ left, top, width });
        };
        update();
        window.addEventListener('resize', update);
        window.addEventListener('scroll', update, true);
        return () => {
            window.removeEventListener('resize', update);
            window.removeEventListener('scroll', update, true);
        };
    }, [open]);

    useEffect(() => {
        if (!open) return;
        const escape = event => { if (event.key === 'Escape') close(); };
        const outside = event => {
            if (!anchor.current?.contains(event.target) && !panel.current?.contains(event.target)) close();
        };
        document.addEventListener('keydown', escape);
        document.addEventListener('pointerdown', outside);
        return () => {
            document.removeEventListener('keydown', escape);
            document.removeEventListener('pointerdown', outside);
        };
    }, [open]);

    const leave = event => {
        const target = event.relatedTarget;
        if (!(target instanceof Node) || (!anchor.current?.contains(target) && !panel.current?.contains(target))) setHover(false);
    };

    return (
        <>
            <button
                ref={anchor}
                type="button"
                aria-label={label + ' 집계 기준'}
                aria-describedby={id}
                className="inline-grid h-6 w-6 shrink-0 place-items-center rounded-full text-current opacity-80 hover:opacity-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-1"
                onPointerEnter={event => { if (event.pointerType !== 'touch') { setDismissed(false); setHover(true); } }}
                onPointerLeave={leave}
                onFocus={event => { if (event.currentTarget.matches(':focus-visible')) { setDismissed(false); setFocus(true); } }}
                onBlur={() => { setFocus(false); setPinned(false); }}
                onClick={event => { event.stopPropagation(); if (pinned) close(); else { setDismissed(false); setPinned(true); } }}
            >
                <Info size={14} aria-hidden="true" />
            </button>
            <span id={id} className="sr-only">{VISIT_METRIC_HELP[metric]}</span>
            {open && createPortal(
                <span
                    ref={panel}
                    aria-hidden="true"
                    data-metric-help-popup={metric}
                    className="fixed z-[200] whitespace-normal rounded-xl bg-slate-900 px-3.5 py-3 text-left text-sm font-medium leading-relaxed text-white shadow-lg break-keep before:absolute before:inset-x-0 before:-top-1 before:h-1 before:content-[''] after:absolute after:inset-x-0 after:-bottom-1 after:h-1 after:content-['']"
                    style={position ? { ...position, pointerEvents: hover || pinned ? 'auto' : 'none' } : { visibility: 'hidden', width: 'min(300px, calc(100vw - 24px))' }}
                    onPointerEnter={event => { if (event.pointerType !== 'touch') setHover(true); }}
                    onPointerLeave={leave}
                >
                    {VISIT_METRIC_HELP[metric]}
                </span>,
                document.body
            )}
        </>
    );
}

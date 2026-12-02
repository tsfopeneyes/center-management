import React, { useEffect, useRef, useState } from 'react';
import { Bell, ChevronDown } from 'lucide-react';
import { supabase } from '../../supabaseClient';

async function run(action, noticeId, previewCount) {
    const { data, error } = await supabase.functions.invoke('send-push', { body: { action, noticeId, previewCount } });
    if (error || data?.error || !data) throw new Error(data?.error || '알림 상태를 확인하지 못했어요.');
    return data;
}

function PushRecipients({ noticeId }) {
    const [result, setResult] = useState(null);
    const [loading, setLoading] = useState(false);
    const [failed, setFailed] = useState(false);
    const inFlight = useRef(false);
    const load = async () => {
        if (inFlight.current || result) return;
        inFlight.current = true;
        setLoading(true);
        setFailed(false);
        try {
            setResult(await run('list-feedback-push-recipients', noticeId));
        } catch {
            setFailed(true);
        } finally {
            inFlight.current = false;
            setLoading(false);
        }
    };
    const renderNames = (names) => <ul className="flex max-h-56 flex-wrap gap-1.5 overflow-y-auto" aria-label="이용자 이름">
        {names.map((name, i) => <li key={i} className="rounded-lg border border-gray-200 bg-white px-2.5 py-1 text-sm font-medium text-gray-800">{name}</li>)}
    </ul>;
    return <details onToggle={(event) => { if (event.currentTarget.open) void load(); }} className="group rounded-xl border border-gray-200 bg-gray-50">
        <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-2 rounded-xl px-3 py-2 text-sm font-bold text-gray-800 marker:content-none [&::-webkit-details-marker]:hidden">
            <span>푸시 수신자 확인</span>
            <ChevronDown aria-hidden="true" size={16} className="shrink-0 text-gray-500 group-open:rotate-180" />
        </summary>
        <div className="space-y-2 border-t border-gray-200 px-3 py-3">
            {loading && <p role="status" className="text-xs text-gray-600">수신자 기록을 불러오는 중이에요.</p>}
            {failed && <div className="flex items-center gap-2"><p role="status" className="text-xs text-gray-600">수신자 기록을 불러오지 못했어요.</p><button type="button" onClick={load} className="min-h-9 px-1 text-xs font-bold text-[#CF3A27]">다시 시도</button></div>}
            {result && <>
                {result.acceptedNames.length > 0 && <><p className="text-xs font-semibold text-gray-700">푸시 발송 성공 기록 {result.acceptedNames.length}명</p>{renderNames(result.acceptedNames)}</>}
                {result.historicalNames.length > 0 && <><p className="text-xs font-semibold text-gray-700">이전 발송 시각으로 대조한 기록 {result.historicalNames.length}명</p>{renderNames(result.historicalNames)}</>}
                {!result.acceptedNames.length && !result.historicalNames.length && <p className="text-xs text-gray-600">확인된 푸시 발송 성공 기록이 없어요.</p>}
                <p className="text-xs leading-relaxed text-gray-500">푸시 서비스가 발송 요청을 받은 기록이에요. 기기에 표시됐거나 열어봤는지는 알 수 없어요.</p>
                {result.hasUntracked && <p className="text-xs text-gray-500">일부 발송은 이용자별 기록이 남아 있지 않아요.</p>}
                {result.truncated && <p className="text-xs text-gray-500">최대 500명까지 표시해요.</p>}
            </>}
        </div>
    </details>;
}

export default function ProgramFeedbackReminder({ noticeId }) {
    const [preview, setPreview] = useState(null);
    const [confirming, setConfirming] = useState(false);
    const [busy, setBusy] = useState(false);
    const [status, setStatus] = useState('');
    const busyRef = useRef(false);

    useEffect(() => {
        let mounted = true;
        setPreview(null);
        setConfirming(false);
        setStatus('');
        run('preview-feedback-reminder', noticeId).then(data => {
            if (mounted) setPreview(data);
        }).catch(() => { if (mounted) setStatus('미응답자 수를 불러오지 못했어요.'); });
        return () => { mounted = false; };
    }, [noticeId]);

    const refresh = async () => {
        setPreview(await run('preview-feedback-reminder', noticeId));
    };

    const submit = async () => {
        if (busyRef.current || !preview?.recipientCount) return;
        busyRef.current = true;
        setBusy(true);
        setStatus('');
        try {
            const result = await run('send-feedback-reminder', noticeId, preview.recipientCount);
            setConfirming(false);
            if (result.refreshRequired || !result.available) {
                setStatus('설문 상태나 대상이 바뀌었어요. 다시 확인해 주세요.');
            } else if (!result.inboxCount) {
                setStatus('새로 알림을 보낼 대상이 없어요.');
            } else {
                setStatus(`앱 알림함 ${result.inboxCount}명에게 저장 · 푸시 접수 ${result.successCount || 0}대${result.failureCount ? ' · 푸시 실패 ' + result.failureCount + '대' : ''}${result.pushUnavailable ? ' · 푸시 전송은 확인하지 못했어요.' : ''}${result.recipientRecordUnavailable ? ' · 수신자 기록을 저장하지 못했어요.' : ''}`);
            }
            await refresh().catch(() => setPreview(null));
        } catch {
            setConfirming(false);
            setStatus('발송 결과를 확인하지 못했어요. 중복 발송을 막기 위해 현재 상태를 다시 확인합니다.');
            await refresh().catch(() => setPreview(null));
        } finally {
            setBusy(false);
            busyRef.current = false;
        }
    };

    if (!preview?.available && !preview?.lastSentAt && !status) return null;
    return <section className="space-y-3 rounded-2xl border border-gray-100 bg-white p-4 shadow-sm md:p-5">
        {preview?.available && <>
            <div className="flex flex-wrap items-center justify-between gap-3">
                <div><h3 className="flex items-center gap-2 font-black text-gray-900"><Bell size={18} className="text-[#CF3A27]" /> 미응답 {preview.unansweredCount}명</h3>
                    <p className="mt-1 text-sm text-gray-600">{preview.recipientCount ? `아직 알림을 보내지 않은 사람 ${preview.recipientCount}명` : preview.unansweredCount ? '미응답자에게 이미 알림을 보냈어요.' : '모두 응답했어요.'}</p>
                </div>
                {!confirming && preview.recipientCount > 0 && preview.recipientCount <= 500 && <button type="button" onClick={() => setConfirming(true)} className="min-h-10 rounded-xl bg-[#CF3A27] px-4 py-2 text-sm font-bold text-white">알림 보내기</button>}
            </div>
            {preview.recipientCount > 500 && <p className="text-xs text-amber-800">한 번에 보낼 수 있는 최대 인원은 500명이에요.</p>}
            {confirming && <div className="space-y-3 rounded-xl bg-gray-50 p-4">
                <p className="text-sm font-bold text-gray-900">최대 {preview.recipientCount}명에게 알림을 보낼까요?</p>
                <div className="space-y-1 text-sm text-gray-700"><p className="font-bold">{preview.title}</p><p>{preview.body}</p></div>
                <p className="text-xs text-gray-500">발송 전에 이미 제출했거나 취소한 사람을 다시 확인해 제외해요.</p>
                <div className="flex gap-2"><button type="button" disabled={busy} onClick={submit} className="min-h-10 rounded-xl bg-[#CF3A27] px-4 py-2 text-sm font-bold text-white disabled:opacity-50">{busy ? '발송 중…' : '발송 확인'}</button><button type="button" disabled={busy} onClick={() => setConfirming(false)} className="min-h-10 rounded-xl border border-gray-200 px-4 py-2 text-sm font-bold text-gray-700">취소</button></div>
            </div>}
        </>}
        {preview?.lastSentAt && <>
            {(!preview.available || !preview.unansweredCount) && <p className="text-sm font-bold text-gray-800">이미 알림을 보냈어요.</p>}
            <p className="text-xs text-gray-500">마지막 발송 {new Date(preview.lastSentAt).toLocaleString('ko-KR', { timeZone: 'Asia/Seoul' })}</p>
            <PushRecipients key={`${noticeId}:${preview.lastSentAt}`} noticeId={noticeId} />
        </>}
        {status && <p role="status" className="text-sm text-gray-700">{status}</p>}
    </section>;
}

import React, { useEffect, useId, useState } from 'react';
import PropTypes from 'prop-types';
import { supabase } from '../../../supabaseClient';
import { programApplicationsApi } from '../../../api/programApplicationsApi';

export default function LinkedChallengeSettings({ formData, updateField, noticeId, savedChallengeId }) {
    const fieldId = useId();
    const selectedId = String(formData.guest_properties?.linked_challenge_id ?? '');
    const [challenges, setChallenges] = useState(null);
    const [loadError, setLoadError] = useState(false);
    const [busy, setBusy] = useState(false);
    const [result, setResult] = useState(null);
    const [error, setError] = useState('');

    useEffect(() => {
        let active = true;
        async function loadChallenges() {
            const { data, error } = await supabase.from('notices')
                .select('id,title,program_status,program_start_date,application_form')
                .eq('category', 'PROGRAM').eq('is_challenge', true).eq('is_recruiting', true)
                .order('id', { ascending: false });
            if (!active) return;
            setLoadError(Boolean(error));
            setChallenges((data || []).filter(challenge =>
                !['COMPLETED', 'CANCELLED'].includes(challenge.program_status)
                && !challenge.application_form?.questions?.some(question => question.required)));
        }
        loadChallenges();
        return () => { active = false; };
    }, []);

    const selected = challenges?.find(challenge => String(challenge.id) === selectedId);
    const saved = selectedId && selectedId === String(savedChallengeId);

    async function applyToExisting() {
        if (!window.confirm(`기존 프로그램 참가 확정자를 ${selected?.title || '연결된 챌린지'}에 신청할까요?`)) return;
        setBusy(true);
        setResult(null);
        setError('');
        try {
            setResult(await programApplicationsApi.applyLinkedChallengeToExisting(noticeId, selectedId));
        } catch (error) {
            setError(error.message || '일괄 연계에 실패했습니다. 다시 시도해 주세요.');
        } finally {
            setBusy(false);
        }
    }

    return (
        <div className="space-y-3 border-t border-slate-200 pt-4">
            <label htmlFor={fieldId} className="block text-sm font-bold text-slate-800">연결할 챌린지</label>
            <select id={fieldId} aria-describedby={`${fieldId}-help`} value={selectedId}
                disabled={!challenges || loadError || busy}
                onChange={event => {
                    updateField('guest_properties', { ...formData.guest_properties, linked_challenge_id: event.target.value || null });
                    setResult(null);
                    setError('');
                }}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 disabled:bg-slate-50">
                <option value="">연결 안 함</option>
                {selectedId && !selected && <option value={selectedId}>저장된 챌린지 (#{selectedId})</option>}
                {challenges?.map(challenge => (
                    <option key={challenge.id} value={challenge.id}>
                        {challenge.title}{challenge.program_start_date ? ` · ${challenge.program_start_date}` : ''}
                    </option>
                ))}
            </select>
            <p id={`${fieldId}-help`} className="text-xs leading-relaxed text-slate-600">
                참가가 확정되면 선택한 챌린지에도 자동 신청됩니다. 챌린지의 모집 기간, 신청 자격, 정원이 적용됩니다.
            </p>
            {!challenges && <p role="status" className="text-xs text-slate-600">챌린지 목록을 불러오는 중입니다.</p>}
            {loadError && <p role="alert" className="text-xs text-red-700">챌린지 목록을 불러오지 못했습니다. 설정을 다시 열어 주세요.</p>}
            {!loadError && challenges?.length === 0 && <p className="text-xs text-slate-600">연결할 수 있는 챌린지가 없습니다. 필수 질문이 있는 챌린지는 목록에서 제외됩니다.</p>}
            {selectedId && noticeId && !saved && <p className="text-xs text-slate-600">연결을 저장한 뒤 기존 확정자를 일괄 연계할 수 있습니다.</p>}
            {saved && noticeId && (
                <button type="button" disabled={busy} onClick={applyToExisting}
                    className="rounded-xl border border-blue-200 px-3 py-2 text-sm font-semibold text-blue-800 hover:bg-blue-50 disabled:opacity-60">
                    {busy ? '기존 확정자 연계 중…' : '기존 확정자 일괄 연계'}
                </button>
            )}
            {result && <p role="status" className="text-sm text-slate-800">
                신규 확정 {result.JOIN}명 · 신규 대기 {result.WAITLIST}명 · 기존 신청 {result.EXISTING}명 · 연계 불가 {result.BLOCKED}명
            </p>}
            {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
        </div>
    );
}

LinkedChallengeSettings.propTypes = {
    formData: PropTypes.object.isRequired,
    updateField: PropTypes.func.isRequired,
    noticeId: PropTypes.oneOfType([PropTypes.number, PropTypes.string]),
    savedChallengeId: PropTypes.oneOfType([PropTypes.number, PropTypes.string]),
};

import React, { useEffect, useRef, useState } from 'react';
import { Check, Search, X } from 'lucide-react';
import { recordProxyCheckin } from '../../../../utils/visitLifecycle';
import { getKstDate } from '../../../../utils/visitPointRules';
import { isAdminOrStaff } from '../../../../utils/userUtils';

const timeLabel = (value) => value ? new Intl.DateTimeFormat('ko-KR', {
    timeZone: 'Asia/Seoul', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
}).format(new Date(value)) : '';

const fieldClass = 'w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900';

export default function ProxyCheckinDialog({
    users, locations, locationGroups, suggestedLocations, currentLocations, onClose, onSaved,
}) {
    const dialog = useRef(null);
    const search = useRef(null);
    const pending = useRef(false);
    const request = useRef(null);
    const [query, setQuery] = useState('');
    const [student, setStudent] = useState(null);
    const [locationId, setLocationId] = useState(
        suggestedLocations.length === 1 ? String(suggestedLocations[0].id) : ''
    );
    const [editTime, setEditTime] = useState(false);
    const [time, setTime] = useState('');
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    const [existing, setExisting] = useState(null);

    useEffect(() => {
        const element = dialog.current;
        element.showModal();
        search.current.focus();
        return () => element.close();
    }, []);

    const allowedLocations = locations.filter(location => location.is_active !== false
        && locationGroups.find(group => group.id === location.group_id)?.is_active !== false);
    const centers = ['하이픈', '이높플레이스'].map(name => {
        const group = locationGroups.find(item => item.name === name && item.is_active !== false);
        const candidates = group
            ? allowedLocations.filter(location => location.group_id === group.id)
            : allowedLocations.filter(location => location.name === name);
        const location = candidates.find(item => item.name === name)
            ?? (candidates.length === 1 ? candidates[0] : undefined);
        return { name, location };
    });
    const locationName = (id) => locations.find(location => String(location.id) === String(id))?.name;
    const normalize = (value) => String(value ?? '').toLowerCase().replace(/\s/g, '');
    const term = normalize(query);
    const matches = term ? users.filter(user => user.status === 'approved' && !isAdminOrStaff(user)
        && [user.name, user.school].some(value => normalize(value).includes(term))) : [];
    const selectedLocation = centers.find(({ location }) => location && String(location.id) === locationId)?.location;
    const activeStatus = (visit) => visit?.locId
        ? `${locationName(visit.locId) || '센터'} · ${timeLabel(visit.checkInTime)} 입실`
        : '';
    const changeStudent = () => {
        setStudent(null);
        setExisting(null);
        setError('');
        request.current = null;
        requestAnimationFrame(() => search.current?.focus());
    };

    const submit = async (event) => {
        event.preventDefault();
        if (pending.current || !student || !selectedLocation || existing || (editTime && !time)) return;
        const now = new Date();
        if (timeLabel(now) >= '22:00' || (editTime && time > timeLabel(now))) {
            setError('대리 체크인은 오늘 현재 시각까지, 오후 10시 전에 등록할 수 있어요.');
            return;
        }
        const checkInTime = editTime ? `${getKstDate(now)}T${time}:00+09:00` : null;
        const key = JSON.stringify([student.id, locationId, checkInTime]);
        if (request.current?.key !== key) request.current = { key, id: crypto.randomUUID() };
        pending.current = true;
        setBusy(true);
        setError('');
        try {
            const result = await recordProxyCheckin({
                userId: student.id, locationId: selectedLocation.id, checkInTime, requestId: request.current.id,
            });
            if (result.outcome === 'ALREADY_ACTIVE') {
                setExisting(result.state);
                return;
            }
            const message = `${student.name} 학생을 ${selectedLocation.name}에 ${timeLabel(result.event.created_at)} 체크인했어요.`;
            onSaved(result.pointSettlement?.error ? `${message} 포인트 정산이 지연되고 있어요.` : message);
        } catch (failure) {
            setError(failure.message || '대리 체크인에 실패했습니다. 다시 시도해 주세요.');
        } finally {
            pending.current = false;
            setBusy(false);
        }
    };

    return (
        <dialog ref={dialog} aria-labelledby="proxy-checkin-title"
            onCancel={(event) => { event.preventDefault(); if (!pending.current) onClose(); }}
            className="m-auto max-h-[90dvh] w-[calc(100%-2rem)] max-w-md overflow-y-auto rounded-2xl bg-white p-0 text-slate-900 shadow-xl backdrop:bg-slate-950/50">
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
                <h2 id="proxy-checkin-title" className="text-lg font-extrabold">대리 체크인</h2>
                <button type="button" aria-label="닫기" onClick={onClose} disabled={busy}
                    className="rounded-lg p-2 text-slate-600 hover:bg-slate-100 disabled:opacity-50"><X size={20} /></button>
            </div>
            <form onSubmit={submit} className="space-y-4 p-5">
                <fieldset disabled={busy} className="min-w-0 space-y-4">
                    {student ? (
                        <div className="flex items-start justify-between gap-3 rounded-xl bg-slate-100 px-3 py-2.5">
                            <div className="min-w-0">
                                <p className="break-words font-bold">{student.name}</p>
                                <p className="text-sm text-slate-600">{student.school || '학교 미등록'}{student.user_group === '게스트' ? ' · 게스트' : ''}</p>
                            </div>
                            <button type="button" onClick={changeStudent} className="shrink-0 py-1 text-sm font-bold text-blue-700">학생 변경</button>
                        </div>
                    ) : (
                        <div>
                            <label htmlFor="proxy-student-search" className="mb-1.5 block text-sm font-bold">학생 찾기</label>
                            <div className="relative">
                                <Search size={17} aria-hidden="true" className="pointer-events-none absolute left-3 top-3 text-slate-500" />
                                <input ref={search} id="proxy-student-search" value={query} placeholder="이름 또는 학교"
                                    onChange={(event) => setQuery(event.target.value)}
                                    onKeyDown={(event) => { if (event.key === 'Enter' && !event.nativeEvent.isComposing) event.preventDefault(); }}
                                    className={`${fieldClass} pl-9`} />
                            </div>
                            {term && <div className="mt-2 max-h-52 overflow-y-auto rounded-xl border border-slate-200">
                                {matches.slice(0, 30).map(user => (
                                    <button key={user.id} type="button" onClick={() => setStudent(user)}
                                        className="flex w-full flex-wrap items-baseline justify-between gap-x-2 border-b border-slate-100 px-3 py-2.5 text-left text-sm last:border-b-0 hover:bg-blue-50 focus-visible:bg-blue-50">
                                        <span className="font-bold">{user.name} <span className="font-normal text-slate-600">{user.school || '학교 미등록'}{user.user_group === '게스트' ? ' · 게스트' : ''}</span></span>
                                        <span className="text-xs text-slate-600">{activeStatus(currentLocations[user.id])}</span>
                                        {matches.some(other => other.id !== user.id && other.name === user.name && other.school === user.school) &&
                                            <span className="w-full text-xs text-slate-600">{user.phone_back4 ? `휴대폰 끝 4자리 ${user.phone_back4}` : `회원 번호 …${String(user.id).slice(-6)}`}</span>}
                                    </button>
                                ))}
                                {matches.length === 0 && <p className="p-3 text-sm text-slate-600">검색 결과가 없어요.</p>}
                                {matches.length > 30 && <p className="p-3 text-sm text-slate-600">이름이나 학교를 더 정확히 입력해 주세요.</p>}
                            </div>}
                        </div>
                    )}

                    <fieldset>
                        <legend className="mb-1.5 text-sm font-bold">공간</legend>
                        <div className="grid grid-cols-2 gap-2">
                            {centers.map(({ name, location }) => {
                                const selected = Boolean(location && String(location.id) === locationId);
                                return (
                                    <button key={name} type="button" aria-pressed={selected} disabled={!location}
                                        onClick={() => { setLocationId(String(location.id)); setError(''); }}
                                        className={`flex min-h-11 items-center justify-center gap-1.5 rounded-xl border px-2 text-sm font-bold focus-visible:outline-blue-700 disabled:opacity-40 ${selected
                                            ? 'border-blue-700 bg-blue-700 text-white'
                                            : 'border-slate-300 bg-white text-slate-800 hover:bg-slate-50'}`}>
                                        {selected && <Check size={16} aria-hidden="true" />}
                                        {name}
                                    </button>
                                );
                            })}
                        </div>
                    </fieldset>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-sm font-bold">입실 시각 <span className="ml-2 font-normal text-slate-600">{editTime ? '오늘' : '지금'}</span></span>
                        <button type="button" aria-expanded={editTime} onClick={() => {
                            if (!editTime) setTime(timeLabel(new Date()));
                            setEditTime(!editTime);
                            setError('');
                        }} className="py-1 text-sm font-bold text-blue-700">{editTime ? '지금으로 변경' : '시각 변경'}</button>
                        {editTime && <input type="time" aria-label="오늘 입실 시각" required value={time}
                            onChange={(event) => { setTime(event.target.value); setError(''); }} className={fieldClass} />}
                    </div>
                </fieldset>
                {student && !existing && activeStatus(currentLocations[student.id]) && (
                    <p className="text-sm text-slate-600">현재 기록에 {activeStatus(currentLocations[student.id])}로 표시돼요. 등록할 때 최신 상태를 확인합니다.</p>
                )}
                {existing && <p role="alert" className="rounded-xl bg-amber-50 p-3 text-sm text-amber-950">
                    {existing.status === 'AUTO_CHECKED_OUT' ? '자동 퇴실 시간이 지났어요. 기존 입실 기록을 확인해 주세요.'
                        : `이미 ${locationName(existing.locationId) || '센터'}에 ${timeLabel(existing.checkInTime)} 입실했어요.`}
                </p>}
                {error && <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-800">{error}</p>}
                <button type="submit" disabled={busy || !student || !selectedLocation || Boolean(existing) || (editTime && !time)}
                    className="min-h-11 w-full rounded-xl bg-blue-700 px-4 py-2.5 text-sm font-bold text-white hover:bg-blue-800 disabled:bg-slate-600">
                    {busy ? '체크인 확인 중…' : student && selectedLocation ? `${student.name} · ${selectedLocation.name} 체크인` : '체크인 등록'}
                </button>
            </form>
        </dialog>
    );
}


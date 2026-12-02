import { useEffect, useState } from 'react';
import { Bell } from 'lucide-react';
import { communityChannelsApi } from '../../../api/communityChannelsApi';

const audienceOptions = [
    ['legacy', '기존 수신 대상 유지'],
    ['hosts', '호스트만'],
    ['participants', '참여자만'],
    ['both', '호스트와 참여자 모두'],
];

const options = [
    { key: 'notify_new_posts', audienceKey: 'new_post_push_audience', label: '새 글', description: '새 글이 올라오면 참여자에게 알립니다.' },
    { key: 'notify_announcements', audienceKey: 'announcement_push_audience', label: '공지', description: '공지로 등록한 새 글을 참여자에게 알립니다.' },
    { key: 'notify_comments', label: '내 글에 달린 댓글', description: '댓글이 달리면 글 작성자에게 알립니다.' },
    { key: 'notify_mentions', label: '댓글 멘션', description: '댓글에서 태그된 사람에게 알립니다.' },
];

export default function CommunityNotificationSettings({ channelId }) {
    const [saved, setSaved] = useState(null);
    const [draft, setDraft] = useState(null);
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState('');
    const [feedback, setFeedback] = useState('');
    const [loadAttempt, setLoadAttempt] = useState(0);

    useEffect(() => {
        let active = true;
        communityChannelsApi.fetchNotificationSettings(channelId).then(settings => {
            if (!active) return;
            setSaved(settings);
            setDraft(settings);
        }).catch(() => {
            if (active) setError('알림 설정을 불러오지 못했습니다.');
        });
        return () => { active = false; };
    }, [channelId, loadAttempt]);

    const changes = draft ? options.flatMap(({ key, audienceKey }) => [key, audienceKey]).filter(key => key && draft[key] !== saved[key]) : [];

    async function save(event) {
        event.preventDefault();
        if (saving || !changes.length) return;
        setSaving(true);
        setError('');
        setFeedback('');
        try {
            const settings = await communityChannelsApi.saveNotificationSettings(
                channelId, Object.fromEntries(changes.map(key => [key, draft[key]])),
            );
            setSaved(settings);
            setDraft(settings);
            setFeedback('알림 설정을 저장했습니다.');
        } catch {
            setError('알림 설정을 저장하지 못했습니다. 다시 시도해 주세요.');
        } finally {
            setSaving(false);
        }
    }

    return (
        <form onSubmit={save} className="mt-4" aria-label="알림 설정">
            <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="flex items-center gap-2 text-sm font-black text-slate-800">
                    <Bell size={15} className="text-blue-600" aria-hidden="true" />알림 설정
                </h2>
                {draft && (
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                        {error && <p role="alert" className="text-xs text-red-700">{error}</p>}
                        {feedback && <p role="status" className="text-xs text-emerald-700">{feedback}</p>}
                        <button type="submit" disabled={saving || !changes.length}
                            className="rounded-lg bg-blue-600 px-3 py-2 text-xs font-bold text-white hover:bg-blue-700 disabled:bg-slate-100 disabled:text-slate-500">
                            {saving ? '저장 중…' : '알림 설정 저장'}
                        </button>
                    </div>
                )}
            </div>
            {draft ? (
                <fieldset disabled={saving} className="mt-2 grid grid-cols-2 gap-x-4 gap-y-1 lg:grid-cols-4">
                    <legend className="sr-only">이 커뮤니티에서 보낼 푸시 알림</legend>
                    {options.map(({ key, audienceKey, label, description }) => (
                        <div key={key} className="min-w-0">
                        <label className="flex min-w-0 cursor-pointer items-start gap-2 rounded-lg px-1 py-1.5 hover:bg-slate-50">
                            <input type="checkbox" checked={draft[key]} className="mt-0.5 h-4 w-4 shrink-0 accent-blue-600"
                                onChange={event => {
                                    setDraft({ ...draft, [key]: event.target.checked });
                                    setFeedback('');
                                    setError('');
                                }} />
                            <span className="text-xs leading-5">
                                <span className="block font-bold text-slate-800">{label}</span>
                                <span className="block text-slate-600">{audienceKey ? '푸시를 받을 대상을 선택합니다.' : description}</span>
                            </span>
                        </label>
                        {audienceKey && draft[key] && (
                            <label className="block px-1 pb-2 text-xs text-slate-600">
                                <span className="sr-only">{label} 알림 대상</span>
                                <select value={draft[audienceKey]} onChange={event => {
                                    setDraft({ ...draft, [audienceKey]: event.target.value });
                                    setFeedback('');
                                    setError('');
                                }} className="w-full rounded-md border border-slate-200 bg-white px-2 py-1.5">
                                    {audienceOptions.map(([value, name]) => <option key={value} value={value}>{name}</option>)}
                                </select>
                            </label>
                        )}
                        </div>
                    ))}
                </fieldset>
            ) : error ? (
                <div className="mt-3 flex items-center gap-3 text-xs">
                    <p role="alert" className="text-red-700">{error}</p>
                    <button type="button" className="font-bold text-blue-700" onClick={() => {
                        setError('');
                        setLoadAttempt(attempt => attempt + 1);
                    }}>다시 불러오기</button>
                </div>
            ) : <p role="status" className="mt-3 text-xs text-slate-600">알림 설정을 불러오는 중…</p>}
        </form>
    );
}

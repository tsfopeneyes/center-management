import { useEffect, useState } from 'react';
import { SURVEY_CENTERS } from '../../../utils/surveyAssignments';
import { listVisitProgramPrompts, normalizeProgramPromptUrl, publicProgramPromptUrl, saveVisitProgramPrompt } from '../../../utils/visitProgramPrompts';
import { contentIdFromPublicLink, listPublicContentPosts, loadPublicContentPost, publicContentPostUrl } from '../../../utils/publicContentPosts';

const initial = center_code => ({ center_code, title: '', description: '', url: '', show_at: 'CHECKOUT', enabled: false, program_id: null, show_to_applicants: true });
const field = 'mt-1 w-full rounded-xl border border-gray-200 bg-gray-50 px-3 py-2.5 text-gray-900';
const destinations = [{ value: 'program', label: '프로그램 선택' }, { value: 'content', label: '콘텐츠 선택' }, { value: 'link', label: '링크' }];

export default function VisitProgramPromptSettings({ programs }) {
    const [settings, setSettings] = useState(null);
    const [loadError, setLoadError] = useState('');
    const [contentCatalog, setContentCatalog] = useState({ items: [], status: 'loading' });
    useEffect(() => {
        let cancelled = false;
        const controller = new AbortController();
        listVisitProgramPrompts()
            .then(rows => { if (!cancelled) setSettings(new Map(rows.map(row => [row.center_code, row]))); })
            .catch(() => { if (!cancelled) setLoadError('방문 안내 설정을 불러오지 못했습니다. 잠시 후 다시 열어 주세요.'); });
        listPublicContentPosts(controller.signal)
            .then(items => { if (!cancelled) setContentCatalog({ items, status: 'ready' }); })
            .catch(() => { if (!cancelled) setContentCatalog({ items: [], status: 'error' }); });
        return () => { cancelled = true; controller.abort(); };
    }, []);

    return <section className="space-y-4">
        <div>
            <h2 className="text-lg font-bold text-gray-900">방문 안내</h2>
            <p className="mt-1 text-sm text-gray-500">센터별로 모바일 QR 체크인·체크아웃 후 보여줄 안내를 설정합니다.</p>
        </div>
        {loadError ? <p role="alert" className="text-sm text-red-700">{loadError}</p> : !settings ?
            <p role="status" className="text-sm text-gray-500">설정을 불러오는 중…</p> :
            <div className="grid gap-4 xl:grid-cols-2">
                {SURVEY_CENTERS.map(({ code, label }) =>
                    <PromptForm key={code} label={label} programs={programs} contentCatalog={contentCatalog} initialValue={{ ...initial(code), ...settings.get(code) }} />
                )}
            </div>
        }
    </section>;
}

function PromptForm({ label, initialValue, programs, contentCatalog }) {
    const initialKey=contentIdFromPublicLink(initialValue.url);
    const initialContentId=contentCatalog.find(post=>String(post.share_number)===initialKey)?.id||initialKey;
    const initialMode = initialContentId ? 'content' : initialValue.url && initialValue.url !== publicProgramPromptUrl(initialValue.program_id) ? 'link' : 'program';
    const [mode, setMode] = useState(initialMode);
    const [draft, setDraft] = useState(initialValue);
    const [contentId, setContentId] = useState(initialContentId || '');
    const [savedLegacyLink, setSavedLegacyLink] = useState(
        initialMode === 'link' && (initialValue.program_id || !initialValue.show_to_applicants) ? initialValue : null
    );
    const [busy, setBusy] = useState(false);
    const [feedback, setFeedback] = useState(null);
    const selectedProgram = programs.find(program => String(program.id) === String(draft.program_id));
    const selectedContent = contentCatalog.items.find(content => content.id === contentId);
    const isProgram = mode === 'program';
    const isContent = mode === 'content';
    const destinationUrl = isProgram ? publicProgramPromptUrl(draft.program_id) : isContent ? publicContentPostUrl(contentId,contentCatalog.find(post=>String(post.id)===String(contentId))?.share_number) : draft.url;
    const previewUrl = normalizeProgramPromptUrl(destinationUrl);
    // Older records can have an application check attached to a custom URL.
    const existingLink = mode === 'link' && previewUrl && previewUrl === normalizeProgramPromptUrl(savedLegacyLink?.url) ? savedLegacyLink : null;
    const canCheckApplications = isProgram || Boolean(existingLink?.program_id);
    const edit = (key, value) => {
        setFeedback(null);
        setDraft(previous => ({ ...previous, [key]: value }));
    };
    const save = async event => {
        event.preventDefault();
        if (busy) return;
        setBusy(true);
        setFeedback(null);
        try {
            if (!draft.title.trim()) throw new Error('팝업 제목을 입력해 주세요.');
            if (isProgram && !destinationUrl) throw new Error('연결할 프로그램을 선택해 주세요.');
            if (isContent && !destinationUrl) throw new Error('연결할 콘텐츠를 선택해 주세요.');
            if (isContent && draft.enabled && !(await loadPublicContentPost(contentId))) {
                throw new Error('공개 중인 콘텐츠만 연결할 수 있습니다. 다른 콘텐츠를 선택해 주세요.');
            }
            const next = {
                ...draft,
                url: destinationUrl,
                program_id: isProgram ? (selectedProgram?.id ?? draft.program_id) : (existingLink?.program_id ?? null),
                show_to_applicants: isContent ? true : canCheckApplications ? draft.show_to_applicants : (existingLink?.show_to_applicants ?? true)
            };
            await saveVisitProgramPrompt(next);
            if (!existingLink) setSavedLegacyLink(null);
            setFeedback({ text: '저장했습니다.' });
        } catch (error) {
            setFeedback({ error: true, text: error.code ? '설정을 저장하지 못했습니다. 권한이나 연결 상태를 확인해 주세요.' : error.message });
        } finally {
            setBusy(false);
        }
    };
    return <form onSubmit={save} className="rounded-3xl border border-gray-100 bg-white p-5 shadow-sm">
        <fieldset disabled={busy} className="space-y-4">
            <legend className="mb-3 text-lg font-bold text-gray-900">{label}</legend>
            <label className="block text-sm font-semibold text-gray-700">팝업 제목
                <input required maxLength={80} value={draft.title} onChange={e => edit('title', e.target.value)} className={field} />
            </label>
            <label className="block text-sm font-semibold text-gray-700">안내 문구 (선택)
                <textarea rows={3} maxLength={300} value={draft.description} onChange={e => edit('description', e.target.value)} className={field} />
            </label>
            <fieldset className="space-y-2">
                <legend className="mb-2 text-sm font-semibold text-gray-700">안내 버튼 연결</legend>
                <div className="grid grid-cols-3 gap-2">
                    {destinations.map(({ value, label: optionLabel }) => <button
                        key={value}
                        type="button"
                        aria-pressed={mode === value}
                        onClick={() => { setMode(value); setFeedback(null); }}
                        className={`min-h-11 rounded-xl border px-1 py-2.5 text-sm font-bold focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-haifnRed ${mode === value ? 'border-haifnRed bg-red-50 text-haifnRed' : 'border-gray-200 bg-white text-gray-600 hover:bg-gray-50'}`}
                    >{optionLabel}</button>)}
                </div>
                {isProgram ? <select aria-label="연결할 프로그램" className={field} required value={draft.program_id ?? ''} onChange={e => edit('program_id', e.target.value || null)}>
                    <option value="">프로그램을 선택해 주세요</option>
                    {draft.program_id && !selectedProgram && <option value={draft.program_id}>기존 프로그램 (#{draft.program_id})</option>}
                    {programs.map(program => <option key={program.id} value={program.id}>{program.title} (#{program.id})</option>)}
                </select> : isContent ? <>
                    <select aria-label="연결할 공개 콘텐츠" className={field} required value={contentId} onChange={e => { setContentId(e.target.value); setFeedback(null); }}>
                        <option value="">콘텐츠를 선택해 주세요</option>
                        {contentId && !selectedContent && <option value={contentId}>{contentCatalog.status === 'ready' ? '기존 콘텐츠 (비공개 또는 삭제됨)' : '기존 콘텐츠'}</option>}
                        {contentCatalog.items.map(content => <option key={content.id} value={content.id}>{content.name}</option>)}
                    </select>
                    <p role="status" className="text-xs text-gray-600">{contentCatalog.status === 'loading' ? '콘텐츠를 불러오는 중…' : contentCatalog.status === 'error' ? '콘텐츠 목록을 불러오지 못했습니다. 안내 탭을 다시 열어 주세요.' : !contentCatalog.items.length ? '선택할 수 있는 공개 콘텐츠가 없습니다.' : '콘텐츠 관리에서 공개로 설정한 글만 표시됩니다.'}</p>
                </> : <input aria-label="이동할 링크" required type="url" maxLength={2000} placeholder="https://example.com" value={draft.url} onChange={e => edit('url', e.target.value)} className={field} />}
                {previewUrl && (!isContent || selectedContent) && <a href={previewUrl} target="_blank" rel="noreferrer" className="inline-block text-sm font-semibold text-haifnRed underline underline-offset-2">{isProgram ? '프로그램 열어보기' : isContent ? '콘텐츠 열어보기' : '링크 열어보기'}</a>}
                {canCheckApplications && <div className="space-y-2 rounded-xl bg-gray-50 p-3">
                    <label className="flex items-center gap-2 text-sm font-semibold text-gray-700">
                        <input type="checkbox" checked={draft.show_to_applicants} onChange={e => edit('show_to_applicants', e.target.checked)} />
                        이미 신청한 이용자에게도 표시
                    </label>
                    {!draft.show_to_applicants && <p className="text-xs text-gray-600">{isProgram ? '선택한 프로그램' : '기존에 연결된 프로그램'}에 신청했거나 대기 중인 이용자와 본인 확인이 안 된 게스트에게는 안내가 표시되지 않습니다.</p>}
                </div>}
            </fieldset>
            <label className="block text-sm font-semibold text-gray-700">표시 시점
                <select value={draft.show_at} onChange={e => edit('show_at', e.target.value)} className={field}>
                    <option value="CHECKIN">체크인 후</option>
                    <option value="CHECKOUT">체크아웃 후</option>
                    <option value="BOTH">체크인 후와 체크아웃 후</option>
                </select>
            </label>
            <label className="flex items-center gap-2 text-sm font-semibold text-gray-700">
                <input type="checkbox" checked={draft.enabled} onChange={e => edit('enabled', e.target.checked)} />
                안내 표시
            </label>
            <div className="flex flex-wrap items-center gap-3">
                <button type="submit" className="rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-bold text-white disabled:opacity-50">{busy ? '저장 중…' : '저장'}</button>
                {feedback && <span role={feedback.error ? 'alert' : 'status'} className={feedback.error ? 'text-sm text-red-700' : 'text-sm text-emerald-700'}>{feedback.text}</span>}
            </div>
        </fieldset>
    </form>;
}

import { useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useAuth } from '../../../auth/AuthProvider';
import { useBodyScrollLock } from '../../../hooks/useModalClose';
import { claimDailyVisitProgramPrompt, loadVisitProgramPrompt, loadVisitProgramThumbnail } from '../../../utils/visitProgramPrompts';

export default function VisitProgramPrompt({ visit, wait = false }) {
    const auth = useAuth();
    const verifiedProfileId = auth.status === 'authenticated' ? auth.profile?.id : null;
    const [prompt, setPrompt] = useState(null);
    const [thumbnail, setThumbnail] = useState(null);
    const shownRef = useRef(false);
    const dialogRef = useRef(null);
    const headingRef = useRef(null);
    const headingId = useId();
    const descriptionId = useId();
    const visitId = visit?.id;
    const event = visit?.event;
    const locationName = visit?.locationName;
    const userId = visit?.userId;
    const nativeDialog = typeof HTMLDialogElement !== 'undefined' && typeof HTMLDialogElement.prototype.showModal === 'function';
    useBodyScrollLock(Boolean(prompt));

    useEffect(() => {
        if (!visitId || wait || shownRef.current) return;
        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), 3500);
        loadVisitProgramPrompt({ event, locationName, userId, verifiedProfileId, signal: controller.signal })
            .then(result => {
                if (controller.signal.aborted || !result || !claimDailyVisitProgramPrompt(result, userId)) return;
                shownRef.current = true;
                setPrompt(result);
            })
            .catch(error => {
                if (!controller.signal.aborted) console.warn('Visit program prompt unavailable:', error.message);
            })
            .finally(() => clearTimeout(timeout));
        return () => {
            clearTimeout(timeout);
            controller.abort();
        };
    }, [visitId, event, locationName, userId, verifiedProfileId, wait]);

    useEffect(() => {
        const dialog = dialogRef.current;
        if (!dialog) return;
        if (!nativeDialog) {
            headingRef.current?.focus({ preventScroll: true });
            return;
        }
        const preventDismiss = event => event.preventDefault();
        dialog.addEventListener('cancel', preventDismiss);
        if (!dialog.open) dialog.showModal();
        headingRef.current?.focus({ preventScroll: true });
        return () => dialog.removeEventListener('cancel', preventDismiss);
    }, [prompt, nativeDialog]);

    useEffect(() => {
        if (!prompt) return;
        if (prompt.destinationType === 'content') {
            setThumbnail(prompt.thumbnail);
            return;
        }
        const controller = new AbortController();
        loadVisitProgramThumbnail(prompt, controller.signal)
            .then(url => { if (!controller.signal.aborted) setThumbnail(url); })
            .catch(() => { /* The program link remains usable without a thumbnail. */ });
        return () => controller.abort();
    }, [prompt]);

    if (!prompt) return null;
    return createPortal(
        <div className={nativeDialog ? undefined : 'fixed inset-0 z-[11000] flex items-center justify-center bg-black/50'}>
            <dialog
                ref={dialogRef}
                open={nativeDialog ? undefined : true}
                role="dialog"
                aria-modal="true"
                aria-labelledby={headingId}
                aria-describedby={prompt.description ? descriptionId : undefined}
                onClose={() => setPrompt(null)}
                onKeyDown={event => { if (event.key === 'Escape') event.preventDefault(); }}
                className="m-auto max-h-[calc(100dvh_-_1.5rem)] w-[calc(100%_-_2rem)] max-w-[400px] flex-col overflow-hidden rounded-[28px] bg-white p-0 text-tossGrey900 shadow-xl backdrop:bg-black/50 open:flex"
            >
                <div className="min-h-0 overflow-y-auto overscroll-contain px-5 pb-4 pt-5 sm:px-6 sm:pt-6">
                    <header>
                        <div aria-hidden="true" className="mb-3 h-1.5 w-10 rounded-full bg-haifnRed" />
                        <h2 ref={headingRef} id={headingId} tabIndex={-1} className="break-words text-2xl font-black leading-tight tracking-[-0.025em] outline-none">{prompt.title}</h2>
                        {prompt.description && <p id={descriptionId} className="mt-2 whitespace-pre-wrap break-words text-sm font-medium leading-5 text-tossGrey600">{prompt.description}</p>}
                    </header>
                    {thumbnail && (
                        <div className="mt-4">
                            <img src={thumbnail} alt="" onError={() => setThumbnail(null)} className="mx-auto block h-auto max-h-[min(65dvh,34rem)] w-auto max-w-full object-contain" />
                        </div>
                    )}
                </div>
                <footer className="grid shrink-0 grid-cols-[1.7fr_1fr] gap-2 px-5 pb-5 sm:px-6 sm:pb-6">
                    <a href={prompt.url} referrerPolicy="no-referrer" className="flex min-h-12 items-center justify-center rounded-2xl bg-haifnRed px-3 py-3 text-center text-sm font-bold text-white no-underline transition-colors hover:bg-haifnRedHover focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-haifnRed">{prompt.destinationType === 'content' ? '콘텐츠 보기' : '프로그램 보기'}</a>
                    <button type="button" onClick={() => nativeDialog ? dialogRef.current?.close() : setPrompt(null)} className="min-h-12 rounded-2xl bg-tossGrey100 px-3 py-3 text-sm font-bold text-tossGrey700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-haifnRed">닫기</button>
                </footer>
            </dialog>
        </div>,
        document.body
    );
}

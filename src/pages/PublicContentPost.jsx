import {followContentProgram,readContentReturn,clearContentReturn} from '../utils/contentProgramReturn';
import { createElement, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, MapPin } from 'lucide-react';
import { ContentBlocks } from '../components/common/content/ContentBlocks';
import ContentShareButton from '../components/common/ContentShareButton';
import ContentImage from '../components/common/ContentImage';
import { loadPublicContentPost } from '../utils/publicContentPosts';

const textElements = new Set('p div br hr strong b em i u s strike del mark blockquote h1 h2 h3 h4 h5 h6 ul ol li pre code span sub sup table thead tbody tr td th figure figcaption'.split(' '));
const excludedElements = new Set('script style iframe object embed svg math form template video audio'.split(' '));

export function publicContentWebUrl(value) {
    try {
        const input = String(value || '').trim();
        if (!input || /[\u0000-\u001f\u007f\\]/u.test(input)) return null;
        const url = new URL(input, window.location.origin);
        return ['https:', 'http:'].includes(url.protocol) && !url.username && !url.password ? url.href : null;
    } catch { return null; }
}

// Convert a detached template to React elements. Do not put stored HTML or
// attributes (including event handlers and style) directly in the public page.
export function renderPublicContentBody(html) {
    if (!html) return null;
    const template = document.createElement('template');
    template.innerHTML = html;
    const render = (node, key) => {
        if (node.nodeType === 3) return node.textContent;
        const tag = node.localName;
        if (!tag || excludedElements.has(tag)) return null;
        if (tag === 'img') {
            const src = publicContentWebUrl(node.getAttribute('src'));
            return src ? <img key={key} src={src} alt={node.getAttribute('alt') || ''} className="max-w-full rounded-lg" loading="lazy" referrerPolicy="no-referrer" /> : null;
        }
        if (tag === 'hr' || tag === 'br') return createElement(tag, { key });
        const children = [...node.childNodes].map((child, index) => render(child, `${key}.${index}`));
        if (tag === 'a') {
            const href = publicContentWebUrl(node.getAttribute('href'));
            if (href) return <a key={key} href={href} target="_blank" rel="noopener noreferrer">{children}</a>;
        }
        if (tag === 'span') {
            if (node.getAttribute('data-editor-normal-weight') === 'true') return <span key={key} style={{fontWeight:400}}>{children}</span>;
            const heading = node.getAttribute('data-editor-heading');
            if (heading === '1' || heading === '2') return <span key={key} className={heading === '1' ? 'text-2xl font-bold' : 'text-xl font-bold'}>{children}</span>;
        }
        // The article title is the page's only H1.
        return createElement(tag === 'h1' ? 'h2' : textElements.has(tag) ? tag : 'span', { key }, children);
    };
    return [...template.content.childNodes].map((node, index) => render(node, String(index)));
}

export default function PublicContentPost() {
    const { id: legacyId, shareNumber } = useParams();
    const id=shareNumber??legacyId;
    const navigate=useNavigate();
    const [returnState]=useState(()=>readContentReturn('public'));
    const [state, setState] = useState(null);
    const [reload, setReload] = useState(0);
    useEffect(() => {
        const controller = new AbortController();
        loadPublicContentPost(id, controller.signal)
            .then(post => { if (!controller.signal.aborted) setState({ id, reload, post }); })
            .catch(() => { if (!controller.signal.aborted) setState({ id, reload, error: true }); });
        return () => controller.abort();
    }, [id, reload]);
    const current = state?.id === id && state.reload === reload ? state : null;
    const post = current?.post;
    useEffect(()=>{if(post&&returnState?.id===String(post.id)){clearContentReturn('public');window.scrollTo(0,returnState.scrollTop||0)}},[post,returnState]);
    const body = useMemo(() => renderPublicContentBody(post?.body), [post?.body]);
    const image = publicContentWebUrl(post?.image_url);

    return <main className="min-h-screen bg-tossGrey50 px-4 py-6 sm:py-10">
        <div className="mx-auto max-w-2xl">
            <Link to="/" className="mb-4 inline-flex min-h-11 items-center gap-2 rounded-lg px-2 text-sm font-bold text-haifnRed focus-visible:outline focus-visible:outline-2 focus-visible:outline-haifnRed"><ArrowLeft size={17} aria-hidden="true" />SCI CENTER 홈</Link>
            {!post ? <section className="rounded-2xl bg-white p-6 sm:p-8">
                <h1 className="text-xl font-bold text-tossGrey900" role={current?.error ? 'alert' : 'status'}>{!current ? '콘텐츠를 불러오는 중…' : current.error ? '콘텐츠를 불러오지 못했습니다.' : '볼 수 없는 콘텐츠입니다.'}</h1>
                {current?.error ? <button type="button" onClick={() => setReload(value => value + 1)} className="mt-4 min-h-11 rounded-xl bg-haifnRed px-4 text-sm font-bold text-white">다시 시도</button> : current && <p className="mt-2 text-sm leading-6 text-tossGrey700">비공개로 전환되었거나 삭제된 콘텐츠입니다.</p>}
            </section> : <article className="overflow-hidden rounded-2xl bg-white">
                {image && <ContentImage src={image} alt="" className="w-full" imageClassName="block max-h-[55dvh]" />}
                <div className="p-6 sm:p-8">
                    <div className="flex items-start justify-between gap-3"><h1 className="break-words text-2xl font-black tracking-tight text-tossGrey900 sm:text-3xl">{post.name}</h1><ContentShareButton id={post.id} title={post.name} summary={post.short_description} location={post.location} shareNumber={post.share_number}/></div>
                    {post.short_description && <p className="mt-3 whitespace-pre-wrap break-words text-sm leading-6 text-tossGrey700">{post.short_description}</p>}
                    {post.location && <p className="mt-4 flex items-start gap-2 text-sm font-semibold text-tossGrey700"><MapPin className="mt-0.5 shrink-0 text-haifnRed" size={16} aria-hidden="true" />{post.location}</p>}
                    {Array.isArray(post.blocks) ? <div className="mt-6 border-t border-tossGrey100 pt-5"><ContentBlocks blocks={post.blocks} openedCard={returnState?.id===String(post.id)?returnState.card:null} onFollowProgram={(event,href,card)=>followContentProgram(event,href,{scope:"public",id:String(post.id),scrollTop:window.scrollY,card},navigate)}/></div> : body && <div className="prose prose-sm mt-6 max-w-none overflow-x-auto break-words border-t border-tossGrey100 pt-5 text-tossGrey800">{body}</div>}
                </div>
            </article>}
        </div>
    </main>;
}

import { supabase } from '../supabaseClient';
import { parseContentPost, sortContentPosts } from './contentPosts';

const publicOrigin = 'https://app.schoolchurchimpact.org';
const contentIdPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const contentNumberPattern = /^[1-9][0-9]{0,14}$/;
const legacyFields = 'id,name,description,image_url,created_at';
const fields = legacyFields + ',share_number';
const noShareNumber = error => ['42703','PGRST204'].includes(error?.code) && String(error?.message || '').includes('share_number');

export function publicContentPostUrl(id, shareNumber) {
    if (contentNumberPattern.test(String(shareNumber))) return publicOrigin + '/c/' + shareNumber;
    if (contentNumberPattern.test(String(id))) return publicOrigin + '/c/' + id;
    return contentIdPattern.test(String(id)) ? publicOrigin + '/content/' + id : '';
}

export function contentIdFromPublicLink(value) {
    try {
        const url = new URL(value);
        if (url.origin !== publicOrigin && url.origin !== globalThis.location?.origin) return null;
        if (url.username || url.password) return null;
        const number = url.pathname.match(/^\/c\/([^/]+)\/?$/i)?.[1];
        if (contentNumberPattern.test(String(number))) return number;
        const id = url.pathname.match(/^\/content\/([^/]+)\/?$/)?.[1];
        return contentIdPattern.test(String(id)) ? id.toLowerCase() : null;
    } catch { return null; }
}

export async function listPublicContentPosts(signal) {
    const select = columns => {
        const query=supabase.from('contents').select(columns).eq('is_active', true).order('created_at', { ascending: false });
        return signal ? query.abortSignal(signal) : query;
    };
    let result=await select(fields);
    if (noShareNumber(result.error)) result=await select(legacyFields);
    if (result.error) throw result.error;
    return sortContentPosts((result.data || []).map(parseContentPost).filter(Boolean));
}

export async function loadPublicContentPost(id, signal) {
    const short=contentNumberPattern.test(String(id));
    if (!short && !contentIdPattern.test(String(id))) return null;
    const select = columns => {
        const query=supabase.from('contents').select(columns).eq('is_active', true).eq(short?'share_number':'id',id);
        return (signal ? query.abortSignal(signal) : query).maybeSingle();
    };
    let result=await select(fields);
    if(noShareNumber(result.error)){
        if(short)return null;
        result=await select(legacyFields);
    }
    if (result.error) throw result.error;
    return parseContentPost(result.data);
}

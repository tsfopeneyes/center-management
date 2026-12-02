import { supabase } from '../supabaseClient';
import { parseContentPost, sortContentPosts } from './contentPosts';

const publicOrigin = 'https://app.schoolchurchimpact.org';
const contentIdPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const fields = 'id,name,description,image_url,created_at';

export function publicContentPostUrl(id) {
    return contentIdPattern.test(String(id)) ? `${publicOrigin}/content/${id}` : '';
}

export function contentIdFromPublicLink(value) {
    try {
        const url = new URL(value);
        if (url.origin !== publicOrigin && url.origin !== globalThis.location?.origin) return null;
        if (url.username || url.password) return null;
        const id = url.pathname.match(/^\/content\/([^/]+)\/?$/)?.[1];
        return contentIdPattern.test(String(id)) ? id.toLowerCase() : null;
    } catch { return null; }
}

export async function listPublicContentPosts(signal) {
    const { data, error } = await supabase.from('contents').select(fields)
        .eq('is_active', true).order('created_at', { ascending: false }).abortSignal(signal);
    if (error) throw error;
    return sortContentPosts((data || []).map(parseContentPost).filter(Boolean));
}

export async function loadPublicContentPost(id, signal) {
    if (!contentIdPattern.test(String(id))) return null;
    const query = supabase.from('contents').select(fields).eq('is_active', true).eq('id', id);
    const { data, error } = await (signal ? query.abortSignal(signal) : query).maybeSingle();
    if (error) throw error;
    return parseContentPost(data);
}

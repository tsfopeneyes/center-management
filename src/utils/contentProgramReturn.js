const marker = 'sciContentReturn';
const scopes = new Set(['home', 'programs', 'admin', 'public']);
const uuid = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

export function readContentReturn(scope, browser = globalThis.window) {
    const saved = browser?.history.state?.[marker];
    if (!saved || !scopes.has(saved.scope) || (scope && saved.scope !== scope)) return null;
    if (saved.path !== browser.location.pathname || !uuid.test(saved.id)) return null;
    return saved;
}

export function clearContentReturn(scope, browser = globalThis.window) {
    if (!readContentReturn(scope, browser)) return;
    const { [marker]: removed, ...remaining } = browser.history.state;
    browser.history.replaceState(remaining, '');
}

export function getInternalContentProgramId(event, href, origin = globalThis.location?.origin) {
    if (!origin || !href || event.defaultPrevented || event.button !== 0 || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return null;
    try {
        const target = new URL(href, origin);
        if (target.origin !== origin) return null;
        const match = /^\/p\/([1-9]\d*)\/?$/i.exec(target.pathname);
        return match && Number.isSafeInteger(Number(match[1])) ? Number(match[1]) : null;
    } catch { return null; }
}

export function followContentProgram(event, href, context, navigate, browser = globalThis.window) {
    if (!browser || !context?.id || !uuid.test(context.id) || !scopes.has(context.scope) ||
        event.defaultPrevented || event.button !== 0 || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return false;
    const destination = new URL(href, browser.location.href);
    if (destination.origin !== browser.location.origin ||
        !/^\/p\/[^/]+\/?$/.test(destination.pathname) || destination.searchParams.get('view') !== 'public') return false;
    event.preventDefault();
    browser.history.replaceState({ ...browser.history.state, [marker]: {...context,path:browser.location.pathname} }, '');
    navigate(destination.pathname + destination.search + destination.hash, {state:{fromContent:true}});
    return true;
}

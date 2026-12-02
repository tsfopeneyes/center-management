import { setTimeout as wait } from 'node:timers/promises';

const endpoint = process.env.ACCOUNT_AUTH_HEALTH_URL ||
    (process.env.VITE_ACCOUNT_AUTH_BASE_URL ? process.env.VITE_ACCOUNT_AUTH_BASE_URL.replace(/\/$/, '') + '/health' : null);
if (typeof endpoint !== 'string' || !endpoint) throw Error('ACCOUNT_AUTH_HEALTH_URL is required');
const url = new URL(endpoint);
if (url.protocol !== 'https:' || url.username || url.password || url.search || url.hash || !url.pathname.endsWith('/health')) {
    throw Error('A secure account-auth health URL is required');
}
for (let attempt = 1; attempt <= 2; attempt++) {
    let retryable = false;
    try {
        const response = await fetch(url, {method:'GET', redirect:'error', cache:'no-store', signal:AbortSignal.timeout(attempt === 1 ? 10000 : 18000)});
        retryable = response.status === 429 || response.status >= 500;
        if (!response.ok) throw Error('Account auth health returned HTTP ' + response.status);
        let body;
        try { body = await response.json(); }
        catch (error) {
            retryable = ['TimeoutError','AbortError'].includes(error.name);
            throw Error('Account auth health returned an unreadable response');
        }
        if (body?.protocol !== 1 || body?.service !== 'account-auth' || body?.ready !== true) {
            throw Error('Account auth is not ready; keep the existing client active');
        }
        console.log('PASS account-auth readiness: server and database foundations are ready for a separately approved client activation');
        break;
    } catch (error) {
        retryable ||= ['TimeoutError','AbortError'].includes(error.name) || (error instanceof TypeError && error.message === 'fetch failed' && error.cause?.message !== 'unexpected redirect');
        if (!retryable || attempt === 2) {
            throw Error('Account auth readiness failed [' + (retryable ? 'network or temporary HTTP failure' : 'invalid or not ready') + ']: ' + error.message);
        }
        console.warn('Temporary failure checking account auth; retrying once.');
        await wait(1200);
    }
}

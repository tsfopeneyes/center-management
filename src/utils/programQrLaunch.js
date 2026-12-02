export const PROGRAM_QR_PATHS = ['/24GIFTS', '/24CHALLENGE'];

export function programQrRedirects(redirects = []) {
    return redirects.filter(rule => PROGRAM_QR_PATHS.includes(rule.source));
}

export function installProgramQrLaunch(browser, redirects) {
    if (typeof browser.launchQueue?.setConsumer !== 'function') return;
    const current = browser.location;
    const programs = redirects.map(({ source, destination }) => {
        const url = new URL(destination, current.origin);
        const params = Array.from(url.searchParams);
        return { source: source.toLowerCase(), url, matches: candidate => candidate.pathname === url.pathname
            && params.every(([key, value]) => candidate.searchParams.get(key) === value) };
    }).filter(program => program.url.origin === current.origin);

    browser.launchQueue.setConsumer(({ targetURL }) => {
        if (!targetURL) return;
        let target;
        try {
            target = new URL(targetURL);
        } catch {
            return;
        }
        if (target.origin !== current.origin) return;

        const path = target.pathname.replace(/\/$/, '').toLowerCase();
        const program = programs.find(item => path === item.source || item.matches(target));
        if (program && !program.matches(new URL(current.href))) current.replace(program.url.href);
    });
}

export function formatContentShareText(title, summary, url) {
    return [title, summary, url].map(value => typeof value === 'string' ? value.trim() : '').filter(Boolean).join('\n');
}

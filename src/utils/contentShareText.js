export function formatContentShareText(title, summary, url) {
    const asLine = value => typeof value === 'string' ? value.trim().replace(/\s*[\r\n]+\s*/g, ' ') : '';
    const cleanTitle = asLine(title);
    const heading = cleanTitle ? `[${cleanTitle}]` : '';
    const body = [heading, asLine(summary)].filter(Boolean).join('\n');
    return [body, asLine(url)].filter(Boolean).join('\n\n');
}

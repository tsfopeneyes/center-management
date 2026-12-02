// Korean labels from the 24 GIFTS exhibition cards.
const giftTitles = {
    WELCOME: "환대",
    THANK: "감사",
    SERVE: "섬김",
    ENCOURAGE: "격려",
    PAUSE: "멈춤",
    LISTEN: "경청",
    JOY: "기쁨",
    PEACE: "평화",
    FORGIVE: "용서",
    COURAGE: "용기",
    LOVE: "사랑",
    RESPECT: "존중",
    TRUST: "신뢰",
    FAIR: "공정",
    HONEST: "정직",
    HUMBLE: "겸손",
    LEARN: "배움",
    SHARE: "나눔",
    PATIENCE: "인내",
    GENTLE: "온유",
    COOPERATE: "협력",
    REFLECT: "성찰",
    RESPONSIBLE: "책임",
    PERSIST: "꾸준함",
};

export function parseMissionDescription(value, title = '') {
    const paragraphs = String(value ?? '').trim().replace(/\r\n?/g, '\n').split(/\n\s*\n/).filter(Boolean);
    const bullet = /^\s*(?:[-*•▪]|\d+[.)])\s+(.+)$/;
    const bold = /^\*\*(.+)\*\*$/;
    const quote = /^>\s*/;
    const verse = /^["“].+["”]\s*\([^()]+\)$/s;
    const first = paragraphs[0];
    const structured = !!first && paragraphs.length >= 3 && !first.includes('\n')
        && (quote.test(paragraphs[1]) || verse.test(paragraphs[1]))
        && paragraphs.slice(2).some(part => part.split('\n').some(line => bullet.test(line)));
    return paragraphs.flatMap((part, index) => {
        const lines = part.split('\n');
        const heading = bold.exec(part);
        if (heading || (index === 0 && structured)) {
            const label = heading?.[1] ?? part;
            const valueTitle = Object.hasOwn(giftTitles, title) ? giftTitles[title] : title;
            return [{ kind: 'heading', text: structured && valueTitle && !label.startsWith(valueTitle) ? valueTitle + ': ' + label : label }];
        }
        if (lines.every(line => bullet.test(line))) return [{ kind: 'list', items: lines.map(line => bullet.exec(line)[1]) }];
        if (quote.test(part) || (structured && index === 1)) {
            let text = lines.map(line => line.replace(quote, '')).join('\n');
            if (structured) {
                text = text.replace(/,\s*개역한글\)$/, ')');
                const match = /^(.*?)\s*(\([^()]+\))$/s.exec(text);
                if (match && !/^["“]/.test(match[1])) text = '“' + match[1].trim() + '” ' + match[2];
            }
            return [{ kind: 'quote', text }];
        }
        return [{ kind: 'text', text: part }];
    });
}

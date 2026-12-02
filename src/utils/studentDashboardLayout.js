export const STUDENT_DASHBOARD_CONFIG_TITLE = 'STUDENT_DASHBOARD_CONFIG';

const DEFAULT_ITEMS = [
    { id: 'operating_status', label: '센터 오픈 현황', isVisible: true, count: 0 },
    { id: 'live_chat', label: '실시간 라이브 채팅', isVisible: true, count: 0 },
    { id: 'notices', label: '공지사항', isVisible: true, count: 5 },
    { id: 'programs', label: '프로그램 신청', isVisible: true, count: 10 },
    { id: 'contents', label: '콘텐츠', isVisible: true }
];
const byId = new Map(DEFAULT_ITEMS.map(item => [item.id, item]));

export function resolveStudentDashboardLayout(saved) {
    const layout = [];
    const seen = new Set();
    for (const item of Array.isArray(saved) ? saved : []) {
        const def = byId.get(item?.id);
        if (!def || seen.has(def.id)) continue;
        seen.add(def.id);
        layout.push({
            ...def,
            ...item,
            label: typeof item.label === 'string' && item.label.trim() ? item.label : def.label,
            isVisible: typeof item.isVisible === 'boolean' ? item.isVisible : def.isVisible
        });
    }
    for (const def of DEFAULT_ITEMS) {
        if (!seen.has(def.id)) layout.push({ ...def });
    }
    return layout;
}

export function moveStudentDashboardItem(items, index, direction) {
    const to = index + direction;
    if (!Number.isInteger(index) || ![-1, 1].includes(direction) || index < 0 || index >= items.length || to < 0 || to >= items.length) return items;
    const copy = [...items];
    [copy[index], copy[to]] = [copy[to], copy[index]];
    return copy;
}

import { SITE_DEFINITIONS } from '../../supabase/functions/_shared/centerAnalysis/site.mjs';

export const CENTER_SPACE_SCOPES = SITE_DEFINITIONS.map(site => site.code === 'ALL' ? { ...site, label: '전체 센터' } : site);
const normalize = value => String(value ?? '').normalize('NFKC').toLowerCase().replace(/[^a-z0-9가-힣]/gu, '');

function centerFromLabel(value) {
    const name = normalize(value);
    if (name.includes('이높플레이스') || name === '이높' || name.includes('enoughplace')) return 'ENOUGH_PLACE';
    if (name.includes('하이픈') || name.includes('haifn')) return 'HAIFN';
    return null;
}

export function scopeCenterLocations(locations, locationGroups, selectedSite) {
    if (selectedSite === 'ALL') return locations;
    const groups = new Map((locationGroups || []).map(group => [String(group.id), group]));
    return locations.filter(location => {
        const group = location.group_id == null ? null : groups.get(String(location.group_id));
        const code = centerFromLabel(location.site) || centerFromLabel(location.name)
            || centerFromLabel(location.id) || centerFromLabel(group?.site) || centerFromLabel(group?.name);
        return code === selectedSite;
    });
}

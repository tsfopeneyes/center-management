import { buildVisitFacts, summarizeVisits } from '../../supabase/functions/_shared/centerAnalysis/visits.mjs';
import { shiftDay } from '../../supabase/functions/_shared/centerAnalysis/contracts.mjs';
import { stablePersonKey } from '../../supabase/functions/_shared/centerAnalysis/normalize.mjs';
import { getAccountRole } from './userUtils.js';

// Narrow the selected locations, never the event chain. A MOVE elsewhere
// still ends the previous segment; only a CHECKIN begins a new visit.
export function buildAnalyticsVisitFacts(logs, users, locations, start, end, asOf = new Date().toISOString()) {
    const period = { start, end_exclusive: shiftDay(end, 1) };
    const people = new Map(users.map(user => [stablePersonKey(user.id), user]));
    const facts = buildVisitFacts({
        complete: true,
        as_of: asOf,
        datasets: {
            users: users.map(user => ({ id: user.id, user_group: user.user_group ?? null })),
            staff: users.map(user => ({ id: user.id, role: getAccountRole(user) })),
            locations: locations.map(location => ({ id: location.id })),
            logs: logs.map(row => ({
                id: row.id, user_id: row.user_id ?? null, type: row.type,
                location_id: row.location_id ?? null, created_at: row.created_at,
            })),
        },
    });
    return {
        summary: summarizeVisits(facts, period),
        sessions: facts.sessions
            .filter(session => session.day >= period.start && session.day < period.end_exclusive)
            .map(session => ({ ...session, user: people.get(session.person) })),
    };
}

export const isVisitGuest = user => ['게스트', '미가입'].includes(user?.user_group);
export const visitUserGroup = user =>
    isVisitGuest(user) ? 'guest' : ['졸업생', '일반인'].includes(user?.user_group) ? 'graduate' : 'student';

export const kstChartDate = time => {
    const d = new Date(time + 9 * 60 * 60 * 1000);
    return new Date(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), d.getUTCHours(), d.getUTCMinutes(), d.getUTCSeconds(), d.getUTCMilliseconds());
};

import assert from 'node:assert/strict';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createServer } from 'vite';
import { buildVisitFacts, summarizeVisits } from '../supabase/functions/_shared/centerAnalysis/visits.mjs';

process.env.VITE_SUPABASE_URL = 'https://example.invalid';
process.env.VITE_SUPABASE_ANON_KEY = 'synthetic-local-only';

const date = new Date(2025, 10, 27);
const period = { start: '2025-11-27', end_exclusive: '2025-11-28' };
const asOf = '2025-11-28T00:00:00+09:00';
const users = [
    { id: 'a', user_group: '재학생', name: 'Synthetic A' },
    { id: 'b', user_group: '게스트', name: 'Synthetic B' },
    { id: 'c', user_group: '졸업생', name: 'Synthetic C' },
    { id: 'staff', user_group: '재학생', name: 'Synthetic staff', account_role: 'admin' },
];
const locations = [{ id: 1, name: 'HAIFN' }, { id: 2, name: 'ENOUGH PLACE' }];
const event = (id, user_id, type, location_id, time) => ({
    id, user_id, type, location_id, created_at: '2025-11-' + time,
});
const logs = [
    event(1, 'a', 'CHECKIN', 1, '26T15:05:00Z'), // 00:05 KST, the selected day
    event(2, 'a', 'CHECKIN', 1, '27T00:06:00+09:00'), // overlapping: no extra visit
    event(3, 'a', 'MOVE', 2, '27T00:35:00+09:00'),
    event(4, 'a', 'CHECKOUT', 2, '27T01:05:00+09:00'),
    event(5, 'a', 'CHECKIN', 1, '27T11:00:00+09:00'),
    event(6, 'a', 'MOVE', 2, '27T11:15:00+09:00'), // no checkout, still 15 counted mins at HAIFN
    event(7, 'b', 'CHECKIN', 1, '27T18:00:00+09:00'), // guest, 0 known mins
    event(8, 'c', 'CHECKIN', 2, '27T19:00:00+09:00'),
    event(9, 'c', 'CHECKOUT', 2, '27T19:00:30+09:00'), // under 1 minute: still a visit
    event(10, 'staff', 'CHECKIN', 1, '27T20:00:00+09:00'),
    event(11, 'staff', 'CHECKOUT', 1, '27T20:30:00+09:00'),
    event(12, 'b', 'MOVE', 2, '27T17:00:00+09:00'), // orphan
    event(13, null, 'CHECKIN', 1, '27T18:00:00+09:00'), // no verified person
    event(14, 'c', 'CHECKIN', 1, '27T15:00:00Z'), // next day KST
    event(15, 'b', 'CHECKOUT', 1, '27T23:00:00Z'), // next day KST, not paired
];

const vite = await createServer({ server: { host: '127.0.0.1', watch: null } });
try {
    await vite.listen();
    const admin = await fetch('http://127.0.0.1:1000/admin');
    assert.equal(admin.status, 200);
    assert.match(await admin.text(), /id="root"/);
    const { processAnalyticsData, processUserAnalytics, analyticsUtils } = await vite.ssrLoadModule('/src/utils/analyticsUtils.js');
    const { default: AnalyticsKPICards } = await vite.ssrLoadModule('/src/components/admin/statistics/analytics/components/AnalyticsKPICards.jsx');
    const { default: ReportMetrics } = await vite.ssrLoadModule('/src/components/admin/statistics/components/ReportMetrics.jsx');

    for (const [scope, expected] of [
        [locations, [3, 4, 75]], [locations.slice(0, 1), [2, 3, 45]], [locations.slice(1), [2, 3, 30]],
    ]) {
        const api = summarizeVisits(buildVisitFacts({
            complete: true,
            as_of: asOf,
            datasets: { logs, users, locations: scope, staff: [{ id: 'staff', role: 'admin' }] },
        }), period);
        const dashboard = processAnalyticsData(logs, scope, users, date, 'DAILY');
        const report = analyticsUtils.processOperationReport(logs, users, scope, [], [], date, date);
        const byUser = processUserAnalytics(users, logs, [], [], date, 'DAILY', scope);
        assert.deepEqual([api.unique_visitors, api.visit_sessions, api.recorded_minutes], expected);
        assert.deepEqual([dashboard.uniqueUsers, dashboard.totalVisits, dashboard.recordedMinutes], expected);
        assert.deepEqual([report.totalUnique, report.totalVisits, report.recordedMinutes], expected);
        assert.deepEqual([byUser.filter(u => u.spaceCount > 0).length, byUser.reduce((n, u) => n + u.spaceCount, 0), byUser.reduce((n, u) => n + u.spaceDuration, 0)], expected);
        assert.equal(dashboard.timeSeries.reduce((n, row) => n + row.visitCount, 0), expected[1]);
        assert.equal(dashboard.timeSeries.reduce((n, row) => n + row.totalDuration, 0), expected[2]);
        assert.deepEqual(report.spaceResults.map(r => [r.id, r.uniqueVisitors, r.visitCount, r.totalDuration]),
            dashboard.roomAnalysis.map(r => [r.id, r.uniqueUsers, r.visitCount, r.duration]));
        if (scope === locations) {
            assert.equal(dashboard.roomAnalysis.reduce((n, room) => n + room.uniqueUsers, 0), 4);
            assert.equal(dashboard.totalGuests, 1);
            assert.equal(report.guestResults[1].visitCount, 1);
            assert.equal(report.guestResults[1].totalDuration, 0);
            const kpis = renderToStaticMarkup(React.createElement(AnalyticsKPICards, { hookData: { viewMode: 'SPACE', spaceData: dashboard } }));
            const reportMarkup = renderToStaticMarkup(React.createElement(ReportMetrics, { report }));
            assert.match(kpis, /고유 방문자 수/);
            assert.match(kpis, />3 <span/);
            assert.match(kpis, />4 <span/);
            assert.match(reportMarkup, /고유 방문자 수/);
            assert.match(reportMarkup, /<strong>3명<\/strong>/);
            assert.match(reportMarkup, /<strong>4회<\/strong>/);
        }
    }
    console.log('Visit metrics parity passed (all centers, each center, user view, rendered dashboard and report)');
} finally {
    await vite.close();
}

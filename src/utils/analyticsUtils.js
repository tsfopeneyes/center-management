import { buildOperationProgramStats } from './operationProgramStats';
import { supabase } from '../supabaseClient';
import { format, startOfDay, endOfDay, startOfWeek, endOfWeek, startOfMonth, endOfMonth, startOfYear, endOfYear, eachDayOfInterval, parseISO, eachHourOfInterval, eachMonthOfInterval } from 'date-fns';
import { buildAnalyticsVisitFacts, isVisitGuest, visitUserGroup, kstChartDate } from './analyticsVisitFacts.js';
import { isAdminOrStaff } from './userUtils';
import { isCurrentProgramAttendee } from '../features/programs/application/responseState.js';

/**
 * Common period filtering logic
 */
const getPeriodRange = (date, type) => {
    switch (type) {
        case 'DAILY': return { start: startOfDay(date), end: endOfDay(date) };
        case 'WEEKLY': return { start: startOfWeek(date, { weekStartsOn: 1 }), end: endOfWeek(date, { weekStartsOn: 1 }) };
        case 'MONTHLY': return { start: startOfMonth(date), end: endOfMonth(date) };
        case 'YEARLY': return { start: startOfYear(date), end: endOfYear(date) };
        default: return { start: startOfMonth(date), end: endOfMonth(date) };
    }
};

/**
 * Check if a date is a center working day (Closed on Tue, Sat, Sun)
 */
export const isWorkingDay = (date) => {
    const d = new Date(date);
    const day = d.getDay(); // 0: Sun, 1: Mon, 2: Tue, 3: Wed, 4: Thu, 5: Fri, 6: Sat
    return day !== 0 && day !== 2 && day !== 6;
};

/**
 * Check if two dates are "consecutive" in terms of working days.
 * Returns true if there are no working days between prev and curr.
 */
export const isConsecutiveWorkingDay = (prevDate, currDate) => {
    const prev = new Date(prevDate);
    const curr = new Date(currDate);

    // Normalize both to start of day for comparison
    const p = new Date(prev.getFullYear(), prev.getMonth(), prev.getDate());
    const c = new Date(curr.getFullYear(), curr.getMonth(), curr.getDate());

    // If they are the same day (shouldn't happen with unique dates but for safety)
    if (p.getTime() === c.getTime()) return true;

    // Check every day between prev and curr
    let temp = new Date(p);
    temp.setDate(temp.getDate() + 1);

    while (temp < c) {
        if (isWorkingDay(temp)) {
            // Found a working day between them that was missed
            return false;
        }
        temp.setDate(temp.getDate() + 1);
    }

    return true;
};

/**
 * Process Raw Logs for Space Analytics
 */
export const processAnalyticsData = (logs, locations, users, date, type, visitNotes = [], checkoutSurveyEntries = [], legacyVisitSurveys = []) => {
    const { start, end } = getPeriodRange(date, type);

    const visitNotesMap = new Map();
    if (visitNotes && visitNotes.length > 0) {
        visitNotes.forEach(vn => {
            const key = `${vn.user_id}_${vn.visit_date}`;
            visitNotesMap.set(key, vn.purpose);
        });
    }

    const selectedAnswers = entry => {
        if (entry?.aggregation_excluded) return [];
        if (Array.isArray(entry?.selections)) return entry.selections.map(String).map(value => value.trim()).filter(Boolean);
        const questions = entry?.snapshot?.questions || [];
        return questions
            .filter(question => ['choice', 'multiple'].includes(question.type))
            .flatMap(question => [].concat(entry?.answers?.[question.id] || []))
            .map(String)
            .map(value => value.trim())
            .filter(Boolean);
    };
    const surveyAnswersByVisit = new Map();
    const surveyAnswersByUserDate = new Map();
    [...checkoutSurveyEntries, ...legacyVisitSurveys.filter(entry => (entry.survey_type || 'CHECKIN') === 'CHECKOUT')]
        .filter(entry => !entry.aggregation_excluded)
        .forEach(entry => {
            const answers = selectedAnswers(entry);
            if (!answers.length || !entry.user_id) return;
            if (entry.visit_id) surveyAnswersByVisit.set(String(entry.visit_id), answers);
            const responseDate = new Date(entry.created_at).toLocaleDateString('en-CA', { timeZone: 'Asia/Seoul' });
            const fallbackKey = `${entry.user_id}_${responseDate}`;
            if (!surveyAnswersByUserDate.has(fallbackKey)) surveyAnswersByUserDate.set(fallbackKey, answers);
        });

    const userMap = new Map(users.map(u => [u.id, u]));
    const locationMap = new Map(locations.map(loc => [String(loc.id), {
        ...loc, 
        studentDurations: new Map(), 
        purposeCounts: {
            '개인 할 일': 0,
            '프로그램 참여': 0,
            '교제 및 휴식': 0,
            '스처쌤 만남': 0,
            '미선택': 0
        },
        processedUserDatesForPurposes: new Set()
    }]));

    const { sessions, summary: visitSummary } = buildAnalyticsVisitFacts(
        logs, users, locations, format(start, 'yyyy-MM-dd'), format(end, 'yyyy-MM-dd')
    );
    const metricFor = (loc, userId) => {
        if (!loc.studentDurations.has(userId)) loc.studentDurations.set(userId, { duration: 0, count: 0 });
        return loc.studentDurations.get(userId);
    };
    for (const session of sessions) {
        const userId = session.user.id;
        const key = userId + '_' + session.day;
        const surveyPurposes = session.log_ids.map(id => surveyAnswersByVisit.get(String(id))).find(Boolean)
            || surveyAnswersByUserDate.get(key);
        const note = visitNotesMap.get(key);
        const purposes = surveyPurposes || (note ? note.split(',').map(value => value.trim()).filter(Boolean) : []);
        for (const locId of session.location_ids) {
            const loc = locationMap.get(locId);
            metricFor(loc, userId).count++;
            if (!loc.processedUserDatesForPurposes.has(key)) {
                loc.processedUserDatesForPurposes.add(key);
                for (const purpose of new Set(purposes.length ? purposes : ['미선택'])) {
                    loc.purposeCounts[purpose] = (loc.purposeCounts[purpose] || 0) + 1;
                }
            }
        }
        for (const segment of session.segments) {
            metricFor(locationMap.get(segment.location_id), userId).duration += segment.minutes;
        }
    }

    const roomAnalysis = Array.from(locationMap.values()).map(loc => {
        let totalDuration = 0;
        let visitCount = 0;
        const userDetailsList = [];
        let memberCount = 0;
        let localGuestCount = 0;

        loc.studentDurations.forEach((stats, uid) => {
            if (stats.count === 0) return; // Ignore if count is 0

            const user = userMap.get(uid);
            const isGuest = isVisitGuest(user);
            
            totalDuration += stats.duration;
            visitCount += stats.count;
            
            if (isGuest) {
                localGuestCount++;
            } else {
                memberCount++;
            }

            userDetailsList.push({
                name: user ? user.name : '알 수 없음',
                group: isGuest ? '게스트' : user ? user.user_group : '-',
                count: stats.count,
                duration: stats.duration
            });
        });

        return {
            id: loc.id,
            name: loc.name,
            duration: totalDuration,
            visitCount,
            uniqueUsers: memberCount + localGuestCount,
            memberCount,
            guestCount: localGuestCount, // Unique guests in this space
            userDetails: userDetailsList.sort((a, b) => b.duration - a.duration),
            purposeCounts: loc.purposeCounts
        };
    }).filter(r => r.visitCount > 0 || r.guestCount > 0 || r.duration > 0 || r.uniqueUsers > 0);

    const visitCounts = new Map();
    const timeBuckets = new Map();
    const totalDurationSplit = { student: 0, graduate: 0, guest: 0 };
    const totalVisitsSplit = { student: 0, graduate: 0, guest: 0 };
    const visitorSets = { student: new Set(), graduate: new Set(), guest: new Set() };
    const heatmapData = Array.from({ length: 7 }, () => Array(24).fill(0));
    let maxHeatmapValue = 0;
    const bucketKey = date => {
        if (type === 'DAILY') return date.getHours();
        if (type === 'YEARLY') return date.getMonth();
        return format(date, 'yyyy-MM-dd');
    };
    for (const session of sessions) {
        const group = visitUserGroup(session.user);
        totalVisitsSplit[group]++;
        visitorSets[group].add(session.person);
        totalDurationSplit[group] += session.recorded_minutes;
        const counts = visitCounts.get(session.user.id) || { count: 0, duration: 0 };
        counts.count++;
        counts.duration += session.recorded_minutes;
        visitCounts.set(session.user.id, counts);
        const when = kstChartDate(session.started_at);
        const key = bucketKey(when);
        const bucket = timeBuckets.get(key) || { visitCount: 0, totalDuration: 0 };
        bucket.visitCount++;
        bucket.totalDuration += session.recorded_minutes;
        timeBuckets.set(key, bucket);
        maxHeatmapValue = Math.max(maxHeatmapValue, ++heatmapData[when.getDay()][when.getHours()]);
    }
    const interval = type === 'DAILY' ? eachHourOfInterval({ start, end })
        : type === 'YEARLY' ? eachMonthOfInterval({ start, end }) : eachDayOfInterval({ start, end });
    const timeSeries = interval.map(point => ({
        date: point.toISOString(),
        ...(timeBuckets.get(bucketKey(point)) || { visitCount: 0, totalDuration: 0 })
    }));
    const memberRanking = users.map(user => ({
        id: user.id, name: user.name, ...(visitCounts.get(user.id) || { count: 0, duration: 0 })
    })).sort((a, b) => b.count - a.count);
    const uniqueUsersSplit = Object.fromEntries(Object.entries(visitorSets).map(([key, set]) => [key, set.size]));

    return {
        roomAnalysis,
        memberRanking,
        timeSeries,
        totalVisits: visitSummary.visit_sessions,
        totalGuests: totalVisitsSplit.guest,
        uniqueUsers: visitSummary.unique_visitors,
        recordedMinutes: visitSummary.recorded_minutes,
        totalDurationSplit,
        totalVisitsSplit,
        uniqueUsersSplit,
        avgDuration: visitSummary.unique_visitors ? visitSummary.recorded_minutes / visitSummary.unique_visitors : 0,
        heatmapData,
        maxHeatmapValue
    };
};
export const processProgramAnalytics = (notices, responses, date, type) => {
    const { start, end } = getPeriodRange(date, type);
    const filteredNotices = notices.filter(n => {
        // Only include posts from the 'PROGRAM' category
        if (n.category !== 'PROGRAM') return false;

        // Only include completed programs in statistics
        if (n.program_status !== 'COMPLETED') return false;

        const d = n.program_date ? new Date(n.program_date) : new Date(n.created_at);
        return d >= start && d <= end;
    });

    return filteredNotices.map(n => {
        const res = responses.filter(r => r.notice_id === n.id);
        const joinCount = res.filter(r => r.status === 'JOIN').length;
        const attendedCount = res.filter(isCurrentProgramAttendee).length;
        return {
            ...n,
            joinCount,
            waitlistCount: 0, // Simplified
            attendedCount,
            attendanceRate: joinCount > 0 ? Math.round((attendedCount / joinCount) * 100) : 0
        };
    });
};

/**
 * Process User Analytics
 */
export const processUserAnalytics = (users, logs, responses, notices, date, type, locations) => {
    const { start, end } = getPeriodRange(date, type);

    // 1. Filter Notices for the period to calculate Program Stats
    const filteredNotices = notices.filter(n => {
        if (n.category !== 'PROGRAM') return false;

        // Only include completed programs in user statistics
        if (n.program_status !== 'COMPLETED') return false;

        const d = n.program_date ? new Date(n.program_date) : new Date(n.created_at);
        return d >= start && d <= end;
    });
    const noticeIdsInPeriod = new Set(filteredNotices.map(n => n.id));

    const adminIds = new Set(users.filter(isAdminOrStaff).map(u => u.id));

    const nonAdminUsers = users.filter(u => !adminIds.has(u.id));

    // 2. Prepare User Stats Map
    const userStats = new Map(nonAdminUsers.map(u => [u.id, {
        spaceDuration: 0,
        spaceCount: 0,
        visitDays: new Set(),
        programCount: 0,
        attendedCount: 0
    }]));

    const validLocations = locations ?? [...new Set(logs.map(log => log.location_id).filter(id => id != null))]
        .map(id => ({ id }));
    const { sessions } = buildAnalyticsVisitFacts(logs, users, validLocations, format(start, 'yyyy-MM-dd'), format(end, 'yyyy-MM-dd'));
    for (const session of sessions) {
        const stats = userStats.get(session.user.id);
        if (!stats) continue;
        stats.spaceCount++;
        stats.visitDays.add(session.day);
        stats.spaceDuration += session.recorded_minutes;
    }

    // 4. Calculate Program Participation

    // 4. Calculate Program Participation for responses within the filtered notice period
    responses.forEach(r => {
        if (noticeIdsInPeriod.has(r.notice_id)) {
            const stats = userStats.get(r.user_id);
            if (stats && r.status === 'JOIN') {
                stats.programCount++;
                if (isCurrentProgramAttendee(r)) stats.attendedCount++;
            }
        }
    });

    return nonAdminUsers.map(u => {
        const stats = userStats.get(u.id);
        return {
            id: u.id,
            name: u.name,
            group: u.user_group,
            school: u.school,
            spaceDuration: stats?.spaceDuration || 0,
            visitDaysCount: stats?.visitDays.size || 0,
            spaceCount: stats?.spaceCount || 0,
            programCount: stats?.programCount || 0,
            attendedCount: stats?.attendedCount || 0
        };
    });
};

export const processSeucheoAnalytics = (schoolLogs, users, periodType, selectedDate, regionFilter = 'ALL') => {
    const periodStart = periodType === 'DAILY' ? startOfDay(selectedDate) :
        periodType === 'WEEKLY' ? startOfWeek(selectedDate, { weekStartsOn: 1 }) :
            periodType === 'MONTHLY' ? startOfMonth(selectedDate) :
                startOfDay(new Date(selectedDate.getFullYear(), 0, 1)); // YEARLY

    const periodEnd = periodType === 'DAILY' ? endOfDay(selectedDate) :
        periodType === 'WEEKLY' ? endOfWeek(selectedDate, { weekStartsOn: 1 }) :
            periodType === 'MONTHLY' ? endOfMonth(selectedDate) :
                endOfDay(new Date(selectedDate.getFullYear(), 11, 31)); // YEARLY

    const filteredLogs = schoolLogs.filter(log => {
        const logDate = new Date(log.date);
        const inPeriod = logDate >= periodStart && logDate <= periodEnd;
        if (!inPeriod) return false;

        if (regionFilter !== 'ALL') {
            const hasMatchingStaff = log.facilitator_ids?.some(staffId => {
                const staffUser = users.find(u => u.id === staffId);
                return staffUser?.preferences?.seucheoRegion === regionFilter;
            });
            return hasMatchingStaff;
        }

        return true;
    });

    const staffStats = {};
    const schoolStats = {};

    filteredLogs.forEach(log => {
        let duration = 0;
        if (log.time_range) {
            const [startStr, endStr] = log.time_range.split('~').map(s => s.trim());
            if (startStr && endStr) {
                const [h1, m1] = startStr.split(':').map(Number);
                const [h2, m2] = endStr.split(':').map(Number);
                duration = (h2 * 60 + m2) - (h1 * 60 + m1);
            }
        }

        const studentCount = log.participant_ids ? log.participant_ids.length : 0;
        const schoolName = log.schools?.name || log.users?.school || 'Unknown';

        // School Stats
        if (!schoolStats[schoolName]) {
            schoolStats[schoolName] = { name: schoolName, totalStudents: 0, totalDuration: 0, meetingCount: 0 };
        }
        schoolStats[schoolName].totalStudents += studentCount;
        schoolStats[schoolName].totalDuration += duration;
        schoolStats[schoolName].meetingCount += 1;

        // Staff Stats
        if (log.facilitator_ids && Array.isArray(log.facilitator_ids)) {
            log.facilitator_ids.forEach(staffId => {
                const staffUser = users.find(u => u.id === staffId);

                if (regionFilter !== 'ALL' && staffUser?.preferences?.seucheoRegion !== regionFilter) {
                    return;
                }

                const name = staffUser ? staffUser.name : 'Unknown';

                if (!staffStats[staffId]) {
                    staffStats[staffId] = {
                        name: name,
                        totalStudents: 0,
                        totalDuration: 0,
                        meetingCount: 0
                    };
                }
                staffStats[staffId].totalStudents += studentCount;
                staffStats[staffId].totalDuration += duration;
                staffStats[staffId].meetingCount += 1;
            });
        }
    });

    // Time Grouping
    const timeGrouping = {};
    filteredLogs.forEach(log => {
        const dateKey = periodType === 'DAILY' ? log.date :
            periodType === 'MONTHLY' ? log.date :
                log.date.substring(0, 7);

        if (!timeGrouping[dateKey]) timeGrouping[dateKey] = {};

        // Calculate Duration again for this scope
        let duration = 0;
        if (log.time_range) {
            const [startStr, endStr] = log.time_range.split('~').map(s => s.trim());
            if (startStr && endStr) {
                const [h1, m1] = startStr.split(':').map(Number);
                const [h2, m2] = endStr.split(':').map(Number);
                duration = (h2 * 60 + m2) - (h1 * 60 + m1);
            }
        }

        if (log.facilitator_ids) {
            log.facilitator_ids.forEach(staffId => {
                const staffUser = users.find(u => u.id === staffId);

                if (regionFilter !== 'ALL' && staffUser?.preferences?.seucheoRegion !== regionFilter) {
                    return;
                }

                const name = staffUser ? staffUser.name : 'Unknown';

                if (!timeGrouping[dateKey][name]) timeGrouping[dateKey][name] = 0;
                timeGrouping[dateKey][name] += duration;
            });
        }
    });

    return {
        staffStats: Object.values(staffStats).sort((a, b) => b.totalDuration - a.totalDuration),
        schoolStats: Object.values(schoolStats).sort((a, b) => b.totalDuration - a.totalDuration),
        timeGrouping,
        totalMeetings: filteredLogs.length,
        totalStudentsMet: Object.values(staffStats).reduce((acc, curr) => acc + curr.totalStudents, 0),
        totalDuration: filteredLogs.reduce((acc, log) => {
            let duration = 0;
            if (log.time_range) {
                const [startStr, endStr] = log.time_range.split('~').map(s => s.trim());
                if (startStr && endStr) {
                    const [h1, m1] = startStr.split(':').map(Number);
                    const [h2, m2] = endStr.split(':').map(Number);
                    duration = (h2 * 60 + m2) - (h1 * 60 + m1);
                }
            }
            return acc + duration;
        }, 0)
    };
};

export const analyticsUtils = {
    async getUsageSummary(startDate, endDate) {
        const { data: logs, error: logsError } = await supabase
            .from('logs')
            .select(`
                *,
                locations (name),
                users (name, school)
            `)
            .gte('created_at', startDate.toISOString())
            .lte('created_at', endDate.toISOString());

        if (logsError) throw logsError;

        const { data: notices, error: noticesError } = await supabase
            .from('notices')
            .select('*')
            .gte('program_date', startDate.toISOString().split('T')[0])
            .lte('program_date', endDate.toISOString().split('T')[0]);

        if (noticesError) throw noticesError;

        const locationStats = {};
        logs.forEach(log => {
            const locName = log.locations?.name || 'Unknown';
            if (!locationStats[locName]) locationStats[locName] = 0;
            if (log.type === 'CHECKIN' || log.type === 'MOVE') {
                locationStats[locName]++;
            }
        });

        const peakHours = Array(24).fill(0);
        logs.forEach(log => {
            if (log.type === 'CHECKIN') {
                const hour = new Date(log.created_at).getHours();
                peakHours[hour]++;
            }
        });

        const programStats = notices.map(n => ({
            title: n.title,
            date: n.program_date,
            capacity: n.max_capacity
        }));

        return {
            totalLogs: logs.length,
            locationStats,
            peakHours,
            programStats,
            period: { start: startDate, end: endDate }
        };
    },

    generateWeeklyReportText(summary) {
        const sortedLocs = Object.entries(summary.locationStats)
            .sort((a, b) => b[1] - a[1]);

        const topLoc = sortedLocs[0] ? `${sortedLocs[0][0]} (${sortedLocs[0][1]}회)` : '없음';
        const maxHour = summary.peakHours.indexOf(Math.max(...summary.peakHours));

        return `
📊 [주간 운영 리포트] ${summary.period.start.toLocaleDateString()} ~ ${summary.period.end.toLocaleDateString()}

✅ 총 이용 횟수: ${summary.totalLogs}건
🏢 가장 활발한 장소: ${topLoc}
⏰ 가장 붐비는 시간대: ${maxHour}시 ~ ${maxHour + 1}시

📅 진행된 프로그램: ${summary.programStats.length}개
${summary.programStats.map(p => `- ${p.title} (${p.date})`).join('\n')}

---
SCI CENTER DASHBOARD
        `.trim();
    },

    processOperationReport(logs, users, locations, notices, responses, startDate, endDate, targetGroup = 'ALL', programAttendance = {}) {
        const start = startOfDay(startDate);
        const end = endOfDay(endDate);
        const diffDays = Math.ceil((end - start) / (1000 * 60 * 60 * 24));

        const adminIds = new Set(users.filter(isAdminOrStaff).map(u => u.id));


        const targetUsers = [];
        const guestUsers = []; // We keep guests in a separate array if needed, but for filtering we treat them according to targetGroup

        users.forEach(u => {
            if (adminIds.has(u.id)) return;

            const isGuest = isVisitGuest(u);

            if (isGuest) {
                if (targetGroup === 'ALL' || targetGroup === 'YOUTH' || targetGroup === 'NON_LEADER_YOUTH') {
                    guestUsers.push(u);
                }
                return;
            }

            if (targetGroup === 'YOUTH') {
                if (u.user_group === '졸업생' || u.user_group === '일반인') return;
            } else if (targetGroup === 'GRADUATE') {
                if (u.user_group !== '졸업생') return;
            } else if (targetGroup === 'LEADER_YOUTH') {
                if (u.user_group === '졸업생' || u.user_group === '일반인') return;
                if (u.is_leader !== true) return;
            } else if (targetGroup === 'NON_LEADER_YOUTH') {
                if (u.user_group === '졸업생' || u.user_group === '일반인') return;
                if (u.is_leader === true) return;
            }
            
            targetUsers.push(u);
        });

        const targetUserIds = new Set(targetUsers.map(u => u.id));
        const guestUserIds = new Set(guestUsers.map(u => u.id));
        const allTargetUserIds = new Set([...targetUserIds, ...guestUserIds]);

        const activeLocations = locations;
        const userDateVisit = new Set(); // Member visit days for the retention rates.
        const spaceMetrics = Object.create(null);

        const guestMetrics = Object.create(null);

        activeLocations.forEach(loc => {
            spaceMetrics[loc.id] = {
                id: loc.id,
                name: loc.name,
                uniqueUsers: new Set(),
                visitCount: 0,
                totalDuration: 0,
                measuredVisits: 0,
                dayCounts: { 0: 0, 1: 0, 2: 0, 3: 0, 4: 0, 5: 0, 6: 0 },
                hourlyOccupancy: Array(24).fill(0).map(() => ({ total: 0, samples: 0 }))
            };
            guestMetrics[loc.id] = {
                visitCount: 0,
                totalDuration: 0,
                guests: new Map() // { userId: { name, school, phone, visits, duration } }
            };
        });

        const { sessions, summary: visitSummary } = buildAnalyticsVisitFacts(
            logs, [...targetUsers, ...guestUsers], activeLocations, format(start, 'yyyy-MM-dd'), format(end, 'yyyy-MM-dd')
        );
        const segments = [];
        for (const session of sessions) {
            const u = session.user;
            const userId = u.id;
            const isGuest = guestUserIds.has(userId);
            const dayOfWeek = new Date(session.day + 'T00:00:00Z').getUTCDay();
            const measuredLocations = new Set(session.segments.map(segment => segment.location_id));
            for (const locId of session.location_ids) {
                const m = spaceMetrics[locId];
                m.uniqueUsers.add(userId);
                m.visitCount++;
                m.dayCounts[dayOfWeek]++;
                if (measuredLocations.has(locId)) m.measuredVisits++;
                if (!isGuest) {
                    userDateVisit.add(JSON.stringify([userId, locId, session.day]));
                    continue;
                }
                const gm = guestMetrics[locId];
                gm.visitCount++;
                if (!gm.guests.has(userId)) gm.guests.set(userId, {
                    name: u.name, school: u.school, phone: u.phone_back4 || u.phone, visits: 0, duration: 0,
                });
                gm.guests.get(userId).visits++;
            }
            for (const segment of session.segments) {
                const locId = segment.location_id;
                spaceMetrics[locId].totalDuration += segment.minutes;
                segments.push({ userId, locId, start: kstChartDate(segment.start), end: kstChartDate(segment.end), duration: segment.minutes });
                if (isGuest) {
                    const gm = guestMetrics[locId];
                    gm.totalDuration += segment.minutes;
                    gm.guests.get(userId).duration += segment.minutes;
                }
            }
        }

        // 2. Calculate Peak Hour (Simplified Avg Concurrent Users)
        const nowInKst = kstChartDate(Date.now());
        const hours = start <= nowInKst ? eachHourOfInterval({ start, end: end < nowInKst ? end : nowInKst }) : [];
        hours.forEach(hour => {
            const hStart = hour;
            const hEnd = new Date(hour.getTime() + 3600000);

            activeLocations.forEach(loc => {
                const concurrentCount = segments.filter(seg =>
                    seg.locId === String(loc.id) && seg.start < hEnd && seg.end > hStart
                ).length;

                const m = spaceMetrics[loc.id];
                if (m) {
                    m.hourlyOccupancy[hour.getHours()].total += concurrentCount;
                    m.hourlyOccupancy[hour.getHours()].samples++;
                }
            });
        });

        // Pre-calculate per-space active/retention metrics if monthly
        const isMonthlyOrMore = diffDays >= 20;

        Object.values(spaceMetrics).forEach(m => {
            if (isMonthlyOrMore) {
                const spaceUserVisitDates = new Map();
                userDateVisit.forEach(key => {
                    const [userId, locId, dateStr] = JSON.parse(key);
                    if (locId === String(m.id)) {
                        if (!spaceUserVisitDates.has(userId)) spaceUserVisitDates.set(userId, new Set());
                        spaceUserVisitDates.get(userId).add(dateStr);
                    }
                });

                const spaceUserWeeklyVisitsStrict = new Map();
                spaceUserVisitDates.forEach((uniqueDates, userId) => {
                    spaceUserWeeklyVisitsStrict.set(userId, {});
                    uniqueDates.forEach(dateStr => {
                        const weekNum = format(parseISO(dateStr), 'I');
                        const weeklyCounts = spaceUserWeeklyVisitsStrict.get(userId);
                        weeklyCounts[weekNum] = (weeklyCounts[weekNum] || 0) + 1;
                    });
                });

                let activeUsers = 0;
                let retainUsers = 0;

                spaceUserVisitDates.forEach((dates, userId) => {
                    if (dates.size >= 2) retainUsers++;
                    const weeklyCounts = spaceUserWeeklyVisitsStrict.get(userId);
                    const activeWeeksCount = Object.values(weeklyCounts).filter(count => count >= 2).length;
                    if (activeWeeksCount >= 2) activeUsers++;
                });

                const totalUnique = spaceUserVisitDates.size;
                m.activeUserRatio = totalUnique > 0 ? ((activeUsers / totalUnique) * 100).toFixed(1) : 0;
                m.retentionRate = totalUnique > 0 ? ((retainUsers / totalUnique) * 100).toFixed(1) : 0;
            } else {
                m.activeUserRatio = null;
                m.retentionRate = null;
            }
        });

        const dayLabels = ['일', '월', '화', '수', '목', '금', '토'];

        const spaceResults = Object.values(spaceMetrics).map(m => {
            const maxSamples = Math.max(...m.hourlyOccupancy.map(h => h.samples), 1);
            const peakHourIdx = m.hourlyOccupancy.reduce((maxIdx, curr, idx, arr) =>
                (curr.total / maxSamples) > (arr[maxIdx].total / maxSamples) ? idx : maxIdx, 0);

            const mostVisitedDayIdx = Object.entries(m.dayCounts).reduce((max, curr) =>
                curr[1] > max[1] ? curr : max, ['0', 0])[0];

            return {
                id: m.id,
                name: m.name,
                uniqueVisitors: m.uniqueUsers.size,
                visitCount: m.visitCount,
                avgVisitCount: m.uniqueUsers.size > 0 ? (m.visitCount / m.uniqueUsers.size).toFixed(1) : 0,
                totalDuration: m.totalDuration,
                avgDuration: m.measuredVisits > 0 ? Math.round(m.totalDuration / m.measuredVisits) : null,
                mostVisitedDay: dayLabels[mostVisitedDayIdx],
                peakHour: `${peakHourIdx}:00 ~ ${peakHourIdx + 1}:00`,
                activeUserRatio: m.activeUserRatio,
                retentionRate: m.retentionRate
            };
        });

        // 3. Overall Monthly Metrics (for the whole center)
        let monthlyMetrics = null;
        if (diffDays >= 20) {
            const userVisitDates = new Map(); // {userId: Set of dates}
            const userWeeklyVisits = new Map(); // {userId: { weekNum: visitCount }}

            userDateVisit.forEach(key => {
                const [userId, , dateStr] = JSON.parse(key);

                // Track unique dates per user
                if (!userVisitDates.has(userId)) userVisitDates.set(userId, new Set());
                userVisitDates.get(userId).add(dateStr);

                // Track visits per week per user
                const weekNum = format(parseISO(dateStr), 'I'); // ISO week
                if (!userWeeklyVisits.has(userId)) userWeeklyVisits.set(userId, {});

                const weeklyCounts = userWeeklyVisits.get(userId);
                // We only count unique days per week since userVisitDates tracks unique center visits per day
                // But since userDateVisit already includes unique dates per location, we must ensure
                // we only count 1 per day for the overall center weekly active metric.
                // An easier way: build userVisitDates first, then process from there.
            });

            // Re-calculate weekly visits based strictly on unique visit dates for the whole center
            const userWeeklyVisitsStrict = new Map();
            userVisitDates.forEach((uniqueDates, userId) => {
                userWeeklyVisitsStrict.set(userId, {});
                uniqueDates.forEach(dateStr => {
                    const weekNum = format(parseISO(dateStr), 'I');
                    const weeklyCounts = userWeeklyVisitsStrict.get(userId);
                    weeklyCounts[weekNum] = (weeklyCounts[weekNum] || 0) + 1;
                });
            });

            const totalUniqueVisitors = userVisitDates.size;
            let activeUsers = 0;
            let retainUsers = 0;

            userVisitDates.forEach((dates, userId) => {
                const visitCount = dates.size;
                if (visitCount >= 2) retainUsers++;

                // Active: visited 2+ times a week, for at least 2 weeks
                const weeklyCounts = userWeeklyVisitsStrict.get(userId);
                const activeWeeksCount = Object.values(weeklyCounts).filter(count => count >= 2).length;

                if (activeWeeksCount >= 2) activeUsers++;
            });

            monthlyMetrics = {
                activeUserRatio: totalUniqueVisitors > 0 ? ((activeUsers / totalUniqueVisitors) * 100).toFixed(1) : 0,
                retentionRate: totalUniqueVisitors > 0 ? ((retainUsers / totalUniqueVisitors) * 100).toFixed(1) : 0
            };
        }

        const guestResults = Object.entries(guestMetrics).reduce((acc, [locId, gm]) => {
            acc[locId] = {
                visitCount: gm.visitCount,
                totalDuration: gm.totalDuration,
                avgDuration: gm.visitCount > 0 ? Math.round(gm.totalDuration / gm.visitCount) : 0,
                guests: Array.from(gm.guests.values()).sort((a, b) => b.visits - a.visits)
            };
            return acc;
        }, Object.create(null));

        const programStats = buildOperationProgramStats({
            notices, responses, users, ...programAttendance,
            startDate: start, endDate: end, targetUserIds: allTargetUserIds,
        });

        return {
            spaceResults,
            guestResults,
            monthlyMetrics,
            totalUnique: visitSummary.unique_visitors,
            totalVisits: visitSummary.visit_sessions,
            recordedMinutes: visitSummary.recorded_minutes,
            reportTarget: targetGroup,
            programStats
        };
    }
};

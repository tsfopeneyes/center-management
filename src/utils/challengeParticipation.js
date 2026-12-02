import { getKSTDateString } from './dateUtils.js';
import { isProgramClosed } from './programRecruitment.js';

export const isFreeParticipationChallenge = notice => Boolean(
    notice?.is_challenge && notice.challenge_format === 'ONLINE'
    && notice.guest_properties?.challenge_participation === 'OPEN'
);

export const getOnlineChallengeMissionPeriod = (notice, now = Date.now()) => {
    const today = getKSTDateString(now);
    const start = notice?.program_start_date;
    const end = notice?.program_end_date;

    if (!notice?.is_challenge || notice.challenge_format !== 'ONLINE') {
        return { today, status: 'UNAVAILABLE' };
    }
    if (isProgramClosed(notice)) {
        return { today, status: 'ENDED' };
    }
    if (!today || !start || !end || start > end) {
        return { today, status: 'UNAVAILABLE' };
    }
    return { today, status: today < start ? 'UPCOMING' : today > end ? 'ENDED' : 'OPEN' };
};

export const singleCompletionMission = mission => ({
    ...mission, schedule_type: 'FLEXIBLE', fixed_date: null, target_count: 1,
});

export function isRecruitmentOpenAtRegistration(createdAt, startsAt) {
    return Boolean(createdAt && startsAt)
        && Date.parse(startsAt) <= Date.parse(createdAt);
}

const checked = ({ data, error }) => {
    if (error) throw new Error(error.code || 'launch_push_lookup');
    return data;
};

export async function otherLaunchPush(db, { noticeId, timing, userId, authUserId }) {
    const otherTiming = timing === 'NOW' ? 'AT_START' : 'NOW';
    const profiles = authUserId
        ? checked(await db.from('users').select('id').eq('auth_user_id', authUserId))
        : [];
    const userIds = [...new Set([userId, ...profiles.map(profile => profile.id)].filter(Boolean))];
    const recipients = userIds.length
        ? checked(await db.from('program_push_recipients')
            .select('state,success_count,program_push_jobs!inner(notice_id,timing)')
            .eq('program_push_jobs.notice_id', noticeId)
            .eq('program_push_jobs.timing', otherTiming).in('user_id', userIds)
            .or('success_count.gt.0,state.in.(SENT,SENDING,UNCERTAIN)'))
        : [];
    if (timing === 'NOW' && authUserId) {
        const interest = checked(await db.from('program_recruitment_interests')
            .select('delivery_state,last_error_code').eq('notice_id', noticeId)
            .eq('auth_user_id', authUserId).maybeSingle());
        if (interest && interest.last_error_code !== 'launch_push_already_sent') {
            if (['sent', 'uncertain'].includes(interest.delivery_state)) return 'covered';
            if (interest.delivery_state === 'sending') recipients.push({ state: 'SENDING' });
        }
    }
    if (recipients.some(row => row.success_count > 0 || ['SENT', 'UNCERTAIN'].includes(row.state))) return 'covered';
    if (recipients.some(row => row.state === 'SENDING')) return 'wait';
    return null;
}

export async function immediatePushPending(db, noticeId, now) {
    const jobs = checked(await db.from('program_push_jobs').select('id')
        .eq('notice_id', noticeId).eq('timing', 'NOW')
        .in('state', ['PENDING', 'SENDING']).lte('scheduled_at', now).limit(1));
    return jobs.length > 0;
}

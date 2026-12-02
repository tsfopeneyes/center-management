import React from 'react';
import { getChallengeProgress } from '../../utils/challengeProgress';
import { isFreeParticipationChallenge } from '../../utils/challengeParticipation';

export default function ChallengeParticipantCards({ notice, participants, submissions, onSelect }) {
    const freeParticipation = isFreeParticipationChallenge(notice);
    const { total: totalMissions } = getChallengeProgress(notice);
    const compact = freeParticipation || totalMissions === 1;
    const cards = participants.map(challenger => {
        const participantSubmissions = freeParticipation ? [] : submissions.filter(item => item.participant_id === challenger.user_id);
        const { completed: completedCount, isSuccess, remaining: participantRemaining } = getChallengeProgress(notice, participantSubmissions);
        const name = challenger.users?.name?.replace('(guest)', '');

        if (compact) {
            return (
                <button key={challenger.user_id} type="button" onClick={() => onSelect(challenger)}
                    className="flex min-h-[62px] min-w-0 flex-col items-center justify-center gap-1.5 rounded-[13px] border border-[#E7D8C4] bg-white px-1.5 py-2 text-center hover:border-[#CF3A27]/40 hover:bg-[#FFFDF9] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#CF3A27]">
                    <span className="max-w-full break-words text-[13px] font-extrabold leading-[1.2] text-tossGrey850">
                        {name}
                    </span>
                    {freeParticipation || isSuccess ? <span className="whitespace-nowrap rounded-full bg-[#F8DF53] px-[7px] py-[3px] text-[10px] font-extrabold leading-[1.2] text-[#5A4610]">
                        챌린지 성공!
                    </span> : <span role="img" aria-label="미션 미완료" className="h-3 w-3 rounded-full border border-[#D9C8B2] bg-white"/>}
                </button>
            );
        }

        return (
            <button
                key={challenger.user_id}
                type="button"
                className="w-full px-4 py-3 flex items-center gap-3 cursor-pointer hover:bg-[#FFFDF9] transition-colors border border-[#E7D8C4] rounded-2xl bg-white text-left hover:border-[#CF3A27]/40 hover:shadow-toss-subtle"
                onClick={() => onSelect(challenger)}
            >
                <span className="text-xs font-black text-tossGrey850 truncate w-20 shrink-0">
                    {name}
                </span>
                {totalMissions <= 20 ? <span className="flex flex-1 flex-wrap gap-1" aria-label={`${completedCount}/${totalMissions} 완료`}>
                    {Array.from({ length: totalMissions }, (_, progressIndex) => <span key={progressIndex} className={`h-3 w-3 rounded-full border ${progressIndex < completedCount ? 'border-[#CF3A27] bg-[#CF3A27]' : 'border-[#D9C8B2] bg-white'}`}/>) }
                </span> : <span className="h-2 flex-1 overflow-hidden rounded-full bg-[#F4DDD4]"><span className="block h-full rounded-full bg-[#CF3A27]" style={{ width: `${totalMissions ? (completedCount / totalMissions) * 100 : 0}%` }}/></span>}
                <span className={`text-[10px] font-black px-2 py-1 rounded-full whitespace-nowrap ${
                    isSuccess
                        ? 'bg-[#F8DF53] text-[#5A4610]'
                        : 'bg-tossGrey50 text-tossGrey500'
                }`}>
                    {completedCount}/{totalMissions} {isSuccess ? '성공' : `진행 · ${participantRemaining}회 남음`}
                </span>
            </button>
        );
    });

    return compact ? <div className="grid grid-cols-[repeat(auto-fill,min(100%,104px))] gap-x-[7px] gap-y-2">{cards}</div> : cards;
}

export const PROGRAM_FEEDBACK_REMINDER = 'PROGRAM_FEEDBACK_REMINDER';
export const programFeedbackReminderPath = noticeId => '/p/' + encodeURIComponent(String(noticeId)) + '?feedback=1';
export const programFeedbackLoginPath = noticeId => '/?programLogin=' + encodeURIComponent(String(noticeId)) + '&feedback=1';

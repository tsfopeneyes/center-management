export function messageReadLabel(message, participants, userId, kind) {
    if (message.sender_id !== userId || message.revoked_at || !['TEXT', 'IMAGE'].includes(message.message_type)) return null;
    const sentAt = Date.parse(message.created_at);
    const recipients = participants.filter(member => member.user_id !== userId && Date.parse(member.joined_at) <= sentAt);
    if (!recipients.length) return null;
    const count = new Set(recipients.filter(member => Date.parse(member.last_read_at) >= sentAt).map(member => member.user_id)).size;
    return kind === 'GROUP' ? (count ? `읽음 ${count}명` : '안 읽음') : (count ? '읽음' : '안 읽음');
}

// Keep the receipt at the actual read boundary, even when newer messages are unread.
export function threadReadReceipt(messages, participants, userId, kind) {
    let unread = null;
    for (let i = messages.length - 1; i >= 0; i--) {
        const label = messageReadLabel(messages[i], participants, userId, kind);
        if (!label) continue;
        if (label !== '안 읽음') return { messageId: messages[i].id, label };
        unread ||= { messageId: messages[i].id, label };
    }
    return unread;
}

export function startsMessageGroup(previous, message) {
    if (!previous) return true;
    const day = value => new Intl.DateTimeFormat('en-CA', {timeZone: 'Asia/Seoul'}).format(new Date(value));
    return day(previous.created_at) !== day(message.created_at)
        || Date.parse(message.created_at) - Date.parse(previous.created_at) >= 30 * 60 * 1000;
}

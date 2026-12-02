import React from 'react';

export function balanceProgramHosts(hosts, rowCapacity = 5) {
    if (!hosts.length) return [];
    const capacity = Number.isInteger(rowCapacity) && rowCapacity > 0 ? rowCapacity : 5;
    const rowCount = Math.ceil(hosts.length / capacity);
    const base = Math.floor(hosts.length / rowCount);
    const extra = hosts.length % rowCount;
    let index = 0;
    return Array.from({ length: rowCount }, (_, row) => {
        const size = base + (row < extra ? 1 : 0);
        const items = hosts.slice(index, index + size);
        index += size;
        return items;
    });
}

export default function BalancedProgramHostRows({ hosts, className, nameClassName, renderAvatar }) {
    const rows = balanceProgramHosts(hosts);
    if (!rows.length) return null;
    const columns = rows[0].length;
    const wideAvatars = hosts.length <= 3;
    const basis = 'calc((100% - ' + (columns - 1) * 0.5 + 'rem) / ' + columns + ')';

    return (
        <div className={'flex w-full flex-col gap-4 px-3 py-4 sm:px-5 sm:py-5 ' + className}>
            {rows.map((row, i) => (
                <div key={i} className="flex min-w-0 items-start justify-center gap-2" data-host-row={row.length}>
                    {row.map(host => (
                        <div key={host.id} className="flex min-w-0 flex-initial flex-col items-center gap-1.5 text-center" style={{ flexBasis: basis }}>
                            {renderAvatar(host, wideAvatars ? 'w-12 h-12' : 'w-9 h-9 sm:w-10 sm:h-10', wideAvatars ? 20 : 16)}
                            <span className={'w-full whitespace-normal text-xs font-extrabold leading-snug [overflow-wrap:anywhere] ' + nameClassName + (wideAvatars ? ' sm:text-sm' : '')}>{host.name}</span>
                        </div>
                    ))}
                </div>
            ))}
        </div>
    );
}

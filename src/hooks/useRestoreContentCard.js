import { useEffect, useState } from 'react';
import { clearContentReturn, readContentReturn } from '../utils/contentProgramReturn';

export function useRestoreContentCard(scope, rows, setSelected) {
    const [restore, setRestore] = useState(() => readContentReturn(scope));
    useEffect(() => {
        if (!restore || !readContentReturn(scope)) return;
        const post = rows.find(row => String(row.id) === restore.id);
        if (!post) return;
        clearContentReturn(scope);
        setSelected(post);
    }, [rows, restore, scope, setSelected]);
    return { restore, clearRestore: () => { clearContentReturn(scope); setRestore(null); } };
}

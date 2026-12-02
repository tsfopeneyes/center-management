// This store connects tabs when the development preview only serves frontend files.
let database
function openDatabase() {
    if (!database) {
        database = new Promise((resolve, reject) => {
            const request = indexedDB.open('haifn-christmas-preview', 1)
            request.onupgradeneeded = () => {
                request.result.createObjectStore('settings')
                request.result.createObjectStore('drawings', { keyPath: 'id' })
            }
            request.onsuccess = () => resolve(request.result)
            request.onerror = () => reject(request.error)
        }).catch(error => {
            database = undefined
            throw error
        })
    }
    return database
}

function result(request) {
    return new Promise((resolve, reject) => {
        request.onsuccess = () => resolve(request.result)
        request.onerror = () => reject(request.error)
    })
}

async function withStores(writable, action) {
    const db = await openDatabase()
    const transaction = db.transaction(['settings', 'drawings'], writable ? 'readwrite' : 'readonly')
    const done = new Promise((resolve, reject) => {
        transaction.oncomplete = resolve
        transaction.onabort = () => reject(transaction.error)
    })
    const [value] = await Promise.all([
        action(transaction.objectStore('settings'), transaction.objectStore('drawings')),
        done,
    ])
    return value
}

const readMode = async settings => await result(settings.get('mode')) ?? 'live'

export const browserPreview = {
    mode: () => withStores(false, readMode),
    setMode: mode => withStores(true, settings => result(settings.put(mode, 'mode'))),
    submit: (id, image) => withStores(true, async (settings, drawings) => {
        const mode = await readMode(settings)
        if (mode === 'closed') throw new Error('christmas_submissions_closed')
        if (await result(drawings.getKey(id))) return
        await result(drawings.add({
            id,
            image,
            status: mode === 'review' ? 'pending' : 'published',
            created_at: new Date().toISOString(),
        }))
    }),
    list: manage => withStores(false, async (_, drawings) => {
        const rows = await result(drawings.getAll())
        return rows.filter(row => manage || row.status === 'published')
            .map(({ id, status, created_at }) => ({ id, status, created_at }))
            .sort((a, b) => b.created_at.localeCompare(a.created_at) || b.id.localeCompare(a.id))
    }),
    image: (id, manage) => withStores(false, async (_, drawings) => {
        const row = await result(drawings.get(id))
        return row && (manage || row.status === 'published') ? row.image : null
    }),
    setStatus: (id, status) => withStores(true, async (_, drawings) => {
        const row = await result(drawings.get(id))
        if (row) await result(drawings.put({ ...row, status }))
    }),
}

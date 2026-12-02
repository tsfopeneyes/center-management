import React, { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { QRCodeSVG } from 'qrcode.react'
import { CHRISTMAS_PATH, christmasApi, participationUrl } from './christmasApi'
import { renderFaceBackground } from './faceBackground'
import ChristmasIllustrations from './ChristmasIllustrations'
import { animateExhibition } from './exhibitionMotion'

const PAGE = 18
const sampleFaces = [1, 2].map(sample => ({ id: `sample-${sample}`, sample }))
export function ChristmasImage({ id, cache, manage = false, onReady }) {
    const [src, setSrc] = useState(() => cache.get(id))
    useEffect(() => {
        let mounted = true
        let retry
        async function load() {
            try {
                const cached = cache.get(id)
                const original = cached ?? await christmasApi.image(id, manage)
                const next = cached || manage || !original ? original
                    : await renderFaceBackground(original).catch(() => original)
                if (!mounted || !next) return
                cache.set(id, next)
                setSrc(next)
            } catch {
                if (mounted) retry = window.setTimeout(load, 2000)
            }
        }
        void load()
        return () => {
            mounted = false
            window.clearTimeout(retry)
        }
    }, [id, cache, manage])
    return src ? <img src={src} alt="참여자가 그린 얼굴" onLoad={() => onReady?.(id)} /> : null
}

function SampleFace({ variant }) {
    return <span className={`christmas-sample christmas-sample-${variant}`} aria-hidden="true">
        <i /><b /><em />
    </span>
}

function Face({ item, cache, onReady }) {
    const key = item.sample ?? Number.parseInt(item.id.slice(-2), 16)
    return <div className="christmas-face christmas-face-live"
        style={{ '--tilt': `${(key % 9) - 4}deg` }}>
        {item.sample ? <SampleFace variant={item.sample} />
            : <ChristmasImage key={item.id} id={item.id} cache={cache} onReady={onReady} />}
    </div>
}

export default function ChristmasScreen() {
    const cache = useRef(new Map())
    const previous = useRef(null)
    const motion = useRef(null)
    const screenRef = useRef(null)
    const [rows, setRows] = useState([])
    const [queue, setQueue] = useState([])
    const [active, setActive] = useState([])
    const [ready, setReady] = useState(null)
    const [retained, setRetained] = useState([])
    const [keepSamples, setKeepSamples] = useState(false)
    const [page, setPage] = useState(0)
    const [qr, setQr] = useState('')

    useEffect(() => {
        participationUrl().then(setQr).catch(() => setQr(new URL(CHRISTMAS_PATH, location.origin).href))
        let running = true
        let timer
        async function poll() {
            try {
                const next = await christmasApi.list()
                if (!running) return
                const ids = new Set(next.map(item => item.id))
                if (previous.current) {
                    const arrivals = next.filter(item => !previous.current.has(item.id)).reverse()
                    if (arrivals.length) setQueue(list => [...list, ...arrivals])
                }
                if (!previous.current) setKeepSamples(!next.length)
                previous.current = ids
                setRows([...next].reverse())
            } catch {
                // Leave the last successful exhibition view on screen.
            } finally {
                if (running) timer = window.setTimeout(poll, 1200)
            }
        }
        void poll()
        return () => {
            running = false
            window.clearTimeout(timer)
        }
    }, [])

    useEffect(() => {
        if (active.length || !queue.length) return
        const arrivals = queue.filter(item => rows.some(row => row.id === item.id))
        const [next, ...rest] = arrivals
        setQueue(rest)
        if (next) {
            setReady(null)
            setActive([next])
        }
    }, [rows, queue, active])

    const newest = active[0]
    function finishArrival(id) {
        setRetained(ids => ids.includes(id) ? ids : [...ids, id])
        setActive(list => list.filter(item => item.id !== id))
    }
    useEffect(() => {
        if (!newest) return undefined
        const timeout = window.setTimeout(() => finishArrival(newest.id), 8000)
        return () => window.clearTimeout(timeout)
    }, [newest])

    const floating = new Set([...queue.map(item => item.id), ...active.map(item => item.id), ...retained])
    const base = rows.filter(item => !floating.has(item.id))
    const pages = Math.max(1, Math.ceil(base.length / PAGE))
    const needsRotation = rows.length > PAGE || (keepSamples && rows.length > 0)
    useEffect(() => {
        if (active.length || queue.length || !needsRotation) return undefined
        const timer = window.setTimeout(() => {
            setKeepSamples(false)
            setRetained([])
            setPage(index => rows.length > PAGE ? (index + 1) % Math.ceil(rows.length / PAGE) : 0)
        }, 12000)
        return () => window.clearTimeout(timer)
    }, [active.length, queue.length, needsRotation, rows.length, page])

    const currentPage = page % pages
    const extras = new Set([...retained, ...active.map(item => item.id)])
    const items = [
        ...(keepSamples || !rows.length ? sampleFaces : []),
        ...base.slice(currentPage * PAGE, (currentPage + 1) * PAGE),
        ...rows.filter(item => extras.has(item.id)),
    ]
    const itemIds = JSON.stringify(items.map(item => item.id))
    useLayoutEffect(() => {
        const controller = animateExhibition(screenRef.current, finishArrival)
        motion.current = controller
        return () => { controller.stop(); motion.current = null }
    }, [])
    useLayoutEffect(() => {
        motion.current.sync(newest?.id, ready === newest?.id)
    }, [itemIds, newest?.id, ready, qr])

    return (
        <main ref={screenRef} className="christmas-screen">
            <ChristmasIllustrations exhibition />
            <header className="christmas-screen-header">
                <h1 aria-label="HAIFN Christmas">
                    <span className="christmas-title-brand">HAIFN</span>
                    <span className="christmas-title-word">Christmas</span>
                </h1>
            </header>
            <div className="christmas-wall" data-count={items.length} aria-label="얼굴 모아보기">
                {items.map(item => {
                    const arriving = item.id === newest?.id
                    return <button type="button" className="christmas-wall-cell" key={item.id} data-drawing={item.id}
                        aria-label="얼굴 부풀리기" disabled={arriving}>
                        <Face item={item} cache={cache.current} onReady={arriving ? setReady : undefined} />
                    </button>
                })}
            </div>
            {qr && <div className="christmas-qr">
                <QRCodeSVG value={qr} title="참여 페이지 QR 코드" size={160} marginSize={4} level="M" />
            </div>}
            <footer className="christmas-exhibition-name">JESUS, WHAT DO YOU WANT?</footer>
        </main>
    )
}

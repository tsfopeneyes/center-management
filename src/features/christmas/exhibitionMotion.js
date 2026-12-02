import { artworkMask, scaleMask, contactArea, bounce } from './artworkContact.js'
const PUFF_HOLD_MS = 5000
const PUFF_RELEASE_MS = 650
const THROW_SAMPLE_MS = 120
const THROW_BRAKE = 2.4
const ARRIVAL_POP = 430
const ARRIVAL_HOLD = 580
const ARRIVAL_SHRINK_END = 1410
const ARRIVAL_END = 1920
const easeOut = t => 1 - (1 - t) ** 3
const overlaps = (a, b) => Math.abs(a.x - b.x) < a.r + b.rx && Math.abs(a.y - b.y) < a.r + b.ry

export function animateExhibition(screen, onArrivalDone) {
    const header = screen.querySelector('header')
    const caption = screen.querySelector('.christmas-exhibition-name')
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)')
    let frame
    let drag = null
    let suppressedClick = null
    let last = 0
    let colliders = []
    let bodies = []
    let obstacles = []
    let width, height, arrivalId, arrivalReady

    function updateMask(body) {
        body.visibleMask = scaleMask(artworkMask(body.el), body.size)
        body.mask = body.visibleMask.map(([l, t, r, b]) => [l - 2, t - 2, r + 2, b + 2])
        body.bounds = [Math.min(...body.mask.map(r => r[0])), body.mask[0][1],
            Math.max(...body.mask.map(r => r[2])), body.mask[body.mask.length - 1][3]]
    }

    function render(body) {
        const width = body.baseSize + 'px'
        if (body.el.style.width !== width) body.el.style.width = width
        body.el.style.transform = 'translate(' + (body.x - body.baseSize / 2) + 'px,' +
            (body.y - body.baseSize / 2) + 'px) scale(' + body.size / body.baseSize + ')'
    }

    function paintScene() {
        for (const body of bodies) render(body)
    }

    function resizeBody(body, size) {
        body.size = size
        body.r = body.rx = body.ry = size * .54 + 5
        updateMask(body)
    }

    function layout() {
        const newWidth = screen.clientWidth, newHeight = screen.clientHeight
        if (!newWidth || !newHeight) return
        const oldWidth = width || newWidth, oldHeight = height || newHeight
        width = newWidth
        height = newHeight
        const root = screen.getBoundingClientRect()
        const qr = screen.querySelector('.christmas-qr')
        obstacles = [header, qr, caption].filter(Boolean).map(el => {
            const rect = el.getBoundingClientRect()
            const rx = rect.width / 2 + 6, ry = rect.height / 2 + (el === header ? height * .025 : 6)
            return { x: rect.left - root.left + rect.width / 2, y: rect.top - root.top + rect.height / 2,
                rx, ry, mask: [[-rx, -ry, rx, ry]], vx: 0, vy: 0, pinned: true }
        })
        const elements = [...screen.querySelectorAll('.christmas-illustration, .christmas-wall-cell')]
        const previous = new Map(bodies.map(body => [body.key, body]))
        const faceCount = elements.filter(el => el.dataset.drawing && el.dataset.drawing !== arrivalId).length
        const base = Math.min(width * .28, height * .23, Math.sqrt(width * height / (faceCount + 5)) * .61)
        const placeAgainst = [...obstacles]
        let ornament = 0
        const entries = elements.map((el, i) => ({ el, i, key: el.dataset.drawing || "decoration-" + ornament++ }))
        // Keep the live positions, sizes and velocity of every surviving item. Only new items need placement.
        for (const { key, el } of entries) {
            const body = previous.get(key)
            if (!body || body.el !== el) continue
            body.x = body.arrival ? width / 2 : body.x * width / oldWidth
            body.y = body.arrival ? height / 2 : body.y * height / oldHeight
            const sizeRatio = Math.min(width, height) / Math.min(oldWidth, oldHeight)
            if (sizeRatio !== 1) {
                body.baseSize *= sizeRatio
                if (body.arrival) body.arrival.peak *= sizeRatio
                resizeBody(body, body.size * sizeRatio)
            }
            if (!body.arrival) placeAgainst.push(body)
        }
        bodies = entries.map(({ el, i, key }) => {
            const old = previous.get(key)
            if (old?.el === el) return old
            const baseSize = el.dataset.drawing ? base : base * (.42 + i % 3 * .09)
            const angle = (i + 1) * 2.4, cruise = Math.min(width, height) * .026
            const body = { key, el, baseSize, cruise, vx: Math.cos(angle) * cruise, vy: Math.sin(angle) * cruise }
            if (key === arrivalId) {
                const clearance = height / 2 - (obstacles[0] ? obstacles[0].y + obstacles[0].ry : 0)
                const peak = Math.max(baseSize, Math.min(baseSize * 1.56, clearance * 1.7, width * .46))
                Object.assign(body, { x: width / 2, y: height / 2, pinned: true, arrival: { peak, at: null } })
                body.el.style.opacity = '0'
                body.el.style.zIndex = '2'
                resizeBody(body, baseSize * .24)
                return body
            }
            const x = width * ((.37 + i * .618) % 1), y = height * ((.53 + i * .414) % 1)
            resizeBody(body, baseSize)
            const available = (cx, cy) => {
                const c = { x: cx, y: cy, r: body.r }
                return cx >= c.r && cx <= width - c.r && cy >= c.r && cy <= height - c.r &&
                    !placeAgainst.some(other => overlaps(c, other))
            }
            Object.assign(body, { x, y })
            if (!available(x, y)) {
                let best = Infinity
                const stride = Math.max(8, body.r * .65)
                for (let cy = body.r; cy <= height - body.r; cy += stride) {
                    for (let cx = body.r; cx <= width - body.r; cx += stride) {
                        const distance = (cx - x) ** 2 + (cy - y) ** 2
                        if (distance < best && available(cx, cy)) { best = distance; body.x = cx; body.y = cy }
                    }
                }
            }
            placeAgainst.push(body)
            return body
        })
        colliders = [...bodies, ...obstacles]
        if (drag && !bodies.some(body => body.key === drag.key)) endDrag()
        paintScene()
    }

    function sync(id, ready) {
        arrivalId = id
        arrivalReady = ready
        for (const body of bodies) {
            if (body.arrival && body.key !== id) endArrival(body, false)
        }
        layout()
    }

    function endArrival(body, notify = true) {
        body.arrival = null
        body.pinned = false
        body.el.style.opacity = ''
        body.el.style.zIndex = ''
        resizeBody(body, body.baseSize)
        if (notify) onArrivalDone(body.key)
    }

    function stepArrival(body, now) {
        if (!arrivalReady) return false
        body.arrival.at ??= now
        const { at, peak } = body.arrival
        const elapsed = now - at
        if (reduced.matches || elapsed >= ARRIVAL_END) {
            body.joinUntil = reduced.matches ? 0 : now + 380
            endArrival(body)
            return true
        }
        const pop = easeOut(Math.min(1, elapsed / ARRIVAL_POP))
        const settle = easeOut(Math.max(0, Math.min(1, (elapsed - ARRIVAL_HOLD) / (ARRIVAL_SHRINK_END - ARRIVAL_HOLD))))
        const start = body.baseSize * .24
        const size = start + (peak - start) * pop - (peak - body.baseSize) * settle
        body.el.style.opacity = String(Math.min(1, elapsed / 145))
        if (Math.abs(body.size - size) > .02) resizeBody(body, size)
        return true
    }

    function inflate(event) {
        const button = event.target.closest('.christmas-wall-cell')
        if (button === suppressedClick && event.detail !== 0) { suppressedClick = null; return }
        suppressedClick = null
        const body = bodies.find(item => item.el === button)
        if (!body || button.disabled || body.pinned) return
        const now = performance.now()
        const factor = body.size / body.baseSize
        const previous = body.puff && now < body.puff.at + PUFF_HOLD_MS ? body.puff.to : factor
        body.puff = { from: factor, to: Math.min(2, previous + .15), at: now }
    }

    function startDrag(event) {
        if (drag || event.button !== 0) return
        const button = event.target.closest('.christmas-wall-cell')
        const body = bodies.find(item => item.el === button)
        if (!body || button.disabled || body.pinned) return
        const root = screen.getBoundingClientRect()
        suppressedClick = null
        drag = { id: event.pointerId, key: body.key, button, startX: event.clientX, startY: event.clientY,
            offsetX: body.x - (event.clientX - root.left), offsetY: body.y - (event.clientY - root.top),
            x: body.x, y: body.y, moved: false,
            samples: [{ x: event.clientX, y: event.clientY, t: performance.now() }] }
        if (button.setPointerCapture) {
            try { button.setPointerCapture(event.pointerId) } catch { /* The pointer may already be released. */ }
        }
    }

    function moveDrag(event) {
        if (!drag || drag.id !== event.pointerId) return
        if (!drag.moved && Math.hypot(event.clientX - drag.startX, event.clientY - drag.startY) < 5) return
        drag.moved = true
        const root = screen.getBoundingClientRect()
        drag.x = event.clientX - root.left + drag.offsetX
        drag.y = event.clientY - root.top + drag.offsetY
        const t = performance.now()
        drag.samples = drag.samples.filter(sample => t - sample.t <= THROW_SAMPLE_MS)
        drag.samples.push({ x: event.clientX, y: event.clientY, t })
        drag.button.classList.add('christmas-is-dragging')
    }

    function endDrag(event) {
        if (!drag || (event && event.pointerId !== drag.id)) return
        const current = drag
        drag = null
        current.button.classList.remove('christmas-is-dragging')
        if (current.moved) suppressedClick = current.button
        if (current.moved && event?.type === 'pointerup' && !reduced.matches) {
            const body = bodies.find(item => item.key === current.key)
            const newest = current.samples[current.samples.length - 1]
            const oldest = current.samples[0]
            if (body && newest.t > oldest.t && performance.now() - newest.t <= 85) {
                const seconds = Math.max(.028, (newest.t - oldest.t) / 1000)
                const vx = (newest.x - oldest.x) / seconds, vy = (newest.y - oldest.y) / seconds
                const speed = Math.hypot(vx, vy)
                if (speed > body.cruise) {
                    const scale = Math.min(1, Math.min(width, height) * 1.35 / speed)
                    body.vx = vx * scale
                    body.vy = vy * scale
                }
            }
        }
        if (current.button.hasPointerCapture?.(current.id)) {
            try { current.button.releasePointerCapture(current.id) } catch { /* Capture already ended. */ }
        }
    }

    function resizePuff(body, now) {
        if (!body.puff) return false
        const { from, to, at } = body.puff
        const elapsed = Math.max(0, now - at)
        const up = reduced.matches ? 1 : Math.min(1, elapsed / 230)
        const down = reduced.matches ? 1 : Math.min(1, (elapsed - PUFF_HOLD_MS) / PUFF_RELEASE_MS)
        const scale = elapsed < PUFF_HOLD_MS ? from + (to - from) * (1 - (1 - up) ** 3)
            : 1 + (to - 1) * (1 - down) ** 3
        if (elapsed >= PUFF_HOLD_MS && down === 1) body.puff = null
        const size = body.baseSize * scale
        if (Math.abs(size - body.size) < .02 && body.puff) return false
        resizeBody(body, size)
        return true
    }

    function tick(now) {
        const dt = Math.min((now - (last || now)) / 1000, .045)
        last = now
        let resized = false
        let finishing
        for (const body of bodies) {
            const arriving = !!body.arrival
            if (arriving ? stepArrival(body, now) : resizePuff(body, now)) resized = true
            if (arriving && !body.arrival) finishing = body
        }
        if (!reduced.matches || resized || drag?.moved) {
            for (const body of bodies) {
                if (body.pinned || body === finishing) continue
                if (drag?.moved && body.key === drag.key) {
                    body.x = drag.x
                    body.y = drag.y
                    continue
                }
                if (reduced.matches) continue
                body.x += body.vx * dt
                body.y += body.vy * dt
                const speed = Math.hypot(body.vx, body.vy)
                if (speed > body.cruise && body.cruise > 0) {
                    const ratio = (body.cruise + (speed - body.cruise) * Math.exp(-THROW_BRAKE * dt)) / speed
                    body.vx *= ratio
                    body.vy *= ratio
                }
            }
            const newcomer = finishing ?? bodies.find(body => body.arrival?.at != null)
                ?? bodies.find(body => body.joinUntil > now && drag?.key !== body.key)
            if (newcomer && (dt > 0 || reduced.matches)) {
                const obstacle = newcomer.pinned ? newcomer : { ...newcomer, pinned: true }
                for (const body of bodies) {
                    if (body === newcomer || !overlaps(body, newcomer)) continue
                    const dx = body.x - newcomer.x, dy = body.y - newcomer.y
                    if (contactArea(body.mask, newcomer.mask, dx, dy) > 0) {
                        bounce(body, obstacle, dx, dy, {
                            limit: reduced.matches ? Infinity : Math.min(width, height) * .24 * dt,
                            gentle: true,
                        })
                    }
                }
            }
            // Solve contacts at the same timestamp. A pile-up may need several passes.
            for (let pass = 0; pass < 12; pass++) {
                let corrected = false
                for (let i = 0; i < bodies.length; i++) {
                    const body = bodies[i]
                    if (body.pinned || body === newcomer) continue
                    const [left, top, right, bottom] = body.bounds
                    const x = Math.max(-left, Math.min(width - right, body.x))
                    const y = Math.max(-top, Math.min(height - bottom, body.y))
                    if (x !== body.x) {
                        body.vx = Math.sign(x - body.x) * Math.abs(body.vx)
                        body.x = x
                        corrected = true
                    }
                    if (y !== body.y) {
                        body.vy = Math.sign(y - body.y) * Math.abs(body.vy)
                        body.y = y
                        corrected = true
                    }
                    for (let j = i + 1; j < colliders.length; j++) {
                        const other = colliders[j]
                        if (other === newcomer || other.arrival || !overlaps(body, other)) continue
                        const dx = body.x - other.x, dy = body.y - other.y
                        if (contactArea(body.mask, other.mask, dx, dy) <= 0) continue
                        bounce(body, other, dx, dy)
                        corrected = true
                    }
                }
                if (!corrected) break
            }
            paintScene()
        }
        frame = requestAnimationFrame(tick)
    }
    function loaded(event) {
        const body = bodies.find(b => b.el.contains(event.target))
        if (body) { updateMask(body); paintScene() }
    }
    screen.addEventListener('click', inflate)
    screen.addEventListener('pointerdown', startDrag)
    window.addEventListener('pointermove', moveDrag)
    window.addEventListener('pointerup', endDrag)
    window.addEventListener('pointercancel', endDrag)
    screen.addEventListener('load', loaded, true)
    const observedQr = () => screen.querySelector('.christmas-qr')
    const observer = typeof ResizeObserver === 'function' ? new ResizeObserver(layout) : null
    if (observer) {
        for (const el of [screen, header, observedQr(), caption].filter(Boolean)) observer.observe(el)
    } else window.addEventListener('resize', layout)
    frame = requestAnimationFrame(tick)
    function stop() {
        endDrag()
        cancelAnimationFrame(frame)
        if (observer) observer.disconnect()
        else window.removeEventListener('resize', layout)
        screen.removeEventListener('load', loaded, true)
        screen.removeEventListener('click', inflate)
        screen.removeEventListener('pointerdown', startDrag)
        window.removeEventListener('pointermove', moveDrag)
        window.removeEventListener('pointerup', endDrag)
        window.removeEventListener('pointercancel', endDrag)
    }
    return { sync, stop }
}

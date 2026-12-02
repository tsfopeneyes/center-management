// Normalized horizontal runs retain gaps between antlers, limbs and separate decorations.
const resolution = 64
const cache = new WeakMap()
const fallback = [[-.5, -.5, .5, .5]]
const sample = Array.from({ length: 32 }, (_, i) => {
    const halfWidth = .31 * Math.sqrt(1 - ((i + .5) / 16 - 1) ** 2)
    return [-halfWidth, -.42 + i * .8 / 32, halfWidth, -.42 + (i + 1) * .8 / 32]
})
export function artworkMask(element) {
    const source = element.matches('canvas') ? element : element.querySelector('img')
    if (!source && element.querySelector('.christmas-sample')) return sample
    if (!source || (source.tagName === 'IMG' && !source.naturalWidth)) return fallback
    if (cache.has(source)) return cache.get(source)
    const canvas = document.createElement('canvas')
    canvas.width = canvas.height = resolution
    const ctx = canvas.getContext('2d', { willReadFrequently: true })
    let runs = []
    try {
        ctx.drawImage(source, 0, 0, resolution, resolution)
        const { data } = ctx.getImageData(0, 0, resolution, resolution)
        for (let y = 0; y < resolution; y++) {
            let start = -1
            for (let x = 0; x <= resolution; x++) {
                const opaque = x < resolution && data[(y * resolution + x) * 4 + 3] >= 40
                if (opaque && start < 0) start = x
                if (!opaque && start >= 0) {
                    runs.push([start / resolution - .5, y / resolution - .5,
                        x / resolution - .5, (y + 1) / resolution - .5])
                    start = -1
                }
            }
        }
    } catch { runs = fallback }
    if (runs.length) cache.set(source, runs)
    return runs.length ? runs : fallback
}

export function scaleMask(runs, size) {
    return runs.map(row => row.map(value => value * size))
}

// The rows are sorted vertically. Scan only strips that meet at this offset.
export function contactArea(a, b, dx, dy) {
    let area = 0, first = 0
    for (const [left, top, right, bottom] of a) {
        while (first < b.length && b[first][3] <= top + dy) first++
        for (let i = first; i < b.length && b[i][1] < bottom + dy; i++) {
            const other = b[i]
            const w = Math.min(right + dx, other[2]) - Math.max(left + dx, other[0])
            if (w > 0) area += w * (Math.min(bottom + dy, other[3]) - Math.max(top + dy, other[1]))
        }
    }
    return area
}

export function bounce(a, b, dx, dy, { limit = Infinity, gentle = false } = {}) {
    const probe = Math.max(1, a.size / resolution)
    let nx = contactArea(a.mask, b.mask, dx - probe, dy) - contactArea(a.mask, b.mask, dx + probe, dy)
    let ny = contactArea(a.mask, b.mask, dx, dy - probe) - contactArea(a.mask, b.mask, dx, dy + probe)
    if (!nx && !ny) { nx = dx || (dy ? 0 : 1); ny = dy }
    const length = Math.hypot(nx, ny)
    nx /= length
    ny /= length

    // Clear the current contact even when the pair is already moving apart.
    let low = 0, high = .5
    while (contactArea(a.mask, b.mask, dx + nx * high, dy + ny * high)) {
        low = high
        high *= 2
    }
    for (let i = 0; i < 5; i++) {
        const mid = (low + high) / 2
        if (contactArea(a.mask, b.mask, dx + nx * mid, dy + ny * mid)) low = mid
        else high = mid
    }
    const offset = Math.min(limit, (high + .12) / (b.pinned ? 1 : 2))
    a.x += nx * offset
    a.y += ny * offset
    if (!b.pinned) {
        b.x -= nx * offset
        b.y -= ny * offset
    }

    const approach = (a.vx - b.vx) * nx + (a.vy - b.vy) * ny
    if (approach < 0) {
        const impulse = approach * (gentle ? 1 : b.pinned ? 2 : 1)
        a.vx -= impulse * nx
        a.vy -= impulse * ny
        if (!b.pinned) {
            b.vx += impulse * nx
            b.vy += impulse * ny
        }
    }
    if (gentle) return
    for (const [body, direction] of [[a, 1], [b, -1]]) {
        if (body.pinned) continue
        const speed = Math.hypot(body.vx, body.vy)
        if (speed < body.cruise * .45) {
            body.vx = direction * nx * body.cruise * .55
            body.vy = direction * ny * body.cruise * .55
        }
    }
}
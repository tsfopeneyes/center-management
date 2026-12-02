import { drawChristmasMotif } from './ChristmasIllustrations'

const CARD_WIDTH = 1080
const CARD_HEIGHT = 1350
const CARD_NAME = 'HAIFN-CHRISTMAS-card.png'
const CARD_MOTIFS = [
    ['bauble', 'honey', 130, 182, 154, -.25], ['stocking', 'plum', 930, 208, 169, .22],
    ['sparkles', 'honey', 158, 542, 104, .15], ['sparkles', 'honey', 919, 580, 97, -.1],
    ['candy', 'berry', 140, 1070, 175, -.28], ['tree', 'sage', 929, 1084, 183, .19],
    ['snowman', 'sage', 116, 792, 93, -.14], ['bauble', 'berry', 968, 824, 91, .17],
    ['sparkles', 'honey', 302, 373, 70, -.16], ['candy', 'plum', 941, 409, 86, .24],
]

export function createChristmasShareCard(artwork) {
    const card = document.createElement('canvas')
    card.width = CARD_WIDTH
    card.height = CARD_HEIGHT
    const context = card.getContext('2d')
    const backdrop = context.createRadialGradient(530, 610, 105, 540, 675, 840)
    backdrop.addColorStop(0, '#33696d')
    backdrop.addColorStop(.59, '#215057')
    backdrop.addColorStop(1, '#122f36')
    context.fillStyle = backdrop
    context.fillRect(0, 0, CARD_WIDTH, CARD_HEIGHT)

    context.lineWidth = 3
    context.strokeStyle = '#ddbc7c'
    context.strokeRect(46, 46, CARD_WIDTH - 92, CARD_HEIGHT - 92)
    context.lineWidth = 1
    context.strokeRect(60, 60, CARD_WIDTH - 120, CARD_HEIGHT - 120)

    for (const [shape, tone, x, y, size, rotation] of CARD_MOTIFS) {
        context.save()
        context.translate(x, y)
        context.rotate(rotation)
        context.scale(size / 128, size / 128)
        context.translate(-64, -64)
        drawChristmasMotif(context, shape, tone)
        context.restore()
    }

    context.save()
    context.shadowColor = '#10272e90'
    context.shadowBlur = 22
    context.shadowOffsetY = 13
    context.drawImage(artwork, 148, 335, 784, 784)
    context.restore()

    context.textAlign = 'center'
    context.fillStyle = '#f6dfad'
    context.font = '700 38px Georgia, serif'
    context.fillText('H A I F N', CARD_WIDTH / 2, 193)
    context.fillStyle = '#fff2d4'
    context.font = '700 74px Georgia, serif'
    context.fillText('CHRISTMAS', CARD_WIDTH / 2, 282)
    context.font = 'italic 47px Georgia, serif'
    context.fillText('Merry Christmas', CARD_WIDTH / 2, 1180)
    context.fillStyle = '#f6dfad'
    context.font = '700 34px Georgia, serif'
    context.fillText('JESUS, WHAT DO YOU WANT?', CARD_WIDTH / 2, 1252)

    return new Promise((resolve, reject) => {
        card.toBlob(blob => {
            if (blob) resolve(new File([blob], CARD_NAME, { type: 'image/png' }))
            else reject(new Error('christmas_card_unavailable'))
        }, 'image/png')
    })
}

export async function shareChristmasCard(file) {
    const data = { files: [file] }
    if (navigator.share && navigator.canShare?.(data)) {
        try {
            await navigator.share(data)
            return 'shared'
        } catch (error) {
            if (error.name === 'AbortError') return 'cancelled'
        }
    }

    const link = document.createElement('a')
    const url = URL.createObjectURL(file)
    link.href = url
    link.download = file.name
    document.body.appendChild(link)
    link.click()
    link.remove()
    window.setTimeout(() => URL.revokeObjectURL(url), 60000)
    return 'downloaded'
}

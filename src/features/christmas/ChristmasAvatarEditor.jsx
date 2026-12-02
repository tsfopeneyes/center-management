import React, { useEffect, useRef, useState } from 'react'
import welcomeCharacter from './christmas-welcome-character.png'
import { ArrowRight, Check, ChevronLeft, ChevronRight, Circle, Eraser, Eye, Glasses, Minus, Paintbrush, Palette, ScanFace, Scissors, Send, Share2, Smile, Undo2 } from 'lucide-react'
import { christmasApi, drawingId } from './christmasApi'
import { AVATAR_PARTS, DEFAULT_AVATAR, HAIR_COLORS, drawAvatarPart, drawFaceAvatar } from './faceAvatars'
import ChristmasIllustrations, { EvergreenCorners } from './ChristmasIllustrations'
import { createChristmasShareCard, shareChristmasCard } from './christmasShareCard'

const SIZE = 480
const CATEGORY_ICONS = { face: Circle, eyes: Eye, brows: Minus, hair: Scissors, nose: ScanFace, mouth: Smile, accessory: Glasses, skin: Palette }
const PALETTE = [
    ['흰색', '#ffffff'], ['연분홍', '#ffd2df'], ['복숭아', '#ffceb2'], ['연노랑', '#fff0a0'],
    ['연두', '#d0e792'], ['민트', '#abe7cf'], ['하늘색', '#a8dbf5'], ['라벤더', '#d4b9f3'], ['연회색', '#bfc2c7'],
    ['검정', '#23201d'], ['분홍', '#ef78ad'], ['산호색', '#fa786d'], ['주황', '#f09546'],
    ['노랑', '#f4ce60'], ['초록', '#4c9a68'], ['청록', '#2eaaa4'], ['파랑', '#4d83d1'], ['보라', '#986acb'],
    ['차콜', '#585563'], ['자주', '#963b74'], ['빨강', '#d94d57'], ['벽돌색', '#a54737'],
    ['갈색', '#795245'], ['올리브', '#78924a'], ['숲색', '#226353'], ['남색', '#344c8c'],
]

async function flyOffScreen(face) {
    if (!face?.animate || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const { bottom, height } = face.getBoundingClientRect()
    const arc = Math.min(window.innerWidth * .12, 64)
    const flight = face.animate([
        { transform: 'none' },
        { offset: .28, transform: 'translateY(17px) rotate(-6deg) scale(1.08,.92)', easing: 'ease-in-out' },
        { offset: .54, transform: 'translateY(-22px) rotate(2deg) scale(.98,1.06)', easing: 'ease-in' },
        { offset: .78, transform: `translate(${arc * .35}px, -${height * .58}px) rotate(7deg) scale(.9,1.14)`, easing: 'ease-in' },
        { transform: `translate(${arc}px, -${bottom + 40}px) rotate(13deg) scale(.7,1.08)` },
    ], { duration: 920, fill: 'forwards' })
    try {
        await flight.finished
        face.style.visibility = 'hidden'
    } finally {
        flight.cancel()
    }
}
function drawMark(context, stroke, point, previous) {
    context.globalCompositeOperation = stroke.erasing ? 'destination-out' : 'source-over'
    context.fillStyle = context.strokeStyle = stroke.color
    context.lineWidth = stroke.width
    context.lineCap = 'round'
    context.beginPath()
    if (previous) {
        context.moveTo(...previous)
        context.lineTo(...point)
        context.stroke()
    } else {
        context.arc(...point, stroke.width / 2, 0, 2 * Math.PI)
        context.fill()
    }
}

function AvatarPreview({ avatar, size, label }) {
    const canvas = useRef(null)
    useEffect(() => {
        const context = canvas.current.getContext('2d')
        context.clearRect(0, 0, size, size)
        drawFaceAvatar(context, avatar, size)
    }, [avatar, size])
    return <canvas ref={canvas} width={size} height={size}
        role="img" aria-label={label} />
}

function PartPreview({ part, index, hairColor }) {
    const canvas = useRef(null)
    useEffect(() => {
        const context = canvas.current.getContext('2d')
        context.clearRect(0, 0, 112, 112)
        drawAvatarPart(context, part, index, 112, hairColor)
    }, [part, index, hairColor])
    return <canvas ref={canvas} width={112} height={112} aria-hidden="true" />
}

export default function ChristmasAvatarEditor() {
    const [session, setSession] = useState(0)
    return <AvatarSession key={session} onRestart={() => setSession(current => current + 1)} />
}

function AvatarSession({ onRestart }) {
    const submission = useRef(null)
    const sending = useRef(false)
    const previewFrame = useRef(null)
    const stageHeading = useRef(null)
    const paintCanvas = useRef(null)
    const activePointer = useRef(null)
    const strokes = useRef([])
    const [avatar, setAvatar] = useState(DEFAULT_AVATAR)
    const [step, setStep] = useState('welcome')
    const [partIndex, setPartIndex] = useState(0)
    const [page, setPage] = useState(0)
    const [hairPalette, setHairPalette] = useState(false)
    const [paintMode, setPaintMode] = useState(false)
    const [color, setColor] = useState('#d94d57')
    const [brushWidth, setBrushWidth] = useState(14)
    const [erasing, setErasing] = useState(false)
    const [strokeCount, setStrokeCount] = useState(0)
    const [mode, setMode] = useState(null)
    const [connectionError, setConnectionError] = useState(false)
    const [state, setState] = useState('ready')
    const [message, setMessage] = useState('')
    const [cardFile, setCardFile] = useState(null)
    const [cardUrl, setCardUrl] = useState('')
    useEffect(() => {
        if (!cardFile) { setCardUrl(''); return }
        const url = URL.createObjectURL(cardFile)
        setCardUrl(url)
        return () => URL.revokeObjectURL(url)
    }, [cardFile])
    const [shareMessage, setShareMessage] = useState('')
    const part = AVATAR_PARTS[partIndex]
    const painting = paintMode && state !== 'sending'

    useEffect(() => {
        if (step === 'welcome') return
        stageHeading.current?.focus({ preventScroll: true })
        window.scrollTo(0, 0)
    }, [step])

    useEffect(() => {
        let mounted = true
        let timer
        async function load() {
            try {
                const next = await christmasApi.mode()
                if (mounted) {
                    setMode(next)
                    setConnectionError(false)
                }
            } catch {
                if (mounted) {
                    setMode(null)
                    setConnectionError(true)
                }
            } finally {
                if (mounted) timer = window.setTimeout(load, 3000)
            }
        }
        void load()
        return () => {
            mounted = false
            window.clearTimeout(timer)
        }
    }, [])

    function invalidateSubmission() {
        submission.current = null
        setMessage('')
        setShareMessage('')
    }

    function isSelected(index) {
        if (part.key !== 'accessory') return avatar[part.key] === index
        return index === 0 ? avatar.accessory.length === 0 : avatar.accessory.includes(index)
    }

    function choose(index) {
        if (sending.current) return
        if (isSelected(index) && (part.key !== 'accessory' || index === 0)) return
        invalidateSubmission()
        setAvatar(current => {
            if (part.key !== 'accessory') return { ...current, [part.key]: index }
            if (index === 0) return { ...current, accessory: [] }
            const accessory = current.accessory.includes(index)
                ? current.accessory.filter(item => item !== index)
                : [...current.accessory, index]
            return { ...current, accessory }
        })
    }

    function chooseHairColor(index) {
        if (sending.current || avatar.hairColor === index) return
        invalidateSubmission()
        setAvatar(current => ({ ...current, hairColor: index }))
    }

    function addPoint(event) {
        const canvas = event.currentTarget
        const rect = canvas.getBoundingClientRect()
        const point = [
            (event.clientX - rect.left) * SIZE / rect.width,
            (event.clientY - rect.top) * SIZE / rect.height,
        ]
        const stroke = strokes.current[strokes.current.length - 1]
        const previous = stroke.points[stroke.points.length - 1]
        if (previous?.[0] === point[0] && previous[1] === point[1]) return
        stroke.points.push(point)
        drawMark(canvas.getContext('2d'), stroke, point, previous)
    }

    function startStroke(event) {
        if (!painting || activePointer.current !== null || event.button !== 0) return
        if (erasing && !strokes.current.length) return
        event.currentTarget.setPointerCapture(event.pointerId)
        activePointer.current = event.pointerId
        invalidateSubmission()
        strokes.current.push({ color, width: brushWidth, erasing, points: [] })
        addPoint(event)
        setStrokeCount(strokes.current.length)
    }

    function moveStroke(event) {
        if (painting && activePointer.current === event.pointerId) addPoint(event)
    }

    function endStroke(event) {
        if (activePointer.current === event.pointerId) activePointer.current = null
    }

    function undoStroke() {
        if (sending.current || activePointer.current !== null || !strokes.current.length) return
        strokes.current.pop()
        const context = paintCanvas.current.getContext('2d')
        context.clearRect(0, 0, SIZE, SIZE)
        for (const stroke of strokes.current) {
            stroke.points.forEach((point, index) => drawMark(context, stroke, point, stroke.points[index - 1]))
        }
        invalidateSubmission()
        setStrokeCount(strokes.current.length)
    }

    function finish() {
        if (activePointer.current !== null) return
        if (!submission.current) {
            const output = document.createElement('canvas')
            output.width = output.height = SIZE
            const context = output.getContext('2d')
            drawFaceAvatar(context, avatar, SIZE)
            context.drawImage(paintCanvas.current, 0, 0)
            const artwork = { id: drawingId(), image: output.toDataURL('image/png') }
            submission.current = artwork
            setCardFile(null)
            setShareMessage('')
            Promise.resolve().then(() => createChristmasShareCard(output)).then(file => {
                if (submission.current === artwork) setCardFile(file)
            }).catch(() => {
                if (submission.current === artwork) setShareMessage('공유용 카드를 만들지 못했어요.')
            })
        }
        setStep('done')
    }

    async function share() {
        if (!cardFile) return
        setShareMessage('')
        try {
            if (await shareChristmasCard(cardFile) === 'downloaded') {
                setShareMessage('카드 다운로드를 시작했어요. 저장한 이미지를 인스타그램에 올릴 수 있어요.')
            }
        } catch {
            setShareMessage('카드를 공유하지 못했어요. 다시 시도해 주세요.')
        }
    }

    async function send() {
        if (sending.current || !submission.current || !mode || mode === 'closed') return
        sending.current = true
        setState('sending')
        setMessage('')
        try {
            await flyOffScreen(previewFrame.current).catch(() => {})
            await christmasApi.submit(submission.current.id, submission.current.image)
            setState('sent')
        } catch (error) {
            if (error.message === 'christmas_submissions_closed') {
                setMode('closed')
                setMessage('지금은 접수가 닫혀 있어요.')
            } else {
                setMessage('보내지 못했어요. 잠시 후 다시 시도해 주세요.')
            }
            setState('ready')
            if (previewFrame.current) previewFrame.current.style.visibility = ''
        } finally {
            sending.current = false
        }
    }

    return (
        <main className="christmas-mobile" data-step={step} data-scene={step === 'welcome' || state === 'sent' ? 'ornaments' : undefined}>
            {(step === 'welcome' || state === 'sent') && <ChristmasIllustrations surround />}
            <section className="christmas-mobile-inner">
                {step !== 'edit' && state !== 'sending' && <EvergreenCorners />}
                {step === 'welcome' && <div className="christmas-welcome">
                    <h1 className="christmas-poster" aria-label="HAIFN CHRISTMAS">
                        <span className="christmas-poster-brand" aria-hidden="true">HAIFN</span>
                        <span className="christmas-poster-line" aria-hidden="true">CHRIST</span>
                        <span className="christmas-poster-line" aria-hidden="true">MAS<span className="christmas-poster-star">✳</span></span>
                    </h1>
                    <div className="christmas-welcome-avatar">
                        <img src={welcomeCharacter} alt="크리스마스 캐릭터" draggable={false} />
                    </div>
                    <div className="christmas-flow-actions">
                        <button className="christmas-send" type="button" onClick={() => setStep('edit')}>
                            시작하기 <ArrowRight size={17} aria-hidden="true" />
                        </button>
                    </div>
                </div>}
                {step !== 'welcome' && (
                    <div className="christmas-editor-workspace" role="region" aria-label="얼굴 꾸미기" tabIndex={-1} ref={step === 'edit' ? stageHeading : undefined} hidden={step !== 'edit'}>
                        <div className="christmas-preview-stage">
                            <EvergreenCorners />

                            <div className="christmas-avatar-preview">
                                <AvatarPreview avatar={avatar} size={SIZE} label="내 얼굴 미리보기" />
                                <canvas ref={paintCanvas} width={SIZE} height={SIZE}
                                    className="christmas-paint-canvas" data-active={painting}
                                    aria-hidden={!painting} aria-label={painting ? '자유 색칠 영역' : undefined}
                                    onPointerDown={startStroke} onPointerMove={moveStroke}
                                    onPointerUp={endStroke} onPointerCancel={endStroke} onLostPointerCapture={endStroke} />
                            </div>
                        </div>
                        <div className="christmas-editor-controls">
                            <div className="christmas-part-picker">
                                <div className="christmas-part-categories" role="group" aria-label="꾸미기 항목">
                                    {AVATAR_PARTS.map(({ key, label }, index) => {
                                        const Icon = CATEGORY_ICONS[key]
                                        return <button type="button" key={key} aria-pressed={!paintMode && !hairPalette && index === partIndex}
                                            onClick={() => { setPaintMode(false); setHairPalette(false); setPartIndex(index); setPage(0) }}>
                                            <Icon size={17} aria-hidden="true" />{label}
                                        </button>
                                    })}
                                    <button type="button" aria-pressed={hairPalette} onClick={() => { setPaintMode(false); setHairPalette(true) }}>
                                        <Palette size={17} aria-hidden="true" />머리색
                                    </button>
                                    <button type="button" aria-pressed={paintMode} onClick={() => { setHairPalette(false); setPaintMode(true) }}>
                                        <Paintbrush size={17} aria-hidden="true" />자유 색칠
                                    </button>
                                </div>
                                {!paintMode && hairPalette && (
                                    <div className="christmas-paint-palette christmas-hair-colors" role="group" aria-label="머리색">
                                        {HAIR_COLORS.map(([label, value], index) => (
                                            <button key={value} type="button" aria-label={label} title={label} aria-pressed={avatar.hairColor === index}
                                                disabled={state === 'sending'} style={{ '--swatch': value }} onClick={() => chooseHairColor(index)} />
                                        ))}
                                    </div>
                                )}
                                {paintMode ? (
                                    <fieldset className="christmas-paint-tools" disabled={state === 'sending'} aria-label="색칠 도구">

                                        <div className="christmas-paint-palette christmas-free-colors" role="group" aria-label="펜 색">
                                            {PALETTE.map(([label, value]) => (
                                                <button key={value} type="button" aria-label={label} aria-pressed={!erasing && color === value}
                                                    style={{ '--swatch': value }} onClick={() => { setColor(value); setErasing(false) }} />
                                            ))}
                                            <label className="christmas-custom-color" title="직접 색 고르기">
                                                <input type="color" value={color} aria-label="직접 색 고르기"
                                                    onClick={() => setErasing(false)}
                                                    onChange={event => { setColor(event.target.value); setErasing(false) }} />
                                            </label>
                                        </div>
                                        <div className="christmas-paint-actions">
                                            <label>굵기
                                                <select value={brushWidth} onChange={event => setBrushWidth(Number(event.target.value))}>
                                                    <option value={6}>가는 선</option>
                                                    <option value={14}>보통 선</option>
                                                    <option value={28}>굵은 선</option>
                                                </select>
                                            </label>
                                            <button type="button" aria-pressed={erasing} onClick={() => setErasing(!erasing)}><Eraser size={15} aria-hidden="true" /> 지우개</button>
                                            <button type="button" disabled={!strokeCount} onClick={undoStroke}><Undo2 size={15} aria-hidden="true" /> 되돌리기</button>
                                        </div>
                                    </fieldset>
                                ) : (
                                    !hairPalette && <><div key={part.key} className="christmas-part-choices" role="group" aria-label={`${part.label} 선택`}>
                                        {part.choices.slice(page * 8, page * 8 + 8).map((label, position) => {
                                            const index = page * 8 + position
                                            return (
                                            <button type="button" key={label} aria-label={label}
                                                disabled={state === 'sending'} aria-pressed={isSelected(index)}
                                                onClick={() => choose(index)}>
                                                {part.swatches
                                                    ? <span className="christmas-skin-swatch" style={{ background: part.swatches[index] }} aria-hidden="true" />
                                                    : <PartPreview part={part.key} index={index} hairColor={part.key === 'hair' ? avatar.hairColor : undefined} />}

                                            </button>
                                        )})}
                                    </div>
                                    </>
                                )}
                            </div>
                            <footer className="christmas-editor-footer">
                                    <div className="christmas-choice-pages" role="group" aria-label="선택지 넘기기">
                                        <button type="button" aria-label="이전 선택지" disabled={paintMode || hairPalette || page === 0} onClick={() => setPage(page - 1)}><ChevronLeft size={21} aria-hidden="true" /></button>
                                        <button type="button" aria-label="다음 선택지" disabled={paintMode || hairPalette || (page + 1) * 8 >= part.choices.length} onClick={() => setPage(page + 1)}><ChevronRight size={21} aria-hidden="true" /></button>
                                    </div>
                                <button className="christmas-send" type="button" onClick={finish}>
                                    완성 <Check size={17} aria-hidden="true" />
                                </button>
                            </footer>
                        </div>
                    </div>
                )}
                {step === 'done' && (
                    <div className="christmas-finish" data-state={state}>
                        {state !== 'sent' && <>
                            <h1 ref={stageHeading} tabIndex={-1}>DONE!</h1>
                            <div className="christmas-finish-art">
                                <img ref={previewFrame} src={submission.current.image} alt="내가 완성한 얼굴" />
                            </div>
                        </>}
                        <div className="christmas-flow-actions">
                            {state !== 'sent' && <>
                                <button className="christmas-send" type="button" onClick={send} disabled={!mode || mode === 'closed'}>
                                    {mode === 'closed' ? '접수 종료' : 'TV에 전송하기'} <Send size={17} aria-hidden="true" />
                                </button>
                                {(message || connectionError) && <p role="status">{message || '다시 연결하고 있어요.'}</p>}
                            </>}
                            {state === 'sent' && cardUrl && <div className="christmas-card-gift">
                                <div className="christmas-gift-bow" aria-hidden="true" />
                                <img className="christmas-souvenir" src={cardUrl} alt="내 얼굴로 만든 크리스마스 카드" />
                            </div>}
                            <button className="christmas-share" type="button" onClick={share} disabled={!cardFile || state === 'sending'}>
                                카드 공유하기 <Share2 size={16} aria-hidden="true" />
                            </button>
                            {shareMessage && <p role="status">{shareMessage}</p>}
                            {state === 'sent' && <button className="christmas-edit-again" type="button" onClick={onRestart}>처음으로</button>}
                            {state !== 'sent' && <button className="christmas-edit-again" type="button" onClick={() => setStep('edit')}>다시 꾸미기</button>}
                        </div>
                    </div>
                )}
            </section>
            {step === 'welcome' && <footer className="christmas-exhibition-name">JESUS, WHAT DO YOU WANT?</footer>}
        </main>
    )
}

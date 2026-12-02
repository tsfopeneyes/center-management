import React, { useEffect, useRef, useState } from 'react';
import './ConnectionLoading.css';

function WalkingCharacters() {
    const originals = useRef(null);
    const canvas = useRef(null);
    const [animated, setAnimated] = useState(false);

    useEffect(() => {
        const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
        const image = originals.current;
        if (motion.matches || !image.decode || !window.Path2D) return;
        let active = true;
        let frame;
        let observer;
        Promise.all([import('./connectionRunnerMotion'), image.decode()]).then(([{ paintWalkingPair }]) => {
            if (!active || motion.matches || !canvas.current?.getContext('2d')) return;
            const surface = canvas.current;
            let trackWidth, spriteWidth;
            function measure() {
                trackWidth = surface.parentElement.clientWidth;
                spriteWidth = surface.getBoundingClientRect().width;
            }
            measure();
            observer = new ResizeObserver(measure);
            observer.observe(surface.parentElement);
            const start = performance.now();
            function paint(now) {
                paintWalkingPair(surface, image, now - start, trackWidth, spriteWidth);
                frame = requestAnimationFrame(paint);
            }
            paint(start);
            setAnimated(true);
        }).catch(() => {});
        return () => {
            active = false;
            cancelAnimationFrame(frame);
            observer?.disconnect();
        };
    }, []);

    return (
        <div className={`connection-runners${animated ? ' connection-runners--animated' : ''}`} aria-hidden="true">
            <div className="connection-runners__originals">
                <img ref={originals} src="/brand/center/runners/didi-dum-walk.png" alt="" width="256" height="188" />
            </div>
            <canvas ref={canvas} width="400" height="315" />
        </div>
    );
}

export default function ConnectionLoading() {
    const [visible, setVisible] = useState(false);

    useEffect(() => {
        const timer = window.setTimeout(() => setVisible(true), 300);
        return () => window.clearTimeout(timer);
    }, []);

    return (
        <div role="status" aria-label="접속 중" className="connection-loading">
            {visible && <WalkingCharacters />}
        </div>
    );
}



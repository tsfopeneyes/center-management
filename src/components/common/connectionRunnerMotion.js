const width = 370;
const height = 272;
const period = 460;
const speed = 200 / period;


// Coordinates follow the shared shoulder-to-shoulder illustration.
const walkers = [
    { hip: [87, 199], offset: 0, farUpper: '#efda34', farPants: '#69acca', outsole: '#c4ad0a', floor: 250, pants: '#85c9e7', upper: '#f7e23a' },
    { hip: [235, 236], offset: 0.035, farUpper: '#7cbfdc', farPants: '#e1c930', outsole: '#23a5cc', floor: 284, pants: '#f7e23a', upper: '#85c9e7' },
];

const torso = new Path2D(
    'M0 0H370V245H333V194Q325 234 299 249Q274 266 243 260' +
    'Q213 260 193 248Q165 232 151 215Q120 230 76 220' +
    'Q44 215 27 188Q14 166 17 133L0 132Z'
);
const shoeCutouts = new Path2D(
    'M0 154Q27 149 40 155Q59 160 70 172L72 241H0Z ' +
    'M136 196Q146 186 171 187Q189 187 198 201L202 273H135Z ' +
    'M276 270Q295 258 309 244L315 274H276Z'
);

function drawBody(ctx, image) {
    ctx.save();
    ctx.clip(torso);
    ctx.save();
    ctx.clip(shoeCutouts);
    ctx.fillStyle = walkers[0].upper;
    ctx.fillRect(0, 150, 75, 92);
    ctx.fillStyle = walkers[1].upper;
    ctx.fillRect(135, 186, 68, 89);
    ctx.restore();
    // Restore the flat trouser material hidden behind the original raised soles.
    ctx.fillStyle = walkers[0].pants;
    ctx.fill(new Path2D('M18 136Q44 168 83 173L165 174L155 216Q114 234 70 219Q22 213 18 159Z'));
    ctx.fillStyle = walkers[1].pants;
    ctx.fill(new Path2D('M143 175Q163 192 194 201Q259 226 333 194Q316 251 268 261Q184 270 145 222Z'));
    const visible = new Path2D('M0 0H370V272H0Z');
    visible.addPath(shoeCutouts);
    ctx.clip(visible, 'evenodd');
    ctx.drawImage(image, 0, 0, width, height);
    ctx.restore();
}

// One full step for a single leg. The other leg starts half a cycle later.
// Each drawing locates the knee and contact point, then specifies the visible
// shoe width, height, tilt and how much of its underside faces the viewer.
const poses = [
    // phase, knee x/y, shoe x, bottom above ground, width, height, tilt, sole
    [0,    -32,  7, -54,  0, 54, 81, -0.08, 0.92], // heel reaches forward
    [0.12, -30, 26, -30,  0, 68, 45,  0.00, 0.44], // weight settles
    [0.26, -12, 30,  -2,  0, 70, 34,  0.00, 0.16], // body passes over this shoe
    [0.40,  10, 29,  26,  0, 66, 34, -0.14, 0.12],
    [0.54,  28, 21,  54,  0, 55, 44, -0.48, 0.18], // push off the toe
    [0.66,  -1, 14,  42, 16, 50, 49, -0.64, 0.24], // heel folds up behind
    [0.76, -29,  5,   6, 19, 53, 45, -0.24, 0.32], // knee leads past support leg
    [0.87, -42, -3, -36, 13, 52, 62,  0.08, 0.70],
    [1,    -32,  7, -54,  0, 54, 81, -0.08, 0.92],
];

// Periodic, shape-preserving tangents ease the swing through each drawn pose.
// The contact foot advances locally at exactly the group's travel speed.
const tangents = poses.map((row, index) => {
    const prev = poses[index === 0 ? poses.length - 2 : index - 1];
    const next = poses[index === poses.length - 1 ? 1 : index + 1];
    const before = row[0] - prev[0] + (index === 0 ? 1 : 0);
    const after = next[0] - row[0] + (index === poses.length - 1 ? 1 : 0);
    return row.slice(1).map((value, i) => {
        if (i === 2 && (row[0] <= 0.54 || row[0] === 1)) return speed * period;
        const incoming = (value - prev[i + 1]) / before;
        const outgoing = (next[i + 1] - value) / after;
        return incoming * outgoing > 0 ? 2 / (1 / incoming + 1 / outgoing) : 0;
    });
});

function samplePose(phase) {
    const end = poses.findIndex(row => row[0] > phase);
    const a = poses[end - 1], b = poses[end];
    const span = b[0] - a[0];
    const t = (phase - a[0]) / span;
    const blend = t * t * (3 - 2 * t);
    return a.slice(1).map((value, i) => value + (b[i + 1] - value) * blend +
        span * t * (1 - t) * ((1 - t) * tangents[end - 1][i] - t * tangents[end][i]));
}
const shoeOutline = new Path2D(
    'M-.46 -.62C-.48 -.89 -.32 -1 .01 -1C.32 -1 .50 -.85 .52 -.57' +
    'C.55 -.27 .45 -.02 .18 0C-.14 .025 -.35 -.035 -.44 -.24Q-.51 -.44 -.46 -.62Z'
);
const soleOutline = new Path2D(
    'M-.46 -.59C-.46 -.85 -.34 -.98 -.08 -.99C.21 -1.01 .35 -.85 .36 -.58' +
    'C.38 -.29 .33 -.09 .15 -.03C-.12 .045 -.33 -.06 -.42 -.28Q-.48 -.44 -.46 -.59Z'
);

function drawLeg(ctx, walker, pose, far, bob, foreground) {
    const [kx, ky, footX, lift, sw, sh, angle, sole] = pose;
    const [hipX, hipY] = walker.hip;
    const lane = far ? 12 : -4;
    const x = hipX + footX + lane;
    const ground = walker.floor - (far ? 4 : 0);
    const y = ground - lift;
    const ankleX = x + sw * 0.25;
    const ankleY = y - sh * 0.35;
    ctx.save();
    if (!foreground) {
        ctx.strokeStyle = far ? walker.farPants : walker.pants;
        ctx.lineCap = ctx.lineJoin = 'round';
        ctx.lineWidth = far ? 23 : 28;
        ctx.beginPath();
        ctx.moveTo(hipX + lane, hipY - 4 + bob);
        ctx.quadraticCurveTo(hipX + lane + kx, hipY + ky + bob, ankleX, ankleY);
        ctx.stroke();
        ctx.restore();
        return;
    }
    ctx.translate(x, y);
    ctx.rotate(angle);
    ctx.scale(sw, sh);
    ctx.fillStyle = far ? walker.farUpper : walker.upper;
    ctx.fill(shoeOutline);
    ctx.clip(shoeOutline);
    ctx.translate(-0.04, 0);
    ctx.scale(1, sole);
    ctx.fillStyle = walker.outsole;
    ctx.fill(soleOutline);
    ctx.restore();
}

export function paintWalkingPair(canvas, image, elapsed, trackWidth, spriteWidth) {
    const ctx = canvas.getContext('2d');
    const scale = spriteWidth / canvas.width;
    // The first animation-frame timestamp can precede the time captured during setup.
    const time = Math.max(0, elapsed);
    const distance = speed * time * scale;
    const x = trackWidth - (distance % (trackWidth + spriteWidth));
    canvas.style.transform = `translateX(${x}px)`;
    const phase = time / period;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.translate(15, 15);
    const beat = 2 * Math.PI * phase;
    const bob = 3.6 * Math.sin(2 * beat - 0.16);
    const tilt = 0.022 * Math.sin(beat - 0.10);
    const legs = walkers.flatMap(walker => [true, false].map(far => {
        const legPhase = (phase + walker.offset + (far ? 0.5 : 0)) % 1;
        return {walker, far, pose: samplePose(legPhase)};
    }));
    // Keep limbs behind the torso and shoes in a stable back-to-front order.
    for (const leg of legs) {
        drawLeg(ctx, leg.walker, leg.pose, leg.far, bob, false);
    }
    ctx.save();
    ctx.translate(182, 195 + bob);
    ctx.rotate(tilt);
    ctx.translate(-182, -195);
    drawBody(ctx, image);
    ctx.restore();
    for (const leg of legs) {
        drawLeg(ctx, leg.walker, leg.pose, leg.far, bob, true);
    }
}



import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { setTimeout as wait } from 'node:timers/promises';

const root = new URL('../', import.meta.url);
const site = 'https://app.schoolchurchimpact.org';
const project = 'sci-center-6f265';
const cli = 'node_modules/firebase-tools/lib/bin/firebase.js';
const mode = process.argv[2] ?? '--verify-only';
const read = path => readFileSync(new URL(path, root));
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const assetNames = text => [...text.matchAll(/(?:\/assets\/|\.\/|["'])((?:[\w-]+\.)+[\w-]+\.(?:js|css))(?=["'])/g)].map(m => m[1]);

let stage = 'target';
let release = 'not-attempted';
function nodeStep(args, timeout = 300000) {
    const outcome = spawnSync(process.execPath, args, { cwd: fileURLToPath(root), stdio: 'inherit', timeout, windowsHide: true });
    if (outcome.error || outcome.status !== 0) {
        const signal = outcome.error?.code ?? outcome.signal ?? outcome.status;
        throw new Error('Step failed (' + signal + '): ' + args[0]);
    }
}

function inspectBuild() {
    const html = read('dist/index.html').toString('utf8');
    const entries = [...html.matchAll(/(?:src|href)=["'](\/assets\/[^"']+\.(?:js|css))["']/g)].map(m => m[1]);
    const entry = html.match(/src="(\/assets\/index\.[\w-]+\.js)"/)?.[1];
    if (!entry) throw new Error('No app entry found in dist/index.html.');
    const resolved = new Map();
    const queue = [...new Set(entries)];
    while (queue.length) {
        const name = queue.shift();
        if (resolved.has(name)) continue;
        let bytes;
        try { bytes = read('dist' + name); }
        catch (err) { if (err.code === 'ENOENT' && !entries.includes(name)) continue; throw err; }
        resolved.set(name, bytes);
        if (/\.js$/.test(name)) {
            for (const item of assetNames(bytes.toString('utf8'))) {
                const path = '/assets/' + item;
                if (!resolved.has(path)) queue.push(path);
            }
        }
    }
    const candidates = [...resolved.keys()];
    const essential = ['AdminDashboard', 'StudentDashboard'];
    const focus = ['DirectMessagesModal', 'VisitProgramPrompt', 'PublicProgramDetail'];
    const picked = new Set(entries);
    for (const name of [...essential, ...focus]) {
        const path = candidates.find(path => path.split('/').at(-1).startsWith(name + '.'));
        if (path) picked.add(path);
        else if (essential.includes(name)) throw new Error('Could not resolve required live chunk from the build: ' + name);
    }
    return { entry, assets: [...picked].map(name => [name, resolved.get(name)]), count: resolved.size };
}

async function fetchBytes(path, nonce) {
    const url = new URL(path, site);
    url.searchParams.set('release_verify', nonce);
    const response = await fetch(url, {
        redirect: 'error',
        headers: { 'cache-control': 'no-cache' },
        signal: AbortSignal.timeout(16000)
    });
    if (!response.ok) throw new Error(path + ' HTTP ' + response.status);
    return Buffer.from(await response.arrayBuffer());
}

async function verifyLive() {
    const { entry, assets, count } = inspectBuild();
    console.log('Local build: ' + count + ' linked code/style files; checking ' + assets.length + ' live assets.');
    let lastError;
    for (let attempt = 0; attempt < 3; attempt++) {
        if (attempt) await wait(attempt * 3000);
        const nonce = String(Date.now());
        try {
            const pages = ['/', '/student', '/admin', '/2026christmas'];
            for (const path of pages) {
                const html = (await fetchBytes(path, nonce)).toString('utf8');
                if (!html.includes(entry)) throw new Error('Stale app entry on ' + path);
            }
            const results = await Promise.allSettled(assets.map(async ([path, expected]) => {
                if (hash(await fetchBytes(path, nonce)) !== hash(expected)) throw new Error('Hash mismatch: ' + path);
                return path;
            }));
            const failures = results.filter(result => result.status === 'rejected');
            if (failures.length) throw new Error(failures.map(item => item.reason.message).join('; '));
            console.log('Verified live routes: ' + pages.join(', '));
            for (const result of results) console.log('Verified live: ' + result.value);
            return;
        } catch (error) { lastError = error; }
    }
    throw lastError;
}

try {
    if (!['--deploy','--verify-only'].includes(mode) || process.argv.length > 3) throw new Error('Use --verify-only or, for an explicitly authorized Hosting deployment, --deploy.');
    if (JSON.parse(read('.firebaserc')).projects?.default !== project) throw new Error('Wrong Firebase project.');
    const hosting = JSON.parse(read('firebase.json')).hosting;
    if (hosting?.site !== project || hosting?.public !== 'dist') throw new Error('Wrong Firebase site or output directory.');
    if (mode === '--deploy') {
        stage = 'access';
        nodeStep(['scripts/work-ops-preflight.mjs', 'hosting']);
        stage = 'account-auth-preflight';
        nodeStep(['--env-file-if-exists', '.env', 'scripts/check-account-auth-readiness.mjs'], 40000);
        stage = 'local-tests';
        for (const script of ['test-dm-presentation.mjs', 'test-visit-program-prompts.mjs', 'test-baseline.mjs']) {
            nodeStep(['scripts/' + script]);
        }
        stage = 'firebase-hosting-deploy';
        release = 'attempted';
        nodeStep([cli,'deploy','--only','hosting','--project',project,'--non-interactive'], 600000);
        release = 'firebase-success';
    }
    stage = 'live-verification';
    await verifyLive();
    console.log('Hosting release verified. Supabase and GitHub were not modified.');
} catch (error) {
    console.error('Release stopped: stage=' + stage + ', state=' + release + '. ' + error.message);
    if (release === 'firebase-success' || release === 'attempted') console.error('Check live state with --verify-only before retrying any deployment.');
    process.exitCode = 1;
}

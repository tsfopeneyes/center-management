import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const project = 'erecqalsxoxrufggvmcc';
const hosting = 'sci-center-6f265';
const scope = process.argv[2] ?? 'bot';
const read = (path) => readFileSync(new URL('../' + path, import.meta.url), 'utf8');
const exists = (path) => existsSync(new URL('../' + path, import.meta.url));

function run(executable, args, diagnosis, windowsCommand) {
    const onWindows = process.platform === 'win32' && windowsCommand;
    const outcome = onWindows
        ? spawnSync(process.env.ComSpec || 'cmd.exe', ['/d', '/s', '/c', windowsCommand], { cwd: root, encoding: 'utf8', timeout: 45000, windowsHide: true, windowsVerbatimArguments: true })
        : spawnSync(executable, args, { cwd: root, encoding: 'utf8', timeout: 45000, windowsHide: true });
    if (outcome.error || outcome.status !== 0) {
        let signal = (outcome.stderr || '').split('\n').filter((line) => !line.includes('"_tag":"Help"')).join(' ');
        try { signal += ' ' + (JSON.parse(outcome.stdout)?.error?.message || ''); } catch { /* no CLI error payload */ }
        const kind = outcome.error?.code === 'ETIMEDOUT' ? 'timeout'
            : /not logged|unauthorized|access token not provided|LoginRequiredError|token.*(expired|invalid)|(?:HTTP|status)\s*401|auth.*expired/i.test(signal) ? 'authentication'
            : /403|forbidden|permission denied/i.test(signal) ? 'permission'
            : /ENOTFOUND|EAI_AGAIN|ECONN|network|connect|fetch failed/i.test(signal) ? 'network'
            : /failed to parse config|invalid keys/i.test(signal) ? 'config'
            : 'command';
        throw new Error(diagnosis + ' [' + kind + '].');
    }
    try { return JSON.parse(outcome.stdout.replace(/^\uFEFF/, '').trim()); }
    catch { throw new Error(diagnosis + ' [unexpected output].'); }
}

try {
    if (!['bot','database','hosting'].includes(scope)) throw new Error('Use: node scripts/work-ops-preflight.mjs [bot|database|hosting]');
    if (!exists('.firebaserc') || !exists('supabase/functions/slack-tsf/index.ts')) throw new Error('Wrong checkout: use the connected SCI CENTER repo.');
    if (scope === 'hosting') {
        if (JSON.parse(read('.firebaserc')).projects?.default !== hosting) throw new Error('Unexpected Firebase target. Stop.');
        const cli = 'node_modules/firebase-tools/lib/bin/firebase.js';
        if (!exists(cli)) throw new Error('Local Firebase CLI missing: install repository dependencies.');
        const info = run(process.execPath, [cli,'hosting:sites:get',hosting,'--project',hosting,'--json','--non-interactive'], 'Firebase Hosting site access check failed');
        const expectedName = 'projects/' + hosting + '/sites/' + hosting;
        const expectedUrl = 'https://' + hosting + '.web.app';
        if (info.result?.name !== expectedName || info.result?.defaultUrl !== expectedUrl) throw new Error('Expected Firebase Hosting site not visible with current access.');
        console.log('OK: Firebase Hosting access (' + hosting + '). No deployment performed.');
    } else {
        const link = 'supabase/.temp/project-ref';
        if (exists(link) && read(link).trim() !== project) throw new Error('Supabase local link points elsewhere. Do not relink or reauthenticate automatically.');
        const prefix = ['--yes','supabase@3.4.0'];
        const remote = '--remote=' + project;
        const query = 'select 1 as ready';
        if (scope === 'database') {
            const info = run('npx', [...prefix,'db','query',remote,'--read-only',query],
                'Supabase database read check failed', 'npx.cmd --yes supabase@3.4.0 db query ' + remote + ' --read-only "' + query + '"');
            if (Number(info.rows?.[0]?.ready) !== 1) throw new Error('Unexpected database result.');
            console.log('OK: SCHOOLCHURCH (' + project + ') DB read access. No change performed.');
        } else {
            const info = run('npx', [...prefix,'functions','list',remote,'--output-format','json'],
                'Supabase functions check failed', 'npx.cmd --yes supabase@3.4.0 functions list ' + remote + ' --output-format json');
            const bot = (info.functions ?? []).find((item) => item.slug === 'slack-tsf' && item.status === 'ACTIVE');
            if (info.target?.project_ref !== project || !bot) throw new Error('Unexpected target or inactive slack-tsf.');
            console.log('OK: SCHOOLCHURCH (' + project + '), slack-tsf v' + bot.version + ' ACTIVE. No change performed.');
        }
    }
} catch (err) {
    console.error('Preflight: ' + err.message);
    process.exitCode = 1;
}


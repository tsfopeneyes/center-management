import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parse } from '@babel/parser';
import traverseModule from '@babel/traverse';

const traverse = traverseModule.default || traverseModule;
const form = readFileSync(new URL('../src/components/admin/board/components/forms/WriteForm.jsx', import.meta.url), 'utf8');
const hostSettings = readFileSync(new URL('../src/features/programs/settings/HostSettings.jsx', import.meta.url), 'utf8');
const api = readFileSync(new URL('../src/api/programSettingsApi.js', import.meta.url), 'utf8');
assert.match(api, /rpc\('save_program_settings_atomic'/);
assert.match(api, /from\('program_settings_save_requests'\)/);
assert.doesNotMatch(api, /from\('notices'\)/);
assert.match(form, /const activeHosts = isHostEnabled \? allConfiguredHosts : \[\]/);
assert.doesNotMatch(hostSettings, /program_type\s*===?\s*['"]CENTER['"]/);
const ast = parse(form, { sourceType: 'module', plugins: ['jsx'] });
let found = false;
traverse(ast, {
    IfStatement(path) {
        const test = path.node.test;
        if (test?.name !== 'isProgram') return;
        const calls = [];
        path.get('consequent').traverse({
            CallExpression(callPath) {
                const callee = callPath.node.callee;
                if (callee.type === 'MemberExpression') calls.push(`${callee.object?.name}.${callee.property?.name}`);
            },
        });
        if (!calls.includes('programSettingsApi.save')) return;
        assert.ok(calls.includes('programSettingsApi.save'));
        assert.ok(!calls.includes('noticesApi.update'));
        assert.ok(!calls.includes('noticesApi.create'));
        assert.ok(!calls.includes('surveyHubApi.saveProgramSurvey'));
        assert.ok(!calls.includes('challengeMissionsApi.syncMissions'));
        found = true;
    },
});
assert.ok(found, 'program settings must use the atomic boundary');
console.log('program settings atomic client path and direct relation fallback passed');

const readSource = readFileSync(new URL('../src/api/programReadApi.js', import.meta.url), 'utf8');
const detail = readFileSync(new URL('../src/components/student/NoticeModal.jsx', import.meta.url), 'utf8');
const admin = readFileSync(new URL('../src/components/admin/board/AdminBoard.jsx', import.meta.url), 'utf8');
assert.match(detail, /setEditableProgram\(await readProgramForEdit\(notice\.id\)\)/);
assert.match(detail, /existingNotice=\{notice\.category === 'PROGRAM' \? editableProgram : notice\}/);
assert.match(detail, /onUpdate\(\{ \.\.\.savedData, id: notice\.id \}, true\)/);
assert.match(admin, /await readProgramForEdit\(notice\.id\)/);
assert.match(form, /application_form_revision: savedNotice\.application_form_revision/);
const loadWith = (rows, missions = []) => {
    const supabase = { from: name => ({ select: () => ({ eq: (_, id) => ({
        maybeSingle: async () => ({ data: rows[name]?.[id] ?? null, error: null }),
    }) }) }) };
    return new Function('supabase', 'challengeMissionsApi',
        readSource.replace(/^import .*;\r?\n/gm, '').replace(/^export const /gm, 'const ').replace(/^export async function /gm, 'async function ')
        + '\nreturn readProgramForEdit;'
    )(supabase, { fetchMissions: async () => missions });
};
const readFull = loadWith({ notices: { 179: { id: 179, category: 'PROGRAM', content: 'Draft source', application_form_revision: 1 } } });
assert.deepEqual(await readFull(179), { id: 179, category: 'PROGRAM', content: 'Draft source', application_form_revision: 1 });
const readChallenge = loadWith({ notices: { 175: { id: 175, category: 'PROGRAM', is_challenge: true, application_form_revision: 2 } } }, [{ id: 24 }]);
assert.deepEqual((await readChallenge(175)).challenge_missions, [{ id: 24 }]);
await assert.rejects(loadWith({ notices: { 179: { category: 'PROGRAM' } } })(179));
await assert.rejects(loadWith({ program_calendar_previews: { 179: { category: 'PROGRAM', is_program_preview: true, application_form_revision: 1 } } })(179));
console.log('PASS: live edit read source, server revision preservation, no double write and preview rejection.');

const fixtureLoadLinked = (row, sessions) => {
    let called = null;
    const supabase = { from: name => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({data:name==='notices'?row:null}) }) }) }) };
    const programSessionsApi = { fetchOpen: async (ids, viewer) => { called = [ids,viewer]; return sessions; } };
    const code = readSource.replace(/^import .*;\r?\n/gm,'').replace(/^export (?:const |async function )/gm, token => token.slice(7));
    const load = new Function('supabase','programSessionsApi','usesDailySessionRsvp','getRecruitment','challengeMissionsApi', code + '\nreturn readLinkedContentProgram;')(supabase,programSessionsApi,n=>n.fixtureSession,n=>({canViewDetails: n.fixtureVisible!==false}),{fetchMissions:async()=>[]});
    return {load,call:()=>called};
};
for(const row of [null,{id:179,category:'NOTICE'},{id:179,category:'PROGRAM',is_private:true},{id:179,category:'PROGRAM',is_program_preview:true},{id:179,category:'PROGRAM',fixtureVisible:false}]) assert.equal(await fixtureLoadLinked(row,{}).load(179),null);
const session={id:'s1',my_response:{status:'JOIN'}}, linked=fixtureLoadLinked({id:179,category:'PROGRAM',fixtureSession:true},{179:{...session,open_sessions:[session]}});
assert.deepEqual((await linked.load(179,'current-user')).open_sessions,[session]);
assert.deepEqual(linked.call(),[[179],'current-user']);

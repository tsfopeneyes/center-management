import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';

const db = new PGlite();
const migration = await readFile(new URL('../supabase/migrations/20261127060000_content_visibility.sql', import.meta.url), 'utf8');
try {
    await db.exec(`
        create role anon;
        create role authenticated;
        create table public.contents(id int primary key, name text not null, is_active boolean);
        create function public.is_current_staff() returns boolean language sql stable as
        $$ select current_user = 'authenticated' and coalesce(current_setting('test.staff',true),'')='yes' $$;
        insert into contents values (1,'public',true), (2,'hidden',false), (3,'legacy null',null);
        grant select, insert, update, delete on contents to anon, authenticated;
        alter table contents enable row level security;
        create policy existing_read on contents for select using (true);
        create policy existing_all on contents for all using (true);
        create policy authz_guard_staff_insert on contents as restrictive for insert to anon, authenticated with check (public.is_current_staff());
        create policy authz_guard_staff_update on contents as restrictive for update to anon, authenticated using (public.is_current_staff()) with check (public.is_current_staff());
        create policy authz_guard_staff_delete on contents as restrictive for delete to anon, authenticated using (public.is_current_staff());
    `);
    await db.exec(migration);
    await db.exec(await readFile(new URL('../supabase/migrations/20261202044000_content_share_numbers.sql', import.meta.url),'utf8'));
    const aliases = (await db.query('select id, share_number from contents order by id')).rows;
    assert.equal(aliases.length, new Set(aliases.map(p=>p.share_number)).size);
    assert.ok(aliases.every(p=>Number(p.share_number)>0));
    const ids = async (where='') => (await db.query('select id from contents '+where+' order by id')).rows.map(r=>r.id);
    await db.exec('set role anon');
    assert.deepEqual(await ids(),[1]);
    assert.deepEqual(await ids('where id=2'),[]);
    assert.equal((await db.query('select id from contents where share_number=$1',[aliases[1].share_number])).rows.length,0);
    assert.equal((await db.query("update contents set is_active=false where id=1 returning id")).rows.length,0);
    await db.exec("set role authenticated; set test.staff = 'no'");
    assert.deepEqual(await ids(),[1]);
    assert.deepEqual(await ids('where id=2'),[]);
    assert.equal((await db.query('select id from contents where share_number=$1',[aliases[1].share_number])).rows.length,0);
    assert.equal((await db.query("update contents set is_active=true where id=2 returning id")).rows.length,0);
    await db.exec("set test.staff = 'yes'");
    assert.deepEqual(await ids(),[1,2,3]);
    assert.equal((await db.query("update contents set is_active=true where id=2 returning id")).rows.length,1);
    await db.exec('set role anon');
    assert.deepEqual(await ids(),[1,2]);
    await db.exec("set role authenticated; set test.staff = 'yes'");
    assert.equal((await db.query("update contents set is_active=false where id=1 returning id")).rows.length,1);
    await db.exec("set test.staff = 'no'");
    assert.deepEqual(await ids(),[2]);
    await db.exec('reset role');
    assert.deepEqual(await ids(),[1,2,3]);
    assert.deepEqual((await db.query('select id, share_number from contents order by id')).rows, aliases);
    await db.exec("set role authenticated; set test.staff='yes'");
    const added=(await db.query("insert into contents(id,name,is_active) values(4,'next',true) returning share_number")).rows[0];
    assert.ok(!aliases.some(row=>row.share_number===added.share_number));
    console.log('PASS content visibility: public listing and direct access; member write denial; staff see, hide and republish; no deleted rows.');
} finally {
    await db.close();
}

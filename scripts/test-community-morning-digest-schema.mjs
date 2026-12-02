import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';

const db = new PGlite();
const migration = async name => db.exec(await readFile(new URL(`../supabase/migrations/${name}`, import.meta.url), 'utf8'));
await db.exec(`
CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role;
CREATE TABLE public.users (id uuid PRIMARY KEY);
CREATE TABLE public.community_channels (id uuid PRIMARY KEY, name text, source_notice_id bigint, status text);
CREATE TABLE public.notice_responses (notice_id bigint, user_id uuid, status text);
CREATE TABLE public.community_channel_members (channel_id uuid, user_id uuid);
CREATE TABLE public.community_channel_posts (
 id uuid PRIMARY KEY, channel_id uuid REFERENCES public.community_channels(id),
 author_id uuid REFERENCES public.users(id), is_hidden boolean DEFAULT false,
 deleted_at timestamptz, created_at timestamptz DEFAULT now()
);
CREATE TABLE public.community_channel_comments (
 id uuid PRIMARY KEY, post_id uuid REFERENCES public.community_channel_posts(id),
 user_id uuid REFERENCES public.users(id), is_hidden boolean DEFAULT false,
 created_at timestamptz DEFAULT now()
);
`);
await migration('20260919010000_community_post_push.sql');
await migration('20260919030000_community_morning_digest.sql');
const id = number => `00000000-0000-0000-0000-${String(number).padStart(12, '0')}`;
const [author, joined] = [1, 2].map(id);
const channel = id(11);
await db.exec(`
INSERT INTO public.users VALUES ('${author}'), ('${joined}');
INSERT INTO public.community_channels VALUES ('${channel}', '챌린지', 91, 'ACTIVE');
INSERT INTO public.notice_responses VALUES (91, '${joined}', 'JOIN'), (91, '${author}', 'JOIN');
INSERT INTO public.community_channel_posts(id,channel_id,author_id,created_at) VALUES
 ('${id(101)}','${channel}','${author}','2026-09-18T15:10:00Z'),
 ('${id(102)}','${channel}','${author}','2026-09-18T16:10:00Z');
INSERT INTO public.community_channel_comments(id,post_id,user_id,created_at) VALUES
 ('${id(201)}','${id(101)}','${joined}','2026-09-18T17:10:00Z');
`);
const overnight = (await db.query('SELECT channel_id,user_id,post_ids,comment_ids,state FROM public.community_post_push_digests ORDER BY user_id')).rows;
assert.equal(overnight.length, 2, 'one digest for each recipient and community');
const joinedDigest = overnight.find(row => row.user_id === joined);
assert.deepEqual(joinedDigest.post_ids, [id(101), id(102)]);
assert.deepEqual(joinedDigest.comment_ids, []);
const authorDigest = overnight.find(row => row.user_id === author);
assert.deepEqual(authorDigest.post_ids, []);
assert.deepEqual(authorDigest.comment_ids, [id(201)]);
assert.equal((await db.query('SELECT count(*)::int AS n FROM public.community_post_push_recipients')).rows[0].n, 0);
await db.exec(`
INSERT INTO public.community_channel_posts(id,channel_id,author_id,created_at) VALUES
 ('${id(103)}','${channel}','${author}','2026-09-19T00:10:00Z');
INSERT INTO public.community_channel_comments(id,post_id,user_id,created_at) VALUES
 ('${id(202)}','${id(101)}','${joined}','2026-09-19T00:11:00Z');
`);
assert.equal((await db.query('SELECT count(*)::int AS n FROM public.community_post_push_recipients')).rows[0].n, 1);
assert.equal((await db.query('SELECT count(*)::int AS n FROM public.community_comment_push_recipients')).rows[0].n, 1);
await db.exec(`
CREATE SCHEMA community_security;
CREATE FUNCTION public.community_channel_is_active(p_channel_id uuid) RETURNS boolean
 LANGUAGE sql AS $$ SELECT EXISTS(SELECT 1 FROM public.community_channels c WHERE c.id=p_channel_id AND c.status='ACTIVE') $$;
ALTER TABLE public.users ADD COLUMN status text;
ALTER TABLE public.community_channels ADD COLUMN notify_new_posts boolean DEFAULT true,
 ADD COLUMN notify_announcements boolean DEFAULT true;
ALTER TABLE public.community_channel_posts ADD COLUMN is_announcement boolean NOT NULL DEFAULT false;
CREATE TABLE public.notices (id bigint PRIMARY KEY, host_id uuid, host_ids uuid[], hosts jsonb);
CREATE FUNCTION community_security.member_ids(p_channel_id uuid) RETURNS TABLE(user_id uuid)
 LANGUAGE sql AS $$ SELECT r.user_id FROM public.notice_responses r JOIN public.community_channels c
 ON c.source_notice_id=r.notice_id WHERE c.id=p_channel_id AND r.status='JOIN' $$;
CREATE FUNCTION community_security.push_recipient_ids(p_channel_id uuid) RETURNS TABLE(user_id uuid)
 LANGUAGE sql AS $$ SELECT m.user_id FROM community_security.member_ids(p_channel_id) m $$;
`);
await migration('20261202080000_community_post_push_audiences.sql');
const host = id(3);
const outside = id(4);
await db.exec(`
INSERT INTO public.users (id,status) VALUES ('${host}','active'), ('${outside}','active');
INSERT INTO public.notices VALUES (91,'${host}',ARRAY['${joined}'::uuid],'[{"host_id":"${host}"}]');
`);
const audience = async postId => (await db.query(
 'SELECT user_id FROM public.community_post_push_recipients WHERE post_id=$1 ORDER BY user_id', [postId],
)).rows.map(row => row.user_id);
const publish = async (postId, isAnnouncement, when = '2026-12-02T03:00:00Z') => db.query(
 'INSERT INTO public.community_channel_posts (id,channel_id,author_id,created_at,is_announcement) VALUES ($1,$2,$3,$4,$5)',
 [postId, channel, author, when, isAnnouncement],
);
await publish(id(300), false);
assert.deepEqual(await audience(id(300)), [joined], 'legacy remains unchanged');
await db.query("UPDATE public.community_channels SET new_post_push_audience='hosts',announcement_push_audience='participants' WHERE id=$1", [channel]);
await publish(id(301), false);
await publish(id(302), true);
assert.deepEqual(await audience(id(301)), [joined, host], 'registered hosts only');
assert.deepEqual(await audience(id(302)), [joined], 'participants only; author excluded');
await db.query("UPDATE public.community_channels SET new_post_push_audience='both' WHERE id=$1", [channel]);
await publish(id(303), false);
assert.deepEqual(await audience(id(303)), [joined, host], 'dual role has one row');
await publish(id(304), false, '2026-12-02T15:15:00Z');
const afterMidnight = (await db.query('SELECT user_id FROM public.community_post_push_digests WHERE $1=ANY(post_ids) ORDER BY user_id', [id(304)])).rows;
assert.deepEqual(afterMidnight.map(row => row.user_id), [joined, host], 'same exact audience before the morning digest');
await db.close();
console.log('Midnight posts and comments coalesce into one digest; daytime items queue separately.');

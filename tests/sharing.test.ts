import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { PGlite } from "@electric-sql/pglite";

test("only the author can manage links; a public reader gets one snapshot until revocation", async (t) => {
  const db = new PGlite();
  t.after(() => db.close());
  const alice = "00000000-0000-4000-8000-000000000001";
  const bob = "00000000-0000-4000-8000-000000000002";
  await db.exec(`
    create role anon;
    create role authenticated;
    create schema auth;
    create table auth.users(id uuid primary key);
    insert into auth.users values ('${alice}'),('${bob}');
    create function auth.uid() returns uuid language sql stable as
      $$select current_setting('fixture.user_id',true)::uuid$$;
    grant usage on schema auth to authenticated;
  `);
  for (const file of [
    "20261219000100_shared_recaps.sql",
    "20261219000200_usage_limits.sql",
    "20261219000300_recap_videos.sql",
  ])
    await db.exec(await readFile(`supabase/migrations/${file}`, "utf8"));
  await db.exec(`set role authenticated; set fixture.user_id='${alice}'`);
  const created = await db.query<{ id: string }>(
    `insert into public.shared_recaps(year,title,body) values (2026,'Highlights','First launch') returning id`,
  );
  const id = created.rows[0]?.id;
  assert.ok(id);
  const read = () =>
    db.query("select * from public.read_shared_recap($1)", [id]);
  const revoke = () =>
    db.query("delete from public.shared_recaps where id=$1 returning id", [id]);
  await db.exec(`set fixture.user_id='${bob}'`);
  assert.equal(
    (await db.query("select * from public.shared_recaps")).rows.length,
    0,
  );
  assert.equal((await revoke()).rows.length, 0);
  await db.exec("set role anon");
  await assert.rejects(
    db.query("select * from public.shared_recaps"),
    /permission denied/,
  );
  assert.deepEqual((await read()).rows, [
    { year: 2026, title: "Highlights", body: "First launch", deck: null },
  ]);
  await db.exec(`set role authenticated; set fixture.user_id='${alice}'`);
  assert.equal((await revoke()).rows.length, 1);
  await db.exec("set role anon");
  assert.equal((await read()).rows.length, 0);
});

test("quotas are per user, server-defined and invisible to clients", async (t) => {
  const db = new PGlite();
  t.after(() => db.close());
  const alice = "00000000-0000-4000-8000-000000000001";
  const bob = "00000000-0000-4000-8000-000000000002";
  await db.exec(`
    create role anon; create role authenticated; create schema auth;
    create table auth.users(id uuid primary key);
    insert into auth.users values ('${alice}'),('${bob}');
    create function auth.uid() returns uuid language sql stable as
      $$select nullif(current_setting('fixture.user_id',true),'')::uuid$$;
    grant usage on schema auth to authenticated;
  `);
  for (const file of [
    "20261219000100_shared_recaps.sql",
    "20261219000200_usage_limits.sql",
  ])
    await db.exec(await readFile(`supabase/migrations/${file}`, "utf8"));
  const consume = async (kind: string) =>
    (
      await db.query<{ ok: boolean }>("select public.consume_quota($1) as ok", [
        kind,
      ])
    ).rows[0]?.ok;
  await db.exec(`set role authenticated; set fixture.user_id='${alice}'`);
  for (let i = 0; i < 6; i++) assert.equal(await consume("analyze"), true);
  assert.equal(await consume("analyze"), false);
  assert.equal(await consume("unknown"), false);
  await assert.rejects(
    db.query("select * from public.usage_counters"),
    /permission denied/,
  );
  await db.exec(`set fixture.user_id='${bob}'`);
  assert.equal(await consume("analyze"), true);
  await db.exec("set fixture.user_id=''");
  assert.equal(await consume("analyze"), false);
  await db.exec(`set fixture.user_id='${bob}'`);
  for (let i = 0; i < 50; i++)
    await db.query(
      "insert into public.shared_recaps(year,title,body) values (2026,'t','b')",
    );
  await assert.rejects(
    db.query(
      "insert into public.shared_recaps(year,title,body) values (2026,'t','b')",
    ),
    /link limit reached/,
  );
});

test("video links store a deck snapshot and expose it to link holders only", async (t) => {
  const db = new PGlite();
  t.after(() => db.close());
  const alice = "00000000-0000-4000-8000-000000000001";
  await db.exec(`
    create role anon; create role authenticated; create schema auth;
    create table auth.users(id uuid primary key);
    insert into auth.users values ('${alice}');
    create function auth.uid() returns uuid language sql stable as
      $$select nullif(current_setting('fixture.user_id',true),'')::uuid$$;
    grant usage on schema auth to authenticated;
  `);
  for (const file of [
    "20261219000100_shared_recaps.sql",
    "20261219000200_usage_limits.sql",
    "20261219000300_recap_videos.sql",
  ])
    await db.exec(await readFile(`supabase/migrations/${file}`, "utf8"));
  await db.exec(`set role authenticated; set fixture.user_id='${alice}'`);
  const deck = { version: 1, year: 2026, title: "Builder year", cards: [] };
  const created = await db.query<{ id: string }>(
    "insert into public.shared_recaps(year,title,deck) values (2026,'Builder year',$1) returning id",
    [JSON.stringify(deck)],
  );
  await assert.rejects(
    db.query(
      "insert into public.shared_recaps(year,title) values (2026,'Empty')",
    ),
    /has_content/,
  );
  await assert.rejects(
    db.query(
      "insert into public.shared_recaps(year,title,deck) values (2026,'Huge',$1)",
      [JSON.stringify({ blob: "x".repeat(21000) })],
    ),
    /check constraint/,
  );
  await db.exec("set role anon");
  const read = await db.query<{ deck: unknown; body: string | null }>(
    "select deck, body from public.read_shared_recap($1)",
    [created.rows[0]!.id],
  );
  assert.deepEqual(read.rows, [{ deck, body: null }]);
});

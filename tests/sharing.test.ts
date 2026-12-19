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
  await db.exec(
    await readFile(
      "supabase/migrations/20261219000100_shared_recaps.sql",
      "utf8",
    ),
  );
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
    { year: 2026, title: "Highlights", body: "First launch" },
  ]);
  await db.exec(`set role authenticated; set fixture.user_id='${alice}'`);
  assert.equal((await revoke()).rows.length, 1);
  await db.exec("set role anon");
  assert.equal((await read()).rows.length, 0);
});

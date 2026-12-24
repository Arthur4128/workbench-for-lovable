import assert from "node:assert/strict";
import test from "node:test";
import { A, B, as, database } from "./helpers.mjs";

test("tune-rls-performance: each person reads only their own rows", async (t) => {
  const db = await database(t, "tune-rls-performance");
  await db.exec(`insert into notes (owner_id, body) values ('${A}', 'a'), ('${B}', 'b')`);
  assert.deepEqual((await as(db, A, "select body from notes")).rows, [{ body: "a" }]);
  assert.equal((await as(db, null, "select body from notes", { role: "anon" })).rows.length, 0);
});

test("fix-rls-recursion: members see the team, outsiders do not", async (t) => {
  const db = await database(t, "fix-rls-recursion");
  const team = "00000000-0000-0000-0000-0000000000f1";
  await db.exec(`insert into team_members values ('${team}', '${A}', 'owner')`);
  assert.equal((await as(db, A, "select * from team_members")).rows.length, 1);
  assert.equal((await as(db, B, "select * from team_members")).rows.length, 0);
  await assert.rejects(as(db, null, `select private.is_member('${team}')`, { role: "anon" }), /permission denied/);
});

test("protect-columns: nobody can choose their own plan", async (t) => {
  const db = await database(t, "protect-columns");
  await assert.rejects(as(db, A, `insert into profiles (id, plan) values ('${A}', 'pro')`), /permission denied/);
  await as(db, A, `insert into profiles (id, name) values ('${A}', 'Ana')`, { keep: true });
  await assert.rejects(as(db, A, "update profiles set plan = 'pro'"), /permission denied/);
  assert.equal((await as(db, A, "update profiles set name = 'Bia' returning plan")).rows[0].plan, "free");
  assert.equal((await as(db, B, "update profiles set name = 'x' returning id")).rows.length, 0);
});

test("isolate-tenants: a task cannot point to another company's project", async (t) => {
  const db = await database(t, "isolate-tenants");
  await db.exec(`insert into projects (org_id, name) values ('${A}', 'one'), ('${B}', 'one')`);
  await db.exec(`insert into tasks (org_id, project_id) values ('${A}', 1)`);
  await assert.rejects(db.exec(`insert into tasks (org_id, project_id) values ('${A}', 2)`), /foreign key/);
});

test("keep-history-of-rows: records old and new, and people cannot write to it", async (t) => {
  const db = await database(t, "keep-history-of-rows");
  await db.exec("insert into prices values (1, 10); update prices set amount = 20; delete from prices;");
  const { rows } = await db.query("select old_row->>'amount' as old, new_row->>'amount' as new from price_history order by id");
  assert.deepEqual(rows, [{ old: null, new: "10" }, { old: "10", new: "20" }, { old: "20", new: null }]);
  await as(db, A, "insert into prices values (2, 5)", { keep: true });
  assert.equal((await db.query("select actor from price_history order by id desc limit 1")).rows[0].actor, A);
  assert.equal((await as(db, A, "select * from price_history")).rows.length, 0);
  await assert.rejects(as(db, A, "insert into price_history (price_id) values (1)"), /row-level security/);
});

test("server-only functions cannot be called from the browser", async (t) => {
  const calls = { "build-credit-ledger": `select move_credits('${A}', 100, 'x')`, "run-jobs-in-postgres": "select take_jobs(1)", "enforce-quotas": `select consume('${A}', 'ai', 1, 999)` };
  await Promise.all(Object.entries(calls).map(async ([skill, call]) => {
    const db = await database(t, skill);
    for (const role of ["anon", "authenticated"]) await assert.rejects(as(db, A, call, { role }), /permission denied/, skill);
  }));
});

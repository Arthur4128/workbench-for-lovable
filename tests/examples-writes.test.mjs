import assert from "node:assert/strict";
import test from "node:test";
import { A, as, database } from "./helpers.mjs";

test("make-writes-atomic: a bad item leaves no order behind", async (t) => {
  const db = await database(t, "make-writes-atomic");
  await as(db, A, `select create_order('[{"product":"x","quantity":2}]')`, { keep: true });
  for (const bad of [`'[{"product":"x","quantity":1},{"product":"y","quantity":0}]'`, "'[]'", "'{}'", "null"])
    await assert.rejects(as(db, A, `select create_order(${bad})`, { keep: true }));
  assert.equal((await db.query("select * from orders")).rows.length, 1);
});

test("prevent-overlaps: crossing times are refused, cancelled ones are free", async (t) => {
  const db = await database(t, "prevent-overlaps");
  const book = (from, to) => db.query("insert into bookings (room_id, during) values (1, tstzrange($1, $2, '[)'))", [from, to]);
  await assert.rejects(book("2030-01-01 10:30+00", "2030-01-01 11:30+00"), { code: "23P01" });
  await assert.rejects(book("2030-01-01 13:00+00", null));
  await db.exec("update bookings set status = 'cancelled'");
  await book("2030-01-01 10:30+00", "2030-01-01 11:30+00");
});

test("build-credit-ledger: no double charge and no negative balance", async (t) => {
  const db = await database(t, "build-credit-ledger");
  await db.exec(`insert into accounts (id) values ('${A}')`);
  const move = async (n, cause) => (await db.query("select move_credits($1, $2, $3) as ok", [A, n, cause])).rows[0].ok;
  assert.equal(await move(10, "purchase-1"), true);
  assert.equal(await move(10, "purchase-1"), false);
  await assert.rejects(move(-11, "use-1"), /check constraint/);
  assert.equal(await move(-4, "use-1"), true);
  const { rows } = await db.query("select balance::int, (select sum(amount)::int from ledger) as total from accounts");
  assert.deepEqual(rows, [{ balance: 6, total: 6 }]);
});

test("run-jobs-in-postgres: a task is taken once, comes back after the deadline, and stops", async (t) => {
  const db = await database(t, "run-jobs-in-postgres");
  await db.exec("insert into jobs (kind) values ('a')");
  const take = async () => (await db.query("select * from take_jobs(10)")).rows.length;
  assert.equal(await take(), 1);
  assert.equal(await take(), 0);
  for (let i = 0; i < 4; i++) {
    await db.exec("update jobs set run_at = now() - interval '1 second'");
    assert.equal(await take(), 1);
  }
  await db.exec("update jobs set run_at = now() - interval '1 second'");
  assert.equal(await take(), 0);
});

test("enforce-quotas: exactly the limit is accepted", async (t) => {
  const db = await database(t, "enforce-quotas");
  const answers = await Promise.all(Array.from({ length: 50 }, () => db.query("select consume($1, 'ai', 1, 10) as ok", [A])));
  assert.equal(answers.filter((r) => r.rows[0].ok).length, 10);
  assert.equal((await db.query("select consume($1, 'ai', -5, 10) as ok", [A])).rows[0].ok, false);
});

test("stop-lost-updates, secure-invitations and process-webhooks-once: the second time does nothing", async (t) => {
  const [pages, invites, events] = await Promise.all(["stop-lost-updates", "secure-invitations", "process-webhooks-once"].map((s) => database(t, s)));
  assert.deepEqual((await pages.query("select body, version from pages")).rows, [{ body: "mine", version: 2 }]);
  const again = await invites.query("update invitations set used_at = now() where token_hash = sha256('example-token'::bytea) and used_at is null returning role");
  assert.equal(again.rows.length, 0);
  assert.equal((await events.query("select * from webhook_events")).rows.length, 1);
});

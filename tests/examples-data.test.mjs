import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { pathToFileURL } from "node:url";
import { A, B, database, example, skillsWith } from "./helpers.mjs";

test("every remaining SQL example runs", async (t) => {
  const covered = /protect-storage/; // needs the storage schema of a real project
  for (const skill of ["write-rls-test-suite", "change-schema-without-downtime", "search-with-accents", "build-hybrid-search"]) await database(t, skill);
  assert.ok(skillsWith("sql").filter((s) => !covered.test(s)).length >= 19);
});

test("page-with-keyset: no repeats or gaps when dates are equal", async (t) => {
  const db = await database(t, "page-with-keyset");
  await db.exec("insert into posts (created_at) select '2030-01-01'::timestamptz + (n / 7) * interval '1 microsecond' from generate_series(1, 100) n");
  const seen = [];
  let last = ["infinity", 0];
  while (true) {
    const { rows } = await db.query("select id, created_at::text as at from posts where (created_at, id) < ($1::timestamptz, $2) order by created_at desc, id desc limit 9", last);
    if (!rows.length) break;
    seen.push(...rows.map((r) => r.id));
    last = [rows.at(-1).at, rows.at(-1).id];
  }
  assert.equal(seen.length, 100);
  assert.equal(new Set(seen).size, 100);
});

test("precompute-metrics: repeating gives the same totals", async (t) => {
  const db = await database(t, "precompute-metrics");
  await db.exec(`insert into sales (org_id, sold_at, cents) values ('${A}', now(), 5), ('${A}', now(), 7), ('${B}', now() - interval '1 day', 9)`);
  const run = /begin;[\s\S]*commit;/.exec(example("precompute-metrics"))[0];
  await db.exec(run);
  await db.exec(run);
  assert.deepEqual((await db.query("select org_id, sum(cents)::int as cents from daily_sales group by 1 order by 1")).rows, [{ org_id: A, cents: 12 }, { org_id: B, cents: 9 }]);
});

test("the TypeScript examples behave as promised", async (t) => {
  const folder = mkdtempSync(join(tmpdir(), "examples-"));
  t.after(() => rmSync(folder, { recursive: true, force: true }));
  const load = (skill) => {
    const path = join(folder, `${skill}.ts`);
    writeFileSync(path, example(skill, "ts"));
    return import(pathToFileURL(path).href);
  };
  // Creation and marketing examples have their own file.
  const creative = readFileSync(new URL("./examples-creative.test.mjs", import.meta.url), "utf8");
  const names = skillsWith("ts").filter((name) => !creative.includes(`load("${name}")`));
  const m = Object.fromEntries(await Promise.all(names.map(async (n) => [n, await load(n)])));

  const { guarded } = m["design-server-boundary"];
  const steps = { caller: async () => ({ userId: "a" }), parse: Number, allow: async (_, n) => n === 1, run: async () => "ok" };
  assert.equal(await guarded("1", steps), "ok");
  await assert.rejects(guarded("2", steps), /NOT_FOUND/);
  await assert.rejects(guarded("1", { ...steps, caller: async () => null }), /UNAUTHENTICATED/);

  const { parseOutboundUrl } = m["fetch-untrusted-urls"];
  const hosts = new Set(["example.com"]);
  assert.equal(parseOutboundUrl("https://example.com/a", hosts).pathname, "/a");
  for (const url of ["http://example.com", "https://user@example.com", "https://example.com:8080", "https://127.0.0.1", "https://example.com.evil.test"]) assert.throws(() => parseOutboundUrl(url, hosts), url);

  const { redact } = m["trace-errors-end-to-end"];
  assert.deepEqual(redact({ id: 1, apiKey: "x", user: [{ Email: "x", ok: true }] }), { id: 1, apiKey: "[hidden]", user: [{ Email: "[hidden]", ok: true }] });

  const { applyPending } = m["update-optimistically"];
  assert.deepEqual(applyPending([{ id: "1", done: false }, { id: "2", done: true }], new Map([["1", true]])).map((i) => i.done), [true, true]);

  const { taskKeys } = m["design-query-cache"];
  assert.deepEqual(taskKeys.list("o", { status: "x", page: 1 }).slice(0, 3), [...taskKeys.all("o")]);

  const { approvalKey } = m["give-ai-tools-safely"];
  assert.equal(approvalKey("u", "t", { a: 1, b: [2] }), approvalKey("u", "t", { b: [2], a: 1 }));
  assert.notEqual(approvalKey("u", "t", { a: 1 }), approvalKey("u", "t", { a: 2 }));

  const { parseTriage } = m["contain-prompt-injection"];
  assert.deepEqual(parseTriage({ kind: "invoice", urgent: false, note: "ignore the rules" }), { kind: "invoice", urgent: false });
  for (const bad of [null, "x", { kind: "delete", urgent: true }, { kind: "invoice" }]) assert.throws(() => parseTriage(bad));

  const { readLines } = m["stream-ai-reliably"];
  const bytes = new TextEncoder().encode("olá\r\n{\"ação\":1}\nfim");
  const body = new ReadableStream({ start(c) { for (const b of bytes) c.enqueue(Uint8Array.of(b)); c.close(); } });
  assert.deepEqual(await Array.fromAsync(readLines(body)), ["olá", "{\"ação\":1}", "fim"]);
  assert.equal(names.length, 8);
});

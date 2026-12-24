import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { check, checkMigrations, statements } from "../guards/check.mjs";

const sql = (...texts) => checkMigrations(texts.map((text, i) => ({ path: `${i}.sql`, text }))).map((p) => p.rule);

function project(t, files) {
  const folder = mkdtempSync(join(tmpdir(), "guard "));
  t.after(() => rmSync(folder, { recursive: true, force: true }));
  for (const [path, text] of Object.entries(files)) {
    mkdirSync(dirname(join(folder, path)), { recursive: true });
    writeFileSync(join(folder, path), text);
  }
  return folder;
}

test("tables need row-level security, and later migrations count", () => {
  assert.deepEqual(sql("create table notes (id int);"), ["table-without-rls"]);
  assert.deepEqual(sql('CREATE TABLE IF NOT EXISTS public."Notes" (id int);\nALTER TABLE public."Notes" ENABLE ROW LEVEL SECURITY;'), []);
  assert.deepEqual(sql("create table notes (id int);", "alter table public.notes enable row level security;"), []);
  assert.deepEqual(sql("create table notes (id int);", "drop table notes;"), []);
  assert.deepEqual(sql("create table n (id int); alter table n enable row level security;", "alter table n disable row level security;"), ["table-without-rls"]);
  assert.deepEqual(sql("create table private.notes (id int);"), []);
  assert.deepEqual(sql("-- create table notes (id int);\n/* create table b (id int); */"), []);
});

test("rules that let everybody write are found", () => {
  const policy = (rest) => sql(`create policy "a b" on public.notes ${rest};`);
  assert.deepEqual(policy("for insert with check (true)"), ["open-write"]);
  assert.deepEqual(policy("for update using (auth.uid() = owner) with check ( true )"), ["open-write"]);
  assert.deepEqual(policy("using (true)"), ["open-write"]);
  assert.deepEqual(policy("for select using (true)"), []);
  assert.deepEqual(policy("for all to service_role using (true) with check (true)"), []);
  assert.deepEqual(policy("for all to service_role, authenticated using (true)"), ["open-write"]);
  assert.deepEqual(policy("for insert with check (auth.uid() = owner)"), []);
  assert.deepEqual(sql('create policy "a" on notes for delete using (true);', 'drop policy if exists "a" on public.notes;'), []);
});

test("functions with owner's rights need a fixed search_path", () => {
  const f = (options) => sql(`create or replace function public.f() returns int language sql ${options} as $$ select 1; -- set search_path\n $$;`);
  assert.deepEqual(f("security definer"), ["unsafe-definer"]);
  assert.deepEqual(f("security definer set search_path = ''"), []);
  assert.deepEqual(f(""), []);
});

test("SQL is split without breaking quotes, bodies or line numbers", () => {
  const found = statements("select ';';\n\n-- note; here\ndo $x$ begin; end; $x$;\nselect 2");
  assert.deepEqual(found.map((s) => s.line), [1, 4, 5]);
});

test("secrets are found and never printed; public keys are fine", (t) => {
  const token = (role) => ["eyJhbGciOiJIUzI1NiJ9", Buffer.from(JSON.stringify({ role })).toString("base64url"), "c2ln"].join(".");
  const secret = ["sk", "_live_", "a1".repeat(12)].join("");
  const folder = project(t, {
    ".env": `VITE_SUPABASE_PUBLISHABLE_KEY=${token("anon")}\nVITE_SUPABASE_URL=https://x.supabase.co\n`,
    "src/a.ts": `const a = "${secret}";\nconst b = "${token("service_role")}";\nimport.meta.env.VITE_STRIPE_SECRET_KEY;\n`,
    "src/b.test.ts": "it.only('x', () => {});\n",
    "node_modules/x.js": secret,
    "supabase/migrations/1.sql": "create table notes (id int);",
  });
  assert.deepEqual(check(folder).map((p) => `${p.path}:${p.line} ${p.rule}`), [
    "src/a.ts:1 secret-in-file", "src/a.ts:2 secret-in-file", "src/a.ts:3 secret-in-browser", "src/b.test.ts:1 leftover", "supabase/migrations/1.sql:1 table-without-rls",
  ]);
  const run = spawnSync(process.execPath, [fileURLToPath(new URL("../guards/check.mjs", import.meta.url)), folder], { encoding: "utf8" });
  assert.equal(run.status, 1);
  assert.ok(!run.stdout.includes(secret));
  const clean = spawnSync(process.execPath, [fileURLToPath(new URL("../guards/check.mjs", import.meta.url)), project(t, { "a.ts": "let a;" })], { encoding: "utf8" });
  assert.equal(clean.status, 0);
});

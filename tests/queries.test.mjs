import assert from "node:assert/strict";
import { readdirSync } from "node:fs";
import test from "node:test";
import { database, example } from "./helpers.mjs";

/** Each case plants faults and good neighbours. The query must find only the faults. */
const cases = {
  "role-rls-architect": {
    setup: `create table open_table (id int);
      create table loose (id int); alter table loose enable row level security;
      create policy "all read" on loose for select using (true);
      create table strict (id int, owner uuid); alter table strict enable row level security;
      create policy own on strict for select using (owner = auth.uid());
      create policy narrow on strict as restrictive for select using (true);`,
    found: [["loose", "all read"], ["open_table", null]],
    pick: (r) => [r.table_name, r.rule],
  },
  "role-security-reviewer": {
    setup: `create function danger() returns int language sql security definer as 'select 1';
      create function loose_path() returns int language sql security definer as 'select 1';
      revoke execute on function loose_path() from public, anon;
      create function safe() returns int language sql security definer set search_path = '' as 'select 1';
      revoke execute on function safe() from public, anon;
      create function ordinary() returns int language sql as 'select 1';`,
    found: [["danger()", true, true], ["loose_path()", false, true]],
    pick: (r) => [r.function_name, r.visitor_can_call, r.no_fixed_search_path],
  },
  "role-tenancy-architect": {
    setup: `create table orders (organization_id uuid); create table reports (id int);
      create view summary as select 1 as id;`,
    found: [["reports"]],
    pick: (r) => [r.table_name],
  },
  "role-postgres-performance-engineer": {
    setup: `create table parent (a int, b int, primary key (a, b)); create table one (id int primary key);
      create table missing (one_id int references one);
      create table indexed (one_id int references one); create index on indexed (one_id);
      create table partial (one_id int references one); create index on partial (one_id) where one_id > 5;
      create table wrong_order (x int, one_id int references one); create index on wrong_order (x, one_id);
      create table pair (x int, a int, b int, foreign key (a, b) references parent); create index on pair (b, a, x);`,
    found: [["missing"], ["partial"], ["wrong_order"]],
    pick: (r) => [r.table_name],
  },
  "role-billing-systems-engineer": {
    setup: `create table accounts (id int, balance int); create table movements (account_id int, amount int);
      insert into accounts values (1, 70), (2, 50), (3, 0), (4, 10);
      insert into movements values (1, 100), (1, -30), (2, 40);`,
    found: [[2, 50, 40], [4, 10, 0]],
    pick: (r) => [r.id, r.stored, Number(r.calculated)],
  },
};

test("every ready query has a case here", () => {
  const withQuery = readdirSync(new URL("../agents/", import.meta.url)).filter((name) => example(name));
  assert.deepEqual(withQuery.sort(), Object.keys(cases).sort());
});

for (const [role, { setup, found, pick }] of Object.entries(cases))
  test(`the query of ${role} finds the planted faults and nothing else`, async (t) => {
    const db = await database(t);
    await db.exec(setup);
    await db.exec("begin read only");
    const { rows } = await db.query(example(role).replace(/;\s*$/, ""));
    await db.exec("rollback");
    const text = (list) => list.map((row) => JSON.stringify(row)).sort();
    assert.deepEqual(text(rows.map(pick)), text(found));
  });

import { readFileSync, readdirSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { btree_gist } from "@electric-sql/pglite/contrib/btree_gist";
import { vector } from "@electric-sql/pglite-pgvector";

export const A = "00000000-0000-0000-0000-00000000000a";
export const B = "00000000-0000-0000-0000-00000000000b";

export function example(skill, language = "sql") {
  const text = readFileSync(new URL(`../${skill.startsWith("role-") ? "agents" : "skills"}/${skill}/SKILL.md`, import.meta.url), "utf8");
  return new RegExp("```" + language + "\\n([\\s\\S]*?)```").exec(text)?.[1];
}
export const skillsWith = (language) => readdirSync(new URL("../skills/", import.meta.url)).filter((name) => example(name, language));

/** A real Postgres with the roles, default rights and auth.uid() that a Lovable backend has. */
export async function database(t, skill) {
  const db = await PGlite.create({ extensions: { btree_gist, vector } });
  t.after(() => db.close());
  await db.exec(`
    create role anon; create role authenticated; create role service_role bypassrls;
    create schema auth;
    create function auth.uid() returns uuid language sql stable as $$
      select (nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'sub')::uuid $$;
    grant usage on schema auth, public to anon, authenticated;
    alter default privileges in schema public grant all on tables to anon, authenticated;
    alter default privileges in schema public grant all on functions to anon, authenticated;`);
  if (skill) await db.exec(example(skill));
  return db;
}

/** Runs as a signed-in person, and undoes everything unless keep is true. */
export async function as(db, user, sql, { keep = false, role = "authenticated" } = {}) {
  await db.exec("begin");
  try {
    await db.query("select set_config('request.jwt.claims', $1, true)", [user ? JSON.stringify({ sub: user }) : ""]);
    await db.exec(`set local role ${role}`);
    const result = (await db.exec(sql)).at(-1);
    await db.exec(keep ? "commit" : "rollback");
    return result;
  } catch (error) {
    await db.exec("rollback");
    throw error;
  }
}

#!/usr/bin/env node
// Six checks for a Lovable project synced with GitHub. Reads files only, sends nothing.
//   node guards/check.mjs [folder]
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { pathToFileURL } from "node:url";

const SKIP = new Set(["node_modules", ".git", "dist", "build", ".output", ".next", "coverage", "guards"]);
const TEXT = /\.(m?[jt]sx?|cjs|json|html|css|md|sql|toml|ya?ml|txt|env)$|^\.env/i;

const KEYS = [
  ["a private key", /-----BEGIN (?:[A-Z]+ )*PRIVATE KEY-----/],
  ["a Supabase secret key", /\bsb_secret_[\w-]{20,}/],
  ["a Stripe secret key", /\b[rs]k_(?:live|test)_[A-Za-z0-9]{20,}/],
  ["a webhook secret", /\bwhsec_[A-Za-z0-9+/=]{24,}/],
  ["an AI service key", /\bsk-(?:[a-z]+-)*[A-Za-z0-9_-]{32,}/],
  ["a GitHub token", /\bgh[pousr]_[A-Za-z0-9]{36,}\b|\bgithub_pat_\w{50,}\b/],
  ["an AWS key", /\b(?:AKIA|ASIA)[0-9A-Z]{16}\b/],
  ["a Resend key", /\bre_[A-Za-z0-9]{6,}_[A-Za-z0-9]{16,}\b/],
];

/** Older Supabase keys are signed tokens. Only the ones with full power are a leak. */
function isServiceToken(line) {
  for (const [, body] of line.matchAll(/\beyJ[\w-]+\.(eyJ[\w-]+)\.[\w-]+/g)) {
    try {
      if (JSON.parse(Buffer.from(body, "base64url")).role === "service_role") return true;
    } catch {
      // not a token
    }
  }
  return false;
}

/** Splits SQL at semicolons, leaving quotes and $$ bodies whole and removing comments. */
export function statements(sql) {
  const found = [];
  let current = "";
  let line = 1;
  let start = 0;
  const token = /--[^\n]*|\/\*[\s\S]*?\*\/|'(?:[^']|'')*'|"(?:[^"]|"")*"|(\$\w*\$)[\s\S]*?\1|;|\s+|[^\s;]/g;
  for (const [text] of sql.matchAll(token)) {
    if (text === ";") {
      if (current.trim()) found.push({ text: current.trim(), line: start });
      current = "";
      start = 0;
    } else if (/^(--|\/\*)/.test(text)) current += " ";
    else {
      if (text.trim() && !start) start = line;
      current += /^\s+$/.test(text) ? " " : text;
    }
    line += text.split("\n").length - 1;
  }
  if (current.trim()) found.push({ text: current.trim(), line: start });
  return found;
}

const NAME = String.raw`((?:"[^"]+"|\w+)(?:\s*\.\s*(?:"[^"]+"|\w+))?)`;
const tableName = (raw) => {
  const parts = raw.match(/"[^"]+"|\w+/g).map((p) => (p[0] === '"' ? p.slice(1, -1) : p.toLowerCase()));
  return parts.length === 1 ? `public.${parts[0]}` : parts.join(".");
};
const re = (text) => new RegExp(text.replaceAll("NAME", NAME), "i");
const SQL = {
  create: re(String.raw`^create\s+(?:unlogged\s+)?table\s+(?:if\s+not\s+exists\s+)?NAME`),
  drop: re(String.raw`^drop\s+table\s+(?:if\s+exists\s+)?NAME`),
  rls: re(String.raw`^alter\s+table\s+(?:if\s+exists\s+)?(?:only\s+)?NAME\s+(enable|disable)\s+row\s+level\s+security`),
  policy: re(String.raw`^create\s+policy\s+("[^"]+"|\w+)\s+on\s+NAME`),
  dropPolicy: re(String.raw`^drop\s+policy\s+(?:if\s+exists\s+)?("[^"]+"|\w+)\s+on\s+NAME`),
  func: re(String.raw`^create\s+(?:or\s+replace\s+)?function\s+NAME`),
};

/** Follows the migrations in order, so that a later correction counts. */
export function checkMigrations(files) {
  const tables = new Map();
  const policies = new Map();
  const functions = new Map();
  for (const { path, text } of files) {
    for (const { text: sql, line } of statements(text)) {
      const at = { path, line };
      let m;
      if ((m = SQL.create.exec(sql))) {
        const name = tableName(m[1]);
        if (!tables.has(name)) tables.set(name, { ...at, rls: false });
      } else if ((m = SQL.drop.exec(sql))) {
        const name = tableName(m[1]);
        tables.delete(name);
        for (const key of policies.keys()) if (key.startsWith(`${name}|`)) policies.delete(key);
      } else if ((m = SQL.rls.exec(sql))) {
        const table = tables.get(tableName(m[1]));
        if (table) table.rls = m[2].toLowerCase() === "enable";
      } else if ((m = SQL.policy.exec(sql))) {
        const rest = sql.slice(m[0].length);
        const action = /\bfor\s+(all|select|insert|update|delete)\b/i.exec(rest)?.[1].toLowerCase() ?? "all";
        const onlyServer = /\bto\s+"?service_role"?(?=\s|$)(?!\s*,)/i.test(rest);
        const open = /\b(?:using|with\s+check)\s*\(\s*\(*\s*true\s*\)*\s*\)/i.test(rest);
        policies.set(`${tableName(m[2])}|${m[1]}`, { ...at, table: tableName(m[2]), action, bad: open && action !== "select" && !onlyServer });
      } else if ((m = SQL.dropPolicy.exec(sql))) policies.delete(`${tableName(m[2])}|${m[1]}`);
      else if ((m = SQL.func.exec(sql))) {
        const outside = sql.replace(/(\$\w*\$)[\s\S]*?\1/g, " ");
        functions.set(tableName(m[1]), { ...at, bad: /\bsecurity\s+definer\b/i.test(outside) && !/\bset\s+search_path\b/i.test(outside) });
      }
    }
  }
  const problems = [];
  for (const [name, t] of tables) if (name.startsWith("public.") && !t.rls) problems.push({ ...t, rule: "table-without-rls", text: `${name} has no row-level security: anybody with the public key may reach it.` });
  for (const p of policies.values()) if (p.bad) problems.push({ ...p, rule: "open-write", text: `a rule on ${p.table} lets everybody ${p.action === "all" ? "change everything" : p.action}.` });
  for (const [name, f] of functions) if (f.bad) problems.push({ ...f, rule: "unsafe-definer", text: `${name} runs with its owner's rights and has no fixed search_path.` });
  return problems.map(({ path, line, rule, text }) => ({ path, line, rule, text }));
}

function walk(folder) {
  return readdirSync(folder, { withFileTypes: true }).flatMap((entry) => {
    if (entry.isDirectory()) return SKIP.has(entry.name) ? [] : walk(join(folder, entry.name));
    return entry.isFile() && TEXT.test(entry.name) ? [join(folder, entry.name)] : [];
  });
}

export function check(folder) {
  const problems = [];
  const migrations = [];
  for (const full of walk(folder).sort()) {
    if (statSync(full).size > 1_000_000) continue;
    const path = relative(folder, full).split(sep).join("/");
    const text = readFileSync(full, "utf8");
    if (/^supabase\/migrations\/[^/]+\.sql$/.test(path)) migrations.push({ path, text });
    text.split(/\r?\n/).forEach((content, i) => {
      const add = (rule, message) => problems.push({ path, line: i + 1, rule, text: message });
      const key = KEYS.find(([, pattern]) => pattern.test(content))?.[0] ?? (isServiceToken(content) ? "a Supabase service key" : null);
      if (key) add("secret-in-file", `looks like ${key}. Replace it at the provider and use Secrets.`);
      const visible = /\bVITE_\w*(?:SECRET|SERVICE_ROLE|PRIVATE)\w*/.exec(content);
      if (visible && !path.endsWith(".md")) add("secret-in-browser", `${visible[0]}: names that start with VITE_ reach the browser.`);
      if (/\.[jt]sx?$/.test(path) && /^\s*debugger;?\s*$|^\s*(?:describe|it|test)\.only\(/.test(content)) add("leftover", "debugging code was left here.");
      if (/^(?:<{7}|>{7}) /.test(content)) add("leftover", "a merge conflict was not resolved.");
    });
  }
  return [...problems, ...checkMigrations(migrations)];
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const problems = check(process.argv[2] ?? ".");
  const escape = (s) => s.replace(/%/g, "%25").replace(/\r/g, "%0D").replace(/\n/g, "%0A");
  for (const p of problems) {
    console.log(`${p.path}:${p.line}  [${p.rule}] ${p.text}`);
    if (process.env.GITHUB_ACTIONS) console.log(`::error file=${escape(p.path).replace(/,/g, "%2C").replace(/:/g, "%3A")},line=${p.line}::${escape(p.text)}`);
  }
  console.log(problems.length ? `\n${problems.length} problem(s) found.` : "Nothing found by these six checks. That is not proof that the app is safe.");
  process.exitCode = problems.length ? 1 : 0;
}

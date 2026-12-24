import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import test from "node:test";

const at = (path) => new URL(`../${path}`, import.meta.url);
const read = (path) => readFileSync(at(path), "utf8");
const folder = (name) => (name.startsWith("go-") ? "commands" : name.startsWith("role-") ? "agents" : "skills");
const names = ["skills", "agents", "commands"].flatMap((f) => readdirSync(at(f)));
const kind = (prefix) => names.filter((n) => n.startsWith(prefix));

test("the promised numbers are true", () => {
  assert.equal(kind("go-").length, 42);
  assert.equal(kind("role-").length, 53);
  assert.equal(names.length, 225);
});

test("every skill follows Lovable's rules", () => {
  const catalogue = read("CATALOGUE.md");
  const seen = new Set();
  for (const name of names) {
    assert.match(name, /^[a-z0-9]+(-[a-z0-9]+)*$/);
    assert.ok(name.length <= 64 && name !== "goal");
    const text = read(`${folder(name)}/${name}/SKILL.md`);
    const [, found, description] = /^---\nname: (.+)\ndescription: (".+")\n---\n/.exec(text) ?? [];
    assert.equal(found, name);
    assert.ok(JSON.parse(description).startsWith("Use when "), name);
    assert.ok(catalogue.includes(`${folder(name)}/${name}/SKILL.md`), name);
    for (const step of text.match(/^\d\. .+$/gm) ?? []) {
      assert.ok(!seen.has(step.slice(3)), `repeated step in ${name}: ${step}`);
      seen.add(step.slice(3));
    }
    if (name.startsWith("go-")) for (const [, word] of text.matchAll(/`([a-z-]+)`/g)) assert.ok(names.includes(word), `${name}: ${word}`);
  }
});

test("links in the README work", () => {
  for (const [, link] of read("README.md").matchAll(/\]\((?!https?:|#)([^)]+)\)/g)) assert.ok(existsSync(at(link)), link);
});

test("links in every document work", () => {
  for (const file of readdirSync(at("."), { recursive: true }).map((f) => f.replaceAll("\\", "/")).filter((f) => f.endsWith(".md") && !f.startsWith("node_modules/") && !f.endsWith("SKILL.md")))
    for (const [, link] of read(file).matchAll(/(?:\]\(|(?:href|src)=")(?!https?:|#)([^)"#]+)/g)) assert.ok(existsSync(new URL(link, at(file))), `${file}: ${link}`);
});

test("versions agree", () => {
  const version = JSON.parse(read("package.json")).version;
  assert.equal(read("VERSION").trim(), version);
  assert.ok(read("CHANGELOG.md").includes(`## ${version}`));
});

test("every agent says where to look, what to catch, what to return and who comes next", () => {
  const lessons = new Set();
  for (const name of kind("role-")) {
    const text = read(`agents/${name}/SKILL.md`);
    for (const part of ["Look first","Work","Answer with","Limits"]) assert.ok(text.includes(`## ${part}\n`), `${name}: ${part}`);
    const lesson = text.split("## The mistake")[1].split("\n## ")[0];
    assert.ok(!lessons.has(lesson), name);
    lessons.add(lesson);
    for (const [, next] of text.split("## Continue with")[1].split("\n## ")[0].matchAll(/`([a-z0-9-]+)`/g)) assert.ok(next !== name && names.includes(next), `${name}: ${next}`);
  }
});

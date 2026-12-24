import assert from "node:assert/strict";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test, { after } from "node:test";
import { pathToFileURL } from "node:url";
import { example } from "./helpers.mjs";

const folder = mkdtempSync(join(tmpdir(), "creative-"));
after(() => rmSync(folder, { recursive: true, force: true }));
function load(skill) {
  const path = join(folder, `${skill}.ts`);
  writeFileSync(path, example(skill, "ts"));
  return import(pathToFileURL(path).href);
}

test("build-color-system calculates contrast as WCAG does", async () => {
  const { contrast, failingPairs, luminance } = await load("build-color-system");
  assert.equal(contrast("#000000", "#ffffff"), 21);
  assert.equal(contrast("#ffffff", "#ffffff"), 1);
  // The famous neighbours: #767676 passes on white and #777777 does not.
  assert.deepEqual(failingPairs([{ name: "ok", text: "#767676", background: "#ffffff" }, { name: "bad", text: "#777777", background: "#ffffff" }, { name: "large", text: "#777777", background: "#ffffff", minimum: 3 }]), ["bad"]);
  assert.throws(() => luminance("#fff"));
});

test("model-complex-interactions: old answers and random sequences never break it", async () => {
  const { next } = await load("model-complex-interactions");
  const saving = next({ name: "idle" }, { type: "save", request: 1 });
  assert.equal(next(saving, { type: "save", request: 2 }), saving);
  const second = next(next(saving, { type: "edit" }), { type: "save", request: 2 });
  assert.equal(next(second, { type: "ok", request: 1 }), second);
  assert.deepEqual(next(second, { type: "error", request: 2, message: "x" }), { name: "failed", message: "x" });
  let state = { name: "idle" }, seed = 1, request = 0;
  for (let i = 0; i < 5000; i++) {
    seed = (seed * 48271) % 2147483647;
    const event = [{ type: "save", request: ++request }, { type: "ok", request: request - (seed % 3) }, { type: "error", request, message: "m" }, { type: "edit" }][seed % 4];
    const before = state;
    state = next(state, event);
    if (state.name === "saved") assert.ok(before === state || (before.name === "saving" && before.request === event.request));
    assert.ok(["idle", "saving", "saved", "failed"].includes(state.name));
  }
});

test("choreograph-scroll stays between 0 and 1, including short scenes", async () => {
  const { sceneProgress, between } = await load("choreograph-scroll");
  assert.deepEqual([500, 0, -1000, -2000, -9000].map((top) => sceneProgress(top, 3000, 1000)), [0, 0, 0.5, 1, 1]);
  assert.deepEqual([10, 0, -10].map((top) => sceneProgress(top, 500, 1000)), [0, 1, 1]);
  assert.deepEqual([0, 0.5, 0.9].map((p) => between(p, 0.25, 0.75)), [0, 0.5, 1]);
});

test("animate-page-transitions always changes the page", async () => {
  const { changeView } = await load("animate-page-transitions");
  let changes = 0;
  const update = () => void changes++;
  await changeView(update, { reducedMotion: false });
  await changeView(update, { reducedMotion: true, start: () => assert.fail() });
  await changeView(update, { reducedMotion: false, start: (u) => { u(); return { finished: Promise.reject(new Error("skipped")) }; } });
  assert.equal(changes, 3);
});

test("add-background-video, build-3d-scene and hunt-visual-bugs", async () => {
  const { mayAutoplay } = await load("add-background-video");
  const env = { reducedMotion: false, saveData: false, userPaused: false, visible: true };
  assert.equal(mayAutoplay(env), true);
  for (const change of [{ reducedMotion: true }, { saveData: true }, { userPaused: true }, { visible: false }]) assert.equal(mayAutoplay({ ...env, ...change }), false);
  const { renderBudget } = await load("build-3d-scene");
  let ratio = 2;
  for (let i = 0; i < 50; i++) ratio = renderBudget({ pixelRatio: 3, frameMs: 40, current: ratio });
  assert.equal(ratio, 0.75);
  for (let i = 0; i < 50; i++) ratio = renderBudget({ pixelRatio: 3, frameMs: 8, current: ratio });
  assert.equal(ratio, 2);
  const { overflowing } = await load("hunt-visual-bugs");
  assert.deepEqual(overflowing([{ left: 0, right: 375, width: 375, label: "ok" }, { left: 10, right: 400, width: 390, label: "wide" }, { left: -20, right: 50, width: 70, label: "left" }, { left: 500, right: 500, width: 0, label: "hidden" }], 375), ["wide", "left"]);
});

test("marketing calculations", async () => {
  const { campaignMath } = await load("plan-a-campaign");
  assert.deepEqual(campaignMath({ orders: 20, visitToOrder: 0.02, costPerVisit: 0.5, profitPerOrder: 40 }), { visits: 1000, spend: 500, costPerOrder: 25, result: 300 });
  assert.throws(() => campaignMath({ orders: 1, visitToOrder: 0, costPerVisit: 1, profitPerOrder: 1 }));
  const { visitorsPerVersion } = await load("test-marketing-ideas");
  assert.ok(Math.abs(visitorsPerVersion(0.05, 0.2) - 8155) < 10);
  for (const bad of [[0, 0.1], [0.5, 2], [0.1, 0]]) assert.throws(() => visitorsPerVersion(...bad));
  const { campaignLink } = await load("measure-campaigns");
  assert.equal(campaignLink("https://example.com/a?x=1#top", { source: "Instagram", medium: "social", campaign: "Promoção de Verão!" }), "https://example.com/a?x=1&utm_source=instagram&utm_medium=social&utm_campaign=promocao-de-verao#top");
  assert.throws(() => campaignLink("https://example.com", { source: "ana@example.com", medium: "email", campaign: "x" }), /PERSONAL/);
  assert.throws(() => campaignLink("https://example.com", { source: "!!!", medium: "email", campaign: "x" }), /EMPTY_SOURCE/);
});

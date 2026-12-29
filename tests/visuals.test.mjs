import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import {
  drillsOf,
  fieldLinks,
  gradeBoard,
  gradeRound,
  nextOpenSession,
  pointInHotspot,
  sameOrder,
  sameSet,
  tapHits,
} from "../js/visuals.js";
import { emptyState, loadState, stateFromImport } from "../js/store.js";

const pack = JSON.parse(readFileSync(new URL("../content/visuals.json", import.meta.url)));
const looks = JSON.parse(readFileSync(new URL("../content/looks.json", import.meta.url)));

test("hotspot uses top-left normalised coordinates", () => {
  const spot = { x: 0.36, y: 0.36, w: 0.2, h: 0.52 };
  assert.equal(pointInHotspot(0.46, 0.5, spot, 350, 260), true);
  assert.equal(pointInHotspot(0.05, 0.05, spot, 350, 260), false);
});

test("small hotspots stay thumb-friendly without moving the centre", () => {
  const spot = { x: 0.455, y: 0.08, w: 0.1, h: 0.26 };
  assert.equal(pointInHotspot(0.505, 0.21, spot, 320, 140), true);
  assert.equal(tapHits(0.5, 0.2, [spot], 320, 140), true);
});

test("each drill interaction grades from the manifest", () => {
  const tap = pack.rounds.find((round) => round.id === "R01");
  const order = pack.rounds.find((round) => round.id === "R02");
  const choice = pack.rounds.find((round) => round.id === "R04");
  const match = pack.rounds.find((round) => round.id === "R10");
  assert.equal(gradeRound(tap, { hit: true }), true);
  assert.equal(gradeRound(tap, { hit: false }), false);
  assert.equal(gradeRound(order, { order: ["left", "right", "middle"] }), true);
  assert.equal(gradeRound(order, { order: ["left", "middle", "right"] }), false);
  assert.equal(gradeRound(choice, { choice: "b" }), true);
  assert.equal(gradeRound(match, { picks: ["theology", "literature"] }), true);
  assert.equal(sameSet(["a", "b"], ["b", "a"]), true);
  assert.equal(sameOrder(["a", "b"], ["b", "a"]), false);
});

test("sessions stay in groups of five and progress survives old saves", () => {
  assert.equal(pack.sessions.length, 4);
  assert.ok(pack.sessions.every((session) => session.rounds.length === 5));
  const drills = drillsOf({});
  assert.equal(nextOpenSession(pack, drills).id, "S1");
  const imported = stateFromImport({
    app: "polymath",
    version: 1,
    progress: { completed: { "001-farming-and-first-cities": "2026-12-01" }, streak: 2, quiz: {} },
    cards: {},
  });
  assert.equal(imported.progress.completed["001-farming-and-first-cities"], "2026-12-01");
  assert.deepEqual(imported.progress.drills.rounds, {});
  const blank = emptyState();
  assert.equal(blank.progress.drills.lastSession, null);
  assert.equal(typeof loadState, "function");
});

test("lesson looks stay optional and boards grade", () => {
  assert.ok(looks.lessons["001-farming-and-first-cities"].hook.prompt);
  assert.equal(gradeBoard("golden-mean", { mean: "courage" }), true);
  assert.equal(gradeBoard("supply-demand", { sd: true }), true);
  assert.equal(gradeBoard("language-families", { branch: "italic" }), false);
});

test("field links come from real curriculum connections", () => {
  const curriculum = JSON.parse(readFileSync(new URL("../content/curriculum.json", import.meta.url)));
  const fields = JSON.parse(readFileSync(new URL("../content/fields.json", import.meta.url))).fields;
  const links = fieldLinks(curriculum, fields);
  assert.equal(links.names.length, 9);
  assert.ok(links.edges.length > 8);
});

import assert from "node:assert/strict";
import test from "node:test";
import { nextIntervalDays, rateCard } from "../js/fsrs.js";

function blank() {
  return {
    id: "001#0",
    lessonId: "001",
    index: 0,
    front: "Q",
    back: "A",
    field: "History",
    core: true,
    stability: 0,
    difficulty: 0,
    due: 0,
    lastReview: null,
    reps: 0,
    lapses: 0,
    state: "new",
    scheduledDays: 0,
  };
}

const now = new Date(2026, 11, 16, 12, 0, 0).getTime();

test("a new Good card at 90% is due in 3 days", () => {
  const next = rateCard(blank(), 3, now, 0.9);
  assert.equal(next.state, "review");
  assert.equal(next.scheduledDays, 3);
  assert.ok(Math.abs(next.stability - 3.173) < 1e-9);
  assert.equal(next.reps, 1);
  assert.equal(next.due, now + 3 * 86400000);
});

test("a new Easy card at 90% is due in 16 days", () => {
  const next = rateCard(blank(), 4, now, 0.9);
  assert.equal(next.scheduledDays, 16);
  assert.ok(Math.abs(next.stability - 15.69105) < 1e-9);
});

test("light mode's 85% target waits longer than 90%", () => {
  assert.ok(nextIntervalDays(3.173, 0.85) > nextIntervalDays(3.173, 0.9));
  const light = rateCard(blank(), 3, now, 0.85);
  const normal = rateCard(blank(), 3, now, 0.9);
  assert.ok(light.scheduledDays > normal.scheduledDays);
});

test("Again stays in the session and Good the same day graduates", () => {
  const again = rateCard(blank(), 1, now, 0.9);
  assert.equal(again.state, "learning");
  assert.equal(again.due, now);
  assert.equal(again.scheduledDays, 0);
  const good = rateCard(again, 3, now + 30 * 1000, 0.9);
  assert.equal(good.state, "review");
  assert.ok(good.scheduledDays >= 1);
  assert.ok(good.stability > 0);
});

test("a lapse enters relearning and can graduate again", () => {
  let card = rateCard(blank(), 3, now, 0.9);
  card = rateCard(card, 1, now + 5 * 86400000, 0.9);
  assert.equal(card.state, "relearning");
  assert.equal(card.lapses, 1);
  card = rateCard(card, 3, now + 5 * 86400000 + 60 * 1000, 0.9);
  assert.equal(card.state, "review");
  assert.ok(card.scheduledDays >= 1);
});

test("Hard on a new card waits ten minutes", () => {
  const hard = rateCard(blank(), 2, now, 0.9);
  assert.equal(hard.state, "learning");
  assert.equal(hard.due, now + 10 * 60 * 1000);
});

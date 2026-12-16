// Lightweight FSRS-5 scheduler, matching the formulas in ts-fsrs
// (open-spaced-repetition/ts-fsrs, model fsrs-5): default 19 weights,
// forgetting curve, short-term stability, and the post-lapse clamp.
// Ratings: 1 Again, 2 Hard, 3 Good, 4 Easy.

const DECAY = 0.5;
const FACTOR = 19 / 81;
const BOUNDS = Object.freeze({ sMin: 0.01, sMax: 36500, dMin: 1, dMax: 10 });

export const FSRS_WEIGHTS = Object.freeze([
  0.40255, 1.18385, 3.173, 15.69105, 7.1949, 0.5345, 1.4604, 0.0046, 1.54575,
  0.1192, 1.01925, 1.9395, 0.11, 0.29605, 2.2698, 0.2315, 2.9898, 0.51655, 0.6621,
]);

export const RETENTION_NORMAL = 0.9;
export const RETENTION_LIGHT = 0.85;
const DAY_MS = 86400000;
const W = FSRS_WEIGHTS;

function roundTo(value, digits) {
  const p = 10 ** digits;
  return Math.round(value * p) / p;
}

function clamp(value, min, max) {
  return Math.min(Math.max(value, min), max);
}

export function calendarDaysBetween(fromMs, toMs) {
  const a = new Date(fromMs);
  const b = new Date(toMs);
  const utcA = Date.UTC(a.getFullYear(), a.getMonth(), a.getDate());
  const utcB = Date.UTC(b.getFullYear(), b.getMonth(), b.getDate());
  return Math.max(0, Math.round((utcB - utcA) / DAY_MS));
}

function forgettingCurve(elapsedDays, stability) {
  return roundTo((1 + (FACTOR * elapsedDays) / stability) ** -DECAY, 8);
}

function initStability(grade) {
  return clamp(W[grade - 1], BOUNDS.sMin, BOUNDS.sMax);
}

function initDifficulty(grade) {
  const difficulty = W[4] - Math.exp((grade - 1) * W[5]) + 1;
  return clamp(roundTo(difficulty, 8), BOUNDS.dMin, BOUNDS.dMax);
}

export function nextIntervalDays(stability, retention) {
  const safe = clamp(retention, 0.7, 0.97);
  const modifier = roundTo((safe ** (1 / -DECAY) - 1) / FACTOR, 8);
  return Math.max(1, Math.round(stability * modifier));
}

function linearDamping(delta, oldDifficulty) {
  return roundTo((delta * (10 - oldDifficulty)) / 9, 8);
}

function meanReversion(initial, current) {
  return roundTo(W[7] * initial + (1 - W[7]) * current, 8);
}

function nextDifficulty(difficulty, grade) {
  const delta = -W[6] * (grade - 3);
  const next = difficulty + linearDamping(delta, difficulty);
  return clamp(meanReversion(initDifficulty(4), next), BOUNDS.dMin, BOUNDS.dMax);
}

function nextRecallStability(difficulty, stability, retrievability, grade) {
  const hardPenalty = grade === 2 ? W[15] : 1;
  const easyBonus = grade === 4 ? W[16] : 1;
  const value =
    stability *
    (1 +
      Math.exp(W[8]) *
        (11 - difficulty) *
        stability ** -W[9] *
        (Math.exp((1 - retrievability) * W[10]) - 1) *
        hardPenalty *
        easyBonus);
  return roundTo(clamp(value, BOUNDS.sMin, BOUNDS.sMax), 8);
}

function nextForgetStability(difficulty, stability, retrievability) {
  const value =
    W[11] *
    difficulty ** -W[12] *
    ((stability + 1) ** W[13] - 1) *
    Math.exp((1 - retrievability) * W[14]);
  return roundTo(clamp(value, BOUNDS.sMin, BOUNDS.sMax), 8);
}

function nextShortTermStability(stability, grade) {
  const value = stability * Math.exp(W[17] * (grade - 3 + W[18]));
  return roundTo(clamp(value, BOUNDS.sMin, BOUNDS.sMax), 8);
}

function nextMemory(memory, elapsedDays, grade) {
  if (!memory) {
    return { difficulty: initDifficulty(grade), stability: initStability(grade) };
  }
  const { difficulty: d, stability: s } = memory;
  const retrievability = forgettingCurve(elapsedDays, s);
  let stability;
  if (elapsedDays === 0) {
    stability = nextShortTermStability(s, grade);
  } else if (grade === 1) {
    const afterFail = nextForgetStability(d, s, retrievability);
    const floor = s / Math.exp(W[17] * W[18]);
    stability = clamp(roundTo(floor, 8), BOUNDS.sMin, afterFail);
  } else {
    stability = nextRecallStability(d, s, retrievability, grade);
  }
  return { difficulty: nextDifficulty(d, grade), stability };
}

function blankResult(card) {
  return { ...card };
}

/**
 * Apply one FSRS-5 rating.
 * Again and Hard on a card that has not graduated stay in the session
 * (due now, or in 10 minutes for Hard). Good and Easy graduate to a
 * day-scale interval. A lapse on a review card enters relearning.
 */
export function rateCard(card, grade, now, retention) {
  if (grade < 1 || grade > 4) throw new Error(`Invalid grade ${grade}`);
  const out = blankResult(card);
  const memory = card.reps > 0 ? { difficulty: card.difficulty, stability: card.stability } : null;
  const elapsed = card.lastReview ? calendarDaysBetween(card.lastReview, now) : 0;
  const next = nextMemory(memory, elapsed, grade);
  out.difficulty = next.difficulty;
  out.stability = next.stability;
  out.lastReview = now;
  out.reps = (card.reps || 0) + 1;

  const wasReview = card.state === "review";
  const graduate = () => {
    const days = nextIntervalDays(next.stability, retention);
    out.state = "review";
    out.scheduledDays = days;
    out.due = now + days * DAY_MS;
  };

  if (wasReview && grade === 1) {
    out.state = "relearning";
    out.lapses = (card.lapses || 0) + 1;
    out.scheduledDays = 0;
    out.due = now;
    return out;
  }

  if (card.state === "review" && grade !== 1) {
    graduate();
    return out;
  }

  if (card.state === "relearning" || card.state === "learning") {
    if (grade === 1) {
      out.state = card.state;
      out.scheduledDays = 0;
      out.due = now;
      return out;
    }
    if (grade === 2) {
      out.state = card.state;
      out.scheduledDays = 0;
      out.due = now + 10 * 60 * 1000;
      return out;
    }
    graduate();
    return out;
  }

  if (grade === 1) {
    out.state = "learning";
    out.scheduledDays = 0;
    out.due = now;
    return out;
  }
  if (grade === 2) {
    out.state = "learning";
    out.scheduledDays = 0;
    out.due = now + 10 * 60 * 1000;
    return out;
  }
  graduate();
  return out;
}

export function formatGap(ms) {
  if (ms < 45 * 1000) return "now";
  const minutes = Math.round(ms / 60000);
  if (minutes < 90) return `${minutes}m`;
  const hours = Math.round(ms / 3600000);
  if (hours < 36) return `${hours}h`;
  const days = Math.round(ms / DAY_MS);
  if (days < 30) return `${days}d`;
  if (days < 365) return `${Math.round(days / 30)}mo`;
  return `${Math.round(days / 365)}y`;
}

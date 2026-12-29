const KEY = "polymath.v1";

export function emptyState() {
  return {
    version: 1,
    progress: {
      completed: {},
      streak: 0,
      lastStudyDate: null,
      quiz: {},
      drills: { rounds: {}, sessions: {}, lastSession: null },
    },
    cards: {},
    settings: {
      theme: "paper",
      light: false,
    },
    reflections: {},
    bypassWeek: null,
  };
}

export function loadState() {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return emptyState();
    const data = JSON.parse(raw);
    const base = emptyState();
    if (!data || data.version !== 1) return base;
    return {
      ...base,
      ...data,
      progress: {
        ...base.progress,
        ...(data.progress || {}),
        drills: {
          ...base.progress.drills,
          ...((data.progress && data.progress.drills) || {}),
          rounds: { ...base.progress.drills.rounds, ...(((data.progress && data.progress.drills) || {}).rounds || {}) },
          sessions: { ...base.progress.drills.sessions, ...(((data.progress && data.progress.drills) || {}).sessions || {}) },
        },
      },
      settings: { ...base.settings, ...(data.settings || {}), theme: "paper" },
      cards: data.cards && typeof data.cards === "object" ? data.cards : {},
      reflections: data.reflections && typeof data.reflections === "object" ? data.reflections : {},
    };
  } catch {
    return emptyState();
  }
}

export function saveState(state) {
  localStorage.setItem(KEY, JSON.stringify(state));
}

export function exportPayload(state) {
  return {
    app: "polymath",
    version: 1,
    exportedAt: new Date().toISOString(),
    progress: state.progress,
    cards: state.cards,
    settings: state.settings,
    reflections: state.reflections,
    bypassWeek: state.bypassWeek,
  };
}

export function stateFromImport(parsed) {
  if (!parsed || parsed.app !== "polymath" || parsed.version !== 1) {
    throw new Error("This file is not a Polymath progress export.");
  }
  if (!parsed.progress || typeof parsed.progress !== "object" || !parsed.cards || typeof parsed.cards !== "object") {
    throw new Error("The file is missing progress or cards.");
  }
  const base = emptyState();
  return {
    ...base,
    progress: {
      ...base.progress,
      ...parsed.progress,
      drills: {
        ...base.progress.drills,
        ...((parsed.progress && parsed.progress.drills) || {}),
        rounds: { ...base.progress.drills.rounds, ...(((parsed.progress && parsed.progress.drills) || {}).rounds || {}) },
        sessions: { ...base.progress.drills.sessions, ...(((parsed.progress && parsed.progress.drills) || {}).sessions || {}) },
      },
    },
    cards: parsed.cards,
    settings: { ...base.settings, ...(parsed.settings || {}), theme: "paper" },
    reflections: parsed.reflections && typeof parsed.reflections === "object" ? parsed.reflections : {},
    bypassWeek: parsed.bypassWeek || null,
  };
}

export function localISO(ms = Date.now()) {
  const d = new Date(ms);
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${d.getFullYear()}-${m}-${day}`;
}

export function weekKey(ms = Date.now()) {
  const d = new Date(ms);
  const mondayOffset = (d.getDay() + 6) % 7;
  d.setDate(d.getDate() - mondayOffset);
  return localISO(d.getTime());
}

export function shiftDays(iso, days) {
  const [y, m, d] = iso.split("-").map(Number);
  const dt = new Date(y, m - 1, d);
  dt.setDate(dt.getDate() + days);
  return localISO(dt.getTime());
}

export function markStudied(progress, ms = Date.now()) {
  const today = localISO(ms);
  if (progress.lastStudyDate === today) return progress;
  const yesterday = shiftDays(today, -1);
  const streak = progress.lastStudyDate === yesterday ? (progress.streak || 0) + 1 : 1;
  return { ...progress, streak, lastStudyDate: today };
}

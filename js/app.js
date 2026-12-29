import { rateCard, formatGap, RETENTION_LIGHT, RETENTION_NORMAL } from "./fsrs.js";
import {
  loadState,
  saveState,
  exportPayload,
  stateFromImport,
  localISO,
  weekKey,
  markStudied,
} from "./store.js";
import { parseResources } from "./resources.js";
import {
  afterHTML,
  boardHTML,
  choiceHTML,
  connectionRingHTML,
  creditLine,
  drillsOf,
  fieldImage,
  fieldLinks,
  fieldShort,
  gradeBoard,
  gradeRound,
  hotspotMarksHTML,
  imageById,
  lookFor,
  nextOpenSession,
  orderHTML,
  pictureStageHTML,
  roundById,
  sessionById,
  sessionScore,
  tapHits,
  visualSrc,
} from "./visuals.js";

const STEPS = ["hook", "ideas", "links", "quiz", "cards", "sources"];
const STEP_LABEL = {
  hook: "Hook",
  ideas: "Ideas",
  links: "Links",
  quiz: "Quiz",
  cards: "Cards",
  sources: "Sources",
};

const ui = {
  tab: "today",
  viewingId: null,
  returnTo: null,
  step: "hook",
  ideaIndex: 0,
  quizIndex: 0,
  quizPicks: [],
  furthest: 0,
  flipped: false,
  query: "",
  writtenFilter: "all",
  fieldFilter: "all",
  pane: "lessons",
  resourceQuery: "",
  resourceField: "all",
  map: { type: null, key: null },
  overlay: null,
  resetArmed: false,
  ringField: null,
  drill: {
    sessionId: null,
    index: 0,
    answered: false,
    ok: false,
    reply: {},
    zoom: false,
  },
  look: {
    key: "",
    answered: false,
    ok: false,
    reply: {},
    zoom: false,
  },
};

let state = loadState();
let fields = [];
let fieldByName = new Map();
let curriculum = null;
let metaById = new Map();
let lessons = new Map();
let resources = [];
let visuals = null;
let looks = null;
let reviewQueue = null;
let ready = false;
let toastTimer = 0;
let installPrompt = null;

const $ = (id) => document.getElementById(id);

function esc(value) {
  return String(value ?? "").replace(/[&<>"']/g, (ch) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;",
  }[ch]));
}

function isSharperTerm(inner) {
  const text = inner.trim();
  if (text.length < 3 || text.length > 48) return false;
  if (/\b(?:AD|BC|BCE|CE)\b/.test(text)) return false;
  if (/\d{3,}/.test(text)) return false;
  if (/[+\-*/=]/.test(text) && /\d/.test(text)) return false;
  if (/\d:\d/.test(text)) return false;
  if (!/[A-Za-z]/.test(text)) return false;
  const commas = (text.match(/,/g) || []).length;
  const words = text.split(/\s+/).filter(Boolean);
  const capitals = text.match(/\b[A-Z][a-z]+/g) || [];
  if (commas >= 2 && !/or\s+['‘]/.test(text)) return false;
  if (commas >= 1 && capitals.length >= 3) return false;
  if (commas === 1 && words.length > 6 && !/or\s+['‘]/.test(text)) return false;
  return true;
}

function pictureSrc(src) {
  const value = String(src || "");
  if (!/^images\/lessons\/[a-z0-9._-]+\.(webp|svg|jpg|jpeg|png)$/.test(value)) return "";
  return `./${value}`;
}

function pictureHTML(picture, extraClass = "", reveal = true) {
  const src = pictureSrc(picture?.src);
  if (!src || !picture?.alt) return "";
  const diagram = src.endsWith(".svg") ? " is-diagram" : "";
  const caption = reveal && picture.caption ? `<span class="caption">${esc(picture.caption)}</span>` : "";
  const credit = reveal && picture.credit
    ? picture.creditUrl
      ? `<a class="credit" href="${esc(picture.creditUrl)}" target="_blank" rel="noopener noreferrer">${esc(picture.credit)}</a>`
      : `<span class="credit">${esc(picture.credit)}</span>`
    : "";
  return `<figure class="picture${diagram}${extraClass ? ` ${extraClass}` : ""}">
    <img src="${esc(src)}" alt="${esc(picture.alt)}" decoding="async">
    ${caption || credit ? `<figcaption>${caption}${credit}</figcaption>` : ""}
  </figure>`;
}

function fieldThumb(name, size = 56) {
  const src = fieldImage(name);
  if (!src) return `<span class="dot" style="background:${colourOf(name)}"></span>`;
  return `<img class="field-thumb" src="${esc(src)}" alt="" width="${size}" height="${size}">`;
}

function ensureLook(key) {
  if (ui.look.key !== key) {
    ui.look = { key, answered: false, ok: false, reply: {}, zoom: false };
  }
}

function lookBlock(lesson, picture, look, key) {
  if (!look) return pictureHTML(picture, "is-hero");
  ensureLook(key);
  const answered = ui.look.answered;
  const src = pictureSrc(picture?.src);
  const board = look.interaction === "board" ? boardHTML(look.board, { ...ui.look.reply, locked: answered }) : "";
  const stage = look.interaction === "board" || !src
    ? board
    : pictureStageHTML({
        src,
        alt: answered ? picture.alt : "Lesson picture. Work out the prompt from what you can see.",
        answered,
        zoom: !!look.zoom,
        tap: look.interaction === "tap",
        mark: answered && look.interaction === "tap" ? hotspotMarksHTML(look.hotspots, ui.look.reply) : "",
        focusY: look.hotspots?.[0]?.y,
      });
  let controls = "";
  if (!answered && look.interaction === "choice") controls = choiceHTML(look.choices, ui.look.reply.choice, look.answer, false, "look-choice");
  if (!answered && look.interaction === "reveal") controls = `<button type="button" class="primary" data-action="look-reveal">Reveal</button>`;
  if (!answered && look.interaction === "tap") controls = `<p class="muted">Tap the picture. Zoom first if a detail is small.</p>`;
  const after = answered
    ? afterHTML({
        caption: picture?.caption,
        credit: picture?.creditUrl
          ? `<a href="${esc(picture.creditUrl)}" target="_blank" rel="noopener noreferrer">${esc(picture.credit || "")}</a>`
          : esc(picture?.credit || ""),
        feedback: look.feedback,
        ok: ui.look.ok,
      })
    : "";
  return `<section class="look-block">
    <p class="look-prompt">${esc(look.prompt)}</p>
    ${stage}
    ${controls}
    ${after}
  </section>`;
}

function lessonPictures(lesson) {
  const items = [];
  const seen = new Set();
  const add = (picture) => {
    if (!picture?.src || seen.has(picture.src)) return;
    seen.add(picture.src);
    items.push(picture);
  };
  add(lesson?.picture);
  for (const idea of lesson?.ideas || []) add(idea.picture);
  return items;
}

function lessonText(value) {
  const text = String(value ?? "");
  const re = /\(([^)]+)\)/g;
  let html = "";
  let last = 0;
  let match;
  while ((match = re.exec(text))) {
    html += esc(text.slice(last, match.index));
    if (isSharperTerm(match[1])) html += `(<span class="term">${esc(match[1])}</span>)`;
    else html += esc(match[0]);
    last = match.index + match[0].length;
  }
  html += esc(text.slice(last));
  return html;
}

function hex(value) {
  return /^#[0-9a-fA-F]{6}$/.test(value || "") ? value : "#9c4a24";
}

async function fetchJson(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Could not load ${url}`);
  return res.json();
}

function parseISO(iso) {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, m - 1, d).getTime();
}

function fieldOf(name) {
  return fieldByName.get(name) || fields[0];
}

function colourOf(name) {
  return hex(fieldOf(name)?.colour?.main);
}

function isAvailable(id) {
  return lessons.has(id);
}

function titleOf(meta) {
  return lessons.get(meta.id)?.title || meta.title;
}

function todayMeta() {
  for (const meta of curriculum.lessons) {
    if (!state.progress.completed[meta.id]) return meta;
  }
  return curriculum.lessons[curriculum.lessons.length - 1];
}

function activeMeta() {
  if (ui.viewingId && metaById.has(ui.viewingId)) return metaById.get(ui.viewingId);
  return todayMeta();
}

function currentLesson() {
  const meta = activeMeta();
  return meta ? lessons.get(meta.id) || null : null;
}

function retention() {
  return state.settings.light ? RETENTION_LIGHT : RETENTION_NORMAL;
}

function cardIsCore(card, index, all) {
  if (all.some((item) => item.star || item.core)) return !!(card.star || card.core);
  return index < 3;
}

function isDue(card, now = Date.now()) {
  if (!card || card.due == null) return false;
  if (state.settings.light && !card.core) return false;
  return card.due <= now;
}

function buildQueue() {
  const now = Date.now();
  return Object.values(state.cards)
    .filter((card) => isDue(card, now))
    .sort((a, b) => {
      const rank = (card) => (card.state === "learning" || card.state === "relearning" ? 0 : card.state === "review" ? 1 : 2);
      return rank(a) - rank(b) || a.due - b.due || a.lessonId.localeCompare(b.lessonId) || a.index - b.index;
    })
    .map((card) => card.id);
}

function dueCount() {
  if (reviewQueue && ui.tab === "review") return reviewQueue.length;
  return Object.values(state.cards).filter((card) => isDue(card)).length;
}

function lessonDaysThisWeek() {
  const wk = weekKey();
  const dates = new Set();
  for (const iso of Object.values(state.progress.completed)) {
    if (typeof iso === "string" && weekKey(parseISO(iso)) === wk) dates.add(iso);
  }
  return dates.size;
}

function completedLessonToday() {
  const today = localISO();
  return Object.values(state.progress.completed).includes(today);
}

function isConnectDay() {
  if (state.bypassWeek === weekKey()) return false;
  return lessonDaysThisWeek() >= 6 && !completedLessonToday();
}

function showingConnect() {
  return ui.tab === "today" && !ui.viewingId && isConnectDay();
}

function quizDone(lesson) {
  return !!lesson && lesson.quiz.every((_, index) => Number.isInteger(ui.quizPicks[index]));
}

function linksFor(id) {
  const lesson = lessons.get(id);
  const items = [];
  const seen = new Set();
  const add = (lessonId, why, field) => {
    if (!lessonId || lessonId === id || seen.has(lessonId) || !metaById.has(lessonId)) return;
    seen.add(lessonId);
    const meta = metaById.get(lessonId);
    items.push({ lessonId, why: why || "", field: field || meta.field, meta });
  };
  for (const link of lesson?.connects || []) add(link.lessonId, link.why, link.field);
  for (const edge of curriculum.connections) {
    if (edge.from === id) add(edge.to, edge.why);
    else if (edge.to === id) add(edge.from, edge.why);
  }
  return items;
}

function ensureCards(lesson) {
  const light = state.settings.light;
  lesson.cards.forEach((card, index) => {
    const id = `${lesson.id}#${index}`;
    const core = cardIsCore(card, index, lesson.cards);
    const existing = state.cards[id];
    if (!existing) {
      state.cards[id] = {
        id,
        lessonId: lesson.id,
        index,
        front: card.front,
        back: card.back,
        field: lesson.field,
        core,
        stability: 0,
        difficulty: 0,
        due: light && !core ? null : Date.now(),
        lastReview: null,
        reps: 0,
        lapses: 0,
        state: "new",
        scheduledDays: 0,
      };
    } else {
      existing.front = card.front;
      existing.back = card.back;
      existing.field = lesson.field;
      existing.core = core;
      if (!light && existing.reps === 0 && existing.due == null) existing.due = Date.now();
    }
  });
  saveState(state);
}

function persist() {
  saveState(state);
}

function toast(message) {
  const el = $("toast");
  el.textContent = message;
  el.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    el.hidden = true;
  }, 3200);
}

function applyTheme() {
  state.settings.theme = "paper";
  document.documentElement.dataset.theme = "paper";
  document.documentElement.style.colorScheme = "only light";
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", "#f5f5f7");
}

function parseHash() {
  const raw = location.hash.replace(/^#/, "");
  if (!raw) return { tab: "today" };
  const [name, arg] = raw.split("/");
  if (name === "lesson" && arg) return { tab: "today", lesson: decodeURIComponent(arg) };
  if (name === "library") return { tab: "library", pane: ["lessons", "fields", "resources"].includes(arg) ? arg : "lessons" };
  if (name === "drills") return { tab: "drills", session: arg || null };
  if (name === "today" || name === "review" || name === "map") return { tab: name };
  return { tab: "today" };
}

function applyRoute() {
  const route = parseHash();
  const prev = ui.tab;
  ui.tab = route.tab;
  if (route.pane) ui.pane = route.pane;
  if (route.tab === "drills") {
    if (route.session && sessionById(visuals, route.session)) {
      if (ui.drill.sessionId !== route.session) startDrillSession(route.session);
    } else if (!route.session) {
      ui.drill.sessionId = null;
    }
  }
  if (route.tab === "review" && prev !== "review") {
    reviewQueue = buildQueue();
    ui.flipped = false;
  }
  if (route.lesson && metaById.has(route.lesson)) {
    if (ui.viewingId !== route.lesson) {
      ui.viewingId = route.lesson;
      ui.step = "hook";
      ui.ideaIndex = 0;
      ui.quizIndex = 0;
      ui.quizPicks = [];
      ui.furthest = state.progress.completed[route.lesson] ? STEPS.length - 1 : 0;
    }
  } else if (route.tab === "today" && ui.viewingId) {
    ui.viewingId = null;
    ui.step = "hook";
    ui.ideaIndex = 0;
    ui.quizIndex = 0;
    ui.quizPicks = [];
    const today = todayMeta();
    ui.furthest = state.progress.completed[today.id] ? STEPS.length - 1 : 0;
  }
}

function goStep(step) {
  const lesson = currentLesson();
  const index = STEPS.indexOf(step);
  if (!lesson || index < 0) return;
  const done = !!state.progress.completed[lesson.id];
  if (!done && index > ui.furthest + 1) return;
  if (!done && (step === "cards" || step === "sources") && !quizDone(lesson)) return;
  if (step === "cards" || step === "sources") ensureCards(lesson);
  ui.step = step;
  ui.furthest = Math.max(ui.furthest, index);
  render({ scrollStep: true });
}

function paintChrome() {
  const meta = ui.tab === "today" ? activeMeta() : null;
  const sub = $("subtitle");
  if (ui.tab === "today" && ui.viewingId && meta) sub.textContent = showingConnect() ? "Connect day" : `Day ${meta.day} · ${meta.field}`;
  else if (ui.tab === "today") sub.textContent = showingConnect() ? "Connect day" : "Nine fields, one picture";
  else if (ui.tab === "drills") sub.textContent = "Look, then answer";
  else if (ui.tab === "review") sub.textContent = "Spaced repetition";
  else if (ui.tab === "map") sub.textContent = "Nine fields, one map";
  else sub.textContent = "180 days";
  $("streak-count").textContent = String(state.progress.streak || 0);
  const due = dueCount();
  const badge = $("due-badge");
  badge.hidden = due === 0;
  badge.textContent = due > 99 ? "99+" : String(due);
  document.querySelectorAll("[data-tab]").forEach((button) => {
    button.setAttribute("aria-current", button.dataset.tab === ui.tab ? "page" : "false");
  });
  $("offline-flag").hidden = navigator.onLine;
  document.title = ui.tab === "today" && meta ? `${titleOf(meta)} · Polymath` : "Polymath";
}

function render(opts = {}) {
  const focusId = opts.focus;
  const focusEl = focusId ? document.getElementById(focusId) : null;
  const caret = focusEl ? [focusEl.selectionStart, focusEl.selectionEnd] : null;
  const mapScroll = document.querySelector(".map-scroll");
  const mapPos = mapScroll ? [mapScroll.scrollTop, mapScroll.scrollLeft] : null;
  $("main").innerHTML = viewForTab();
  renderOverlay();
  paintChrome();
  if (focusId) {
    const el = document.getElementById(focusId);
    if (el) {
      el.focus();
      if (caret && el.setSelectionRange) el.setSelectionRange(caret[0], caret[1]);
    }
  }
  if (opts.keepMapScroll && mapPos) {
    const next = document.querySelector(".map-scroll");
    if (next) {
      next.scrollTop = mapPos[0];
      next.scrollLeft = mapPos[1];
    }
  }
  const day = document.querySelector(".day-chip.is-viewing");
  const rail = document.querySelector(".day-rail");
  if (day && rail) rail.scrollLeft = day.offsetLeft - rail.clientWidth / 2 + day.clientWidth / 2;
  if (opts.scrollStep) document.querySelector(".step-body")?.scrollIntoView({ block: "nearest" });
  const drillImg = document.querySelector(".drill-round .look-image, .look-block .look-image");
  if (drillImg) {
    document.querySelectorAll(".order-crop").forEach((el) => {
      el.style.backgroundImage = `url("${drillImg.getAttribute("src")}")`;
    });
  }
  fitLookImages();
  document.body.dataset.ready = "1";
}

function fitLookImages() {
  document.querySelectorAll(".look-image").forEach((img) => {
    const apply = () => {
      if (!img.naturalWidth || !img.naturalHeight) return;
      const tall = img.naturalHeight / img.naturalWidth > 1.25;
      const stage = img.closest(".look-stage");
      const frame = img.closest(".look-frame");
      stage?.classList.toggle("is-tall", tall);
      frame?.classList.toggle("is-tall", tall);
      if (tall && frame) {
        const mark = stage?.querySelector(".hotspot-mark");
        const focusY = Number(stage?.dataset.focusY);
        const spot = mark
          ? { top: mark.offsetTop, height: mark.clientHeight }
          : Number.isFinite(focusY)
            ? { top: focusY * img.clientHeight, height: 48 }
            : null;
        if (spot) {
          frame.scrollTop = Math.max(0, spot.top - frame.clientHeight / 2 + spot.height / 2);
        }
      }
    };
    if (img.complete) apply();
    else img.addEventListener("load", apply, { once: true });
  });
}

function viewForTab() {
  if (ui.tab === "review") return renderReview();
  if (ui.tab === "map") return renderMap();
  if (ui.tab === "library") return renderLibrary();
  if (ui.tab === "drills") return renderDrills();
  return renderToday();
}

function statsHTML() {
  const written = [...lessons.keys()];
  const doneWritten = written.filter((id) => state.progress.completed[id]).length;
  const doneAll = Object.keys(state.progress.completed).length;
  const due = Object.values(state.cards).filter((card) => isDue(card)).length;
  return `<div class="stats">
    <div class="stat"><b>${state.progress.streak || 0}</b><span>day streak</span></div>
    <div class="stat"><b>${doneWritten}/${written.length}</b><span>lessons done</span></div>
    <div class="stat"><b>${due}</b><span>cards due</span></div>
  </div>
  <p class="muted">Full pass ${doneAll} of ${curriculum.lessons.length}. ${state.settings.light ? "Light mode keeps the queue to 3 core cards and an 85% target." : "Each finished lesson adds its cards to review."}</p>`;
}

function methodHTML() {
  return `<details class="method">
    <summary>Why a session is shaped this way</summary>
    <ol>
      <li><strong>Story first.</strong> The hook gives the facts something to hang on.</li>
      <li><strong>Retrieval.</strong> The quiz is the study, not a quiz after the study.</li>
      <li><strong>Spacing.</strong> Cards return just before you would forget them, using FSRS.</li>
      <li><strong>Interleaving.</strong> The field changes every day, and each lesson points outward.</li>
    </ol>
  </details>`;
}

function dayRail(viewing) {
  const today = todayMeta();
  const chips = curriculum.lessons
    .filter((meta) => meta.day <= 30 && isAvailable(meta.id))
    .map((meta) => {
      const classes = ["day-chip"];
      if (state.progress.completed[meta.id]) classes.push("is-done");
      if (meta.id === today.id) classes.push("is-today");
      if (meta.id === viewing.id) classes.push("is-viewing");
      return `<button type="button" class="${classes.join(" ")}" data-action="jump-day" data-id="${esc(meta.id)}" aria-label="Day ${meta.day}, ${esc(titleOf(meta))}">${meta.day}</button>`;
    })
    .join("");
  return `<div class="day-rail" aria-label="Written lessons">${chips}</div>`;
}

function renderToday() {
  if (showingConnect() && !ui.viewingId) return `${renderHomeHero()}${statsHTML()}${methodHTML()}${renderConnect()}`;
  if (!ui.viewingId) return renderHome();
  const meta = activeMeta();
  const lesson = lessons.get(meta.id);
  const banner = jumpBanner(meta);
  const due = Object.values(state.cards).filter((card) => isDue(card)).length;
  const dueBanner = due
    ? `<button type="button" class="due-banner" data-action="go-review"><span><strong>${due} card${due === 1 ? "" : "s"} due.</strong> Review comes first, then the lesson.</span></button>`
    : "";
  if (!lesson) {
    return `${statsHTML()}${dueBanner}${banner}${methodHTML()}${renderUpcoming(meta, false)}`;
  }
  return `${dueBanner}${banner}${dayRail(meta)}${renderLesson(meta, lesson)}`;
}

function renderHomeHero() {
  const links = fieldLinks(curriculum, fields);
  const selected = ui.ringField;
  const field = selected ? fieldOf(selected) : null;
  const related = selected
    ? links.edges.filter((edge) => edge.a === selected || edge.b === selected).slice(0, 4)
    : links.edges.slice(0, 3);
  const notes = related
    .map((edge) => {
      const other = edge.a === selected ? edge.b : edge.a;
      const why = edge.why[0] || `${edge.count} lesson links`;
      return `<button type="button" class="link-chip" data-action="ring-field" data-field="${esc(selected ? other : edge.a)}">${fieldThumb(selected ? other : edge.a, 44)}<span><strong>${esc(edge.a)} · ${esc(edge.b)}</strong><em>${esc(why)}</em></span></button>`;
    })
    .join("");
  return `<section class="home-hero">
    <p class="kicker">Nine fields, linked</p>
    <h1 class="home-title">Tap a picture. See what it joins.</h1>
    ${connectionRingHTML(fields, links, selected)}
    ${field ? `<p class="muted">${esc(field.why)}</p>` : `<p class="muted">Each circle is a field. Lines are real lesson links. Tap a field to follow them.</p>`}
    ${notes ? `<div class="link-list">${notes}</div>` : ""}
  </section>`;
}

function renderHome() {
  const meta = todayMeta();
  const lesson = lessons.get(meta.id);
  const due = Object.values(state.cards).filter((card) => isDue(card)).length;
  const dueBanner = due
    ? `<button type="button" class="due-banner" data-action="go-review"><span><strong>${due} card${due === 1 ? "" : "s"} due.</strong> Review comes first, then the lesson.</span></button>`
    : "";
  const drills = drillsOf(state.progress);
  const next = nextOpenSession(visuals, drills);
  const score = next ? sessionScore(next, drills) : { done: 0, total: 5, correct: 0 };
  const drillCard = `<button type="button" class="drill-cta" data-action="open-drills">
    <span class="drill-cta-pics">${(visuals?.sessions?.[0]?.rounds || []).slice(0, 3).map((id) => {
      const round = roundById(visuals, id);
      const image = imageById(visuals, round?.image);
      const src = visualSrc(image?.file);
      return src ? `<img src="${esc(src)}" alt="">` : "";
    }).join("")}</span>
    <span><strong>Visual drills</strong><em>${next ? `Session ${next.id.slice(1)} · ${score.done}/${score.total} done` : "Twenty rounds, five at a time"}</em></span>
  </button>`;
  const todayCard = lesson
    ? `<button type="button" class="today-card" data-action="jump-day" data-id="${esc(meta.id)}">
        ${pictureHTML(lesson.picture, "is-preview", false)}
        <span class="kicker">${fieldThumb(meta.field, 28)} Day ${meta.day} · ${esc(meta.field)}</span>
        <strong>${esc(lesson.title)}</strong>
        <em>Open today's lesson</em>
      </button>`
    : `<article class="today-card">${renderUpcoming(meta, true)}</article>`;
  const fieldStrip = `<div class="field-strip" aria-label="Fields">${fields
    .map((field) => `<button type="button" class="field-tile" data-action="open-field" data-field="${esc(field.name)}">${fieldThumb(field.name, 72)}<span>${esc(fieldShort(field.name))}</span></button>`)
    .join("")}</div>`;
  return `${todayCard}${dueBanner}${renderHomeHero()}${drillCard}${fieldStrip}${statsHTML()}${dayRail(meta)}${methodHTML()}`;
}

function jumpBanner(meta) {
  if (!ui.viewingId || ui.viewingId === todayMeta().id) return "";
  const label = ui.returnTo === "map" ? "Back to the map" : ui.returnTo === "library" ? "Back to the library" : "Return to today";
  return `<div class="jump-banner"><span>You are reading day ${meta.day}. Your place in the course is day ${todayMeta().day}.</span><button type="button" class="ghost" data-action="back-to-place">${label}</button></div>`;
}

function renderConnect() {
  const index = weekNumber(new Date()) % curriculum.threads.length;
  const thread = curriculum.threads[index];
  const items = thread.lessonIds
    .map((id) => metaById.get(id))
    .filter(Boolean)
    .map((meta) => {
      const action = isAvailable(meta.id) ? "jump-day" : "preview-lesson";
      return `<button type="button" class="link-chip" data-action="${action}" data-id="${esc(meta.id)}"><span class="dot" style="background:${colourOf(meta.field)}"></span><span><strong>${esc(titleOf(meta))}</strong><em>${esc(meta.field)} · Day ${meta.day}${isAvailable(meta.id) ? "" : " · upcoming"}</em></span></button>`;
    })
    .join("");
  const note = state.reflections[thread.name] || "";
  const due = Object.values(state.cards).filter((card) => isDue(card)).length;
  return `<article class="connect-card">
    <p class="kicker">Connect day · no new lesson</p>
    <h2>${esc(thread.name)}</h2>
    <p>${esc(thread.why)}</p>
    <div class="link-list">${items}</div>
    <label for="reflection"><strong>In your own words, how do these hold together?</strong></label>
    <textarea id="reflection" data-thread="${esc(thread.name)}">${esc(note)}</textarea>
    <div class="connect-actions">
      <button type="button" class="primary" data-action="save-reflection" data-thread="${esc(thread.name)}">Save note</button>
      <button type="button" class="ghost" data-action="go-review">${due ? `Review ${due}` : "Open review"}</button>
      <button type="button" class="ghost" data-action="study-anyway">Study a lesson anyway</button>
    </div>
    <p class="muted">A connect day keeps the streak if you review or save a note. Six lesson days and one connect day is the recommended week.</p>
  </article>`;
}

function weekNumber(date) {
  const start = new Date(date.getFullYear(), 0, 1);
  return Math.floor((date - start) / 86400000 / 7);
}

function renderUpcoming(meta, inSheet) {
  const links = linksFor(meta.id)
    .map((link) => linkButton(link))
    .join("");
  return `<article class="upcoming ${inSheet ? "" : "paper"}" style="${inSheet ? "" : "padding:16px"}">
    <p class="kicker"><span class="dot" style="background:${colourOf(meta.field)}"></span>${esc(meta.field)} · Day ${meta.day} · ${esc(meta.kind)}</p>
    <h1>${esc(meta.title)}</h1>
    <p>${esc(meta.focus || "")}</p>
    <p class="muted">This lesson is not written yet. Days 1–30 are ready. Later lessons appear here as soon as their file is added to <span>content/lessons/</span>.</p>
    ${links ? `<div class="link-list">${links}</div>` : ""}
  </article>`;
}

function renderLesson(meta, lesson) {
  const done = !!state.progress.completed[lesson.id];
  const pills = STEPS.map((step, index) => {
    const enabled = done || index <= ui.furthest;
    return `<li><button type="button" data-action="step" data-step="${step}" ${enabled ? "" : "disabled"} ${ui.step === step ? 'aria-current="step"' : ""}>${STEP_LABEL[step]}</button></li>`;
  }).join("");
  return `<article class="lesson">
    <p class="kicker"><span class="dot" style="background:${colourOf(lesson.field)}"></span>${esc(lesson.field)} · Day ${lesson.day} · ${lesson.minutes || 12} min · ${esc(meta.kind)}</p>
    <h1 class="lesson-title">${esc(lesson.title)}</h1>
    <ol class="steps">${pills}</ol>
    <div class="step-body">${stepBody(meta, lesson)}</div>
    ${stepNav(lesson)}
  </article>`;
}

function stepBody(meta, lesson) {
  if (ui.step === "hook") {
    const look = lookFor(lesson, looks);
    const points = (lesson.ideas || []).map((idea) => `<li>${lessonText(idea.heading)}</li>`).join("");
    return `${lookBlock(lesson, lesson.picture, look, `${lesson.id}:hook`)}
      <section class="key-points" id="lesson-points">
        <h2>Key points</h2>
        <ul>${points}</ul>
      </section>
      <details class="fold" id="lesson-story"><summary>Read the story</summary><p class="hook">${lessonText(lesson.hook)}</p></details>`;
  }
  if (ui.step === "ideas") {
    const idea = lesson.ideas[ui.ideaIndex];
    const look = lookFor(lesson, looks, ui.ideaIndex);
    const dots = lesson.ideas.map((_, index) => `<i class="${index === ui.ideaIndex ? "on" : ""}"></i>`).join("");
    return `<article class="idea-card" data-swipe="ideas">
      <p class="index">Idea ${ui.ideaIndex + 1} of ${lesson.ideas.length}</p>
      ${lookBlock(lesson, idea.picture, look, `${lesson.id}:idea:${ui.ideaIndex}`)}
      ${!look ? pictureHTML(idea.picture, "is-idea") : ""}
      <h2>${lessonText(idea.heading)}</h2>
      <details class="fold" open><summary>Read this idea</summary><p>${lessonText(idea.text)}</p></details>
      <div class="dots" aria-hidden="true">${dots}</div>
    </article>`;
  }
  if (ui.step === "links") {
    const links = linksFor(lesson.id).map((link) => linkButton(link)).join("");
    const bots = (meta.bots || [])
      .map((bot) => `<p class="paper" style="padding:12px"><strong>${esc(bot.bot)}</strong> · ${esc(curriculum.bots?.[bot.bot] || "")}<br>${esc(bot.why)}</p>`)
      .join("");
    const pics = linksFor(lesson.id)
      .slice(0, 6)
      .map((link) => `<button type="button" class="field-tile" data-action="${isAvailable(link.lessonId) ? "jump-day" : "preview-lesson"}" data-id="${esc(link.lessonId)}">${fieldThumb(link.field, 64)}<span>${esc(link.field)}</span></button>`)
      .join("");
    return `<div class="stack"><p>This connects to other fields. Open a written lesson, or preview one that is still ahead.</p><div class="field-strip">${pics}</div><div class="link-list">${links}</div>${bots}</div>`;
  }
  if (ui.step === "quiz") return quizHTML(lesson);
  if (ui.step === "cards") return cardsHTML(lesson);
  return sourcesHTML(lesson);
}

function linkButton(link) {
  const action = isAvailable(link.lessonId) ? "jump-day" : "preview-lesson";
  const day = link.meta ? `Day ${link.meta.day}` : "";
  return `<button type="button" class="link-chip" data-action="${action}" data-id="${esc(link.lessonId)}"><span class="dot" style="background:${colourOf(link.field)}"></span><span><strong>${esc(link.meta ? titleOf(link.meta) : link.lessonId)}</strong><em>${esc(link.field)} · ${day}${isAvailable(link.lessonId) ? "" : " · upcoming"}</em><small>${lessonText(link.why)}</small></span></button>`;
}

function quizHTML(lesson) {
  const question = lesson.quiz[ui.quizIndex];
  const picked = ui.quizPicks[ui.quizIndex];
  const locked = Number.isInteger(picked);
  const options = question.options
    .map((option, index) => {
      const correct = locked && index === question.answer;
      const wrong = locked && index === picked && index !== question.answer;
      return `<button type="button" class="option${correct ? " is-correct" : ""}${wrong ? " is-wrong" : ""}" data-action="pick-answer" data-index="${index}" ${locked ? "disabled" : ""}>${lessonText(option)}</button>`;
    })
    .join("");
  const explain = locked
    ? `<p class="explain" role="status"><strong>${picked === question.answer ? "Yes." : "Not quite."}</strong> ${lessonText(question.explain)}</p>`
    : "";
  return `<div class="quiz">
    <p class="quiz-progress">Question ${ui.quizIndex + 1} of ${lesson.quiz.length}</p>
    <h2>${lessonText(question.q)}</h2>
    <div class="options">${options}</div>
    ${explain}
  </div>`;
}

function cardsHTML(lesson) {
  const score = state.progress.quiz[lesson.id];
  const scoreLine = score ? `<p>You got ${score.correct} of ${score.total} on the quiz.</p>` : "";
  const light = state.settings.light;
  const rows = lesson.cards
    .map((card, index) => {
      const core = cardIsCore(card, index, lesson.cards);
      return `<div class="pair"><b>${lessonText(card.front)}${core ? '<span class="core-tag">Core</span>' : ""}</b><span>${lessonText(card.back)}</span></div>`;
    })
    .join("");
  const note = light
    ? "Light mode is on, so the 3 core cards join the daily queue. The others are saved and return if you turn light mode off."
    : "All of these cards joined your review queue.";
  return `<div class="stack">${scoreLine}<p>${note}</p><div class="card-list">${rows}</div></div>`;
}

function sourcesHTML(lesson) {
  const sources = (lesson.sources || [])
    .map((source) => `<li><a href="${esc(source.url)}" target="_blank" rel="noopener noreferrer">${esc(source.title)}</a></li>`)
    .join("");
  const deeper = (lesson.deeper || [])
    .map((item) => `<li class="deeper"><a href="${esc(item.url)}" target="_blank" rel="noopener noreferrer"><span class="type-pill">${esc(item.type)}</span>${esc(item.title)}</a></li>`)
    .join("");
  const pictures = lessonPictures(lesson)
    .map((picture) => {
      const credit = picture.creditUrl
        ? `<a href="${esc(picture.creditUrl)}" target="_blank" rel="noopener noreferrer">${esc(picture.credit || picture.caption || picture.alt)}</a>`
        : esc(picture.credit || picture.caption || picture.alt);
      return `<li>${credit}</li>`;
    })
    .join("");
  const done = state.progress.completed[lesson.id];
  return `<div class="stack">
    ${done ? `<p>Finished on ${esc(done)}.</p>` : "<p>When you finish, the day moves on and the streak updates.</p>"}
    <h2 class="group-title">Sources</h2>
    <ul class="source-list">${sources}</ul>
    ${pictures ? `<h2 class="group-title">Pictures</h2><ul class="source-list">${pictures}</ul>` : ""}
    <h2 class="group-title">Go deeper</h2>
    <ul class="source-list">${deeper}</ul>
  </div>`;
}

function stepNav(lesson) {
  const index = STEPS.indexOf(ui.step);
  const backDisabled = index === 0 && !(ui.step === "ideas" && ui.ideaIndex > 0) && !(ui.step === "quiz" && ui.quizIndex > 0);
  let label = "Continue";
  let disabled = false;
  if (ui.step === "hook") label = "The ideas";
  else if (ui.step === "ideas") label = ui.ideaIndex < lesson.ideas.length - 1 ? "Next idea" : "Connections";
  else if (ui.step === "links") label = "Quiz";
  else if (ui.step === "quiz") {
    if (!Number.isInteger(ui.quizPicks[ui.quizIndex])) {
      label = "Choose an answer";
      disabled = true;
    } else if (ui.quizIndex < lesson.quiz.length - 1) label = "Next question";
    else label = "Save cards";
  } else if (ui.step === "cards") label = "Sources";
  else if (state.progress.completed[lesson.id]) label = "Next lesson";
  else label = "Finish lesson";
  return `<div class="step-nav">
    <button type="button" class="ghost" data-action="back" ${backDisabled ? "disabled" : ""}>Back</button>
    <button type="button" class="primary" data-action="next" ${disabled ? "disabled" : ""}>${label}</button>
  </div>`;
}

function renderReview() {
  if (!reviewQueue) reviewQueue = buildQueue();
  const light = state.settings.light;
  const head = `<div class="review-head">
      <h1>Review</h1>
      <button type="button" class="toggle" data-action="toggle-light" aria-pressed="${light ? "true" : "false"}">Light mode</button>
    </div>
    <p class="light-note">${light ? "3 core cards per lesson · 85% recall target." : "Every card from finished lessons · 90% recall target."} Again, Hard, Good, Easy schedule the next gap with FSRS-5.</p>`;
  if (!reviewQueue.length) {
    const upcoming = Object.values(state.cards)
      .filter((card) => card.due != null && !(light && !card.core) && card.due > Date.now())
      .sort((a, b) => a.due - b.due)[0];
    const when = upcoming ? `Next card in ${formatGap(upcoming.due - Date.now())}.` : "Finish a lesson and its cards will wait here.";
    const total = Object.values(state.cards).filter((card) => !(light && !card.core)).length;
    return `${head}<section class="clear"><h1>You're clear.</h1><p>${esc(when)}</p><p>${total} card${total === 1 ? "" : "s"} in the deck.</p><button type="button" class="primary" data-action="go-today">Back to today</button></section>`;
  }
  const card = state.cards[reviewQueue[0]];
  if (!card) {
    reviewQueue = buildQueue();
    return renderReview();
  }
  const now = Date.now();
  const grades = [1, 2, 3, 4]
    .map((grade) => {
      const next = rateCard(card, grade, now, retention());
      const names = { 1: "Again", 2: "Hard", 3: "Good", 4: "Easy" };
      const hint = { 1: "forgot", 2: "stumbled", 3: "recalled", 4: "instant" };
      const cls = grade === 1 ? "again" : grade === 3 ? "good" : "";
      return `<button type="button" class="grade ${cls}" data-action="grade" data-grade="${grade}"><b>${names[grade]}</b><small>${formatGap(next.due - now)}</small><small>${hint[grade]}</small></button>`;
    })
    .join("");
  const meta = metaById.get(card.lessonId);
  const face = ui.flipped ? card.back : card.front;
  const stateLabel = card.state === "new" ? "New" : card.state === "review" ? "Review" : "Learning";
  const lesson = lessons.get(card.lessonId);
  const pic = lesson?.picture;
  const picSrc = pic ? pictureSrc(pic.src) : fieldImage(card.field);
  return `${head}
    <p class="muted">${reviewQueue.length} still in this round · ${stateLabel}${card.core ? " · core" : ""}</p>
    <button type="button" class="flashcard" data-action="flip" style="border-left-color:${colourOf(card.field)}" aria-pressed="${ui.flipped ? "true" : "false"}">
      <span class="kicker">${fieldThumb(card.field, 28)}${esc(card.field)}${meta ? ` · Day ${meta.day}` : ""}</span>
      ${picSrc ? `<img class="review-pic" src="${esc(picSrc)}" alt="">` : ""}
      <span class="face">${lessonText(face)}</span>
      <span class="hint">${ui.flipped ? "Rate it below" : "Tap to reveal"}</span>
    </button>
    ${ui.flipped ? `<div class="grades">${grades}</div>` : ""}`;
}

function renderMap() {
  const mainWidth = $("main")?.clientWidth || 360;
  const width = window.innerWidth >= 960 ? Math.max(340, mainWidth - 336) : Math.max(300, mainWidth - 4);
  const layout = mapLayout(width);
  const selection = ui.map.type ? ui.map : null;
  const neighborIds = new Set();
  if (selection?.type === "lesson") {
    for (const edge of curriculum.connections) {
      if (edge.from === selection.key) neighborIds.add(edge.to);
      if (edge.to === selection.key) neighborIds.add(edge.from);
    }
  }
  const threadIds = selection?.type === "thread" ? new Set(curriculum.threads[Number(selection.key)]?.lessonIds || []) : null;
  const edges = curriculum.connections
    .map((edge) => {
      const a = metaById.get(edge.from);
      const b = metaById.get(edge.to);
      if (!a || !b) return "";
      const pa = pointFor(a, layout);
      const pb = pointFor(b, layout);
      const mode = edgeMode(edge, selection, threadIds);
      const path = curve(pa, pb);
      return `<path class="map-edge is-${mode}" d="${path}"><title>${esc(edge.why)}</title></path>`;
    })
    .join("");
  const headers = fields
    .map((field, index) => {
      const x = layout.padL + index * layout.colW;
      return `<g data-map-field="${esc(field.name)}" role="button" tabindex="0">
        <rect x="${x}" y="0" width="${layout.colW}" height="26" fill="transparent"></rect>
        <text x="${x + layout.colW / 2}" y="16" text-anchor="middle" font-size="11" font-weight="600" fill="${hex(field.colour.main)}">${esc(field.key)}</text>
      </g>`;
    })
    .join("");
  const rows = [1, 5, 10, 15, 20]
    .map((n) => {
      const y = layout.padT + (n - 1) * layout.rowH + layout.rowH / 2;
      return `<text x="4" y="${y + 4}" font-size="10" fill="currentColor" opacity="0.55">${n}</text>`;
    })
    .join("");
  const nodes = curriculum.lessons
    .map((meta) => {
      const p = pointFor(meta, layout);
      const mode = nodeMode(meta, selection, neighborIds, threadIds);
      const available = isAvailable(meta.id);
      const done = !!state.progress.completed[meta.id];
      const r = Math.max(6, Math.min(11, layout.colW * 0.22));
      const fill = available ? colourOf(meta.field) : "transparent";
      const stroke = colourOf(meta.field);
      const label = `Day ${meta.day}, ${meta.field}, ${titleOf(meta)}. ${available ? "Written" : "Upcoming"}. ${done ? "Completed." : ""}`;
      return `<g class="map-node is-${mode}" data-lesson-id="${esc(meta.id)}" role="button" tabindex="0" aria-label="${esc(label)}">
        <circle class="hit" cx="${p.x}" cy="${p.y}" r="${Math.max(r + 8, layout.colW * 0.38)}" fill="transparent"></circle>
        <circle cx="${p.x}" cy="${p.y}" r="${r}" fill="${fill}" stroke="${stroke}" stroke-width="${mode === "hot" ? 3 : 1.6}"></circle>
        ${done ? `<circle cx="${p.x}" cy="${p.y}" r="${Math.max(2, r * 0.28)}" fill="var(--paper)"></circle>` : ""}
        <title>${esc(label)}</title>
      </g>`;
    })
    .join("");
  const threadChips = curriculum.threads
    .map((thread, index) => `<button type="button" class="chip" data-action="map-thread" data-thread="${index}" aria-pressed="${selection?.type === "thread" && Number(selection.key) === index ? "true" : "false"}">${esc(thread.name)}</button>`)
    .join("");
  const fieldChips = fields
    .map((field) => `<button type="button" class="chip chip-pic" data-action="map-field" data-field="${esc(field.name)}" aria-pressed="${selection?.type === "field" && selection.key === field.name ? "true" : "false"}">${fieldThumb(field.name, 28)} ${esc(fieldShort(field.name))}</button>`)
    .join("");
  const sheet = mapSheet(selection);
  return `<div class="map-head"><h1>Map</h1><button type="button" class="ghost" data-action="clear-map" ${selection ? "" : "disabled"}>Show all</button></div>
    <p class="map-hint">Each column is a field, top to bottom. ${curriculum.connections.length} links · ${curriculum.threads.length} threads. Tap a dot, a letter, or a thread.</p>
    <div class="chips" aria-label="Threads">${threadChips}</div>
    <div class="chips" aria-label="Fields">${fieldChips}</div>
    <div class="map-layout ${sheet ? "has-sheet" : ""}">
      <div class="map-stage">
        <div class="map-scroll">
          <svg class="map" viewBox="0 0 ${layout.width} ${layout.height}" role="group" aria-label="Connections among the nine fields">
            ${rows}${headers}${edges}${nodes}
          </svg>
        </div>
      </div>
      ${sheet || `<aside class="map-sheet"><p class="map-hint">Select a lesson to see its cross-field links. Written lessons open. Later ones show their focus line.</p></aside>`}
    </div>`;
}

function mapLayout(width) {
  const cols = fields.length || 9;
  const padL = 26;
  const padT = 32;
  const colW = (width - padL) / cols;
  const rowH = Math.max(32, Math.min(44, colW * 0.92));
  const height = padT + 20 * rowH + 16;
  return { padL, padT, colW, rowH, width, height };
}

function pointFor(meta, layout) {
  const col = Math.max(0, fields.findIndex((field) => field.name === meta.field));
  const row = (meta.fieldLesson || 1) - 1;
  return {
    x: layout.padL + col * layout.colW + layout.colW / 2,
    y: layout.padT + row * layout.rowH + layout.rowH / 2,
  };
}

function curve(a, b) {
  const mx = (a.x + b.x) / 2;
  const my = (a.y + b.y) / 2;
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len = Math.hypot(dx, dy) || 1;
  const bend = Math.min(70, len * 0.18);
  const cx = mx - (dy / len) * bend;
  const cy = my + (dx / len) * bend;
  return `M ${a.x.toFixed(1)} ${a.y.toFixed(1)} Q ${cx.toFixed(1)} ${cy.toFixed(1)} ${b.x.toFixed(1)} ${b.y.toFixed(1)}`;
}

function edgeMode(edge, selection, threadIds) {
  if (!selection) return "idle";
  if (selection.type === "lesson") return edge.from === selection.key || edge.to === selection.key ? "hot" : "dim";
  if (selection.type === "field") {
    const a = metaById.get(edge.from)?.field;
    const b = metaById.get(edge.to)?.field;
    return a === selection.key || b === selection.key ? "hot" : "dim";
  }
  if (selection.type === "thread" && threadIds) return threadIds.has(edge.from) && threadIds.has(edge.to) ? "hot" : "dim";
  return "idle";
}

function nodeMode(meta, selection, neighbors, threadIds) {
  if (!selection) return "idle";
  if (selection.type === "lesson") {
    if (meta.id === selection.key) return "hot";
    if (neighbors.has(meta.id)) return "near";
    return "dim";
  }
  if (selection.type === "field") return meta.field === selection.key ? "hot" : "dim";
  if (selection.type === "thread" && threadIds) return threadIds.has(meta.id) ? "hot" : "dim";
  return "idle";
}

function mapSheet(selection) {
  if (!selection) return "";
  if (selection.type === "lesson") {
    const meta = metaById.get(selection.key);
    if (!meta) return "";
    const links = linksFor(meta.id).slice(0, 8).map((link) => linkButton(link)).join("");
    const written = lessons.get(meta.id);
    const open = isAvailable(meta.id)
      ? `<button type="button" class="primary" data-action="jump-day" data-id="${esc(meta.id)}" data-from="map">Study this lesson</button>`
      : `<p class="muted">Not written yet. The focus line is the preview.</p>`;
    return `<aside class="map-sheet is-open">
      <p class="kicker"><span class="dot" style="background:${colourOf(meta.field)}"></span>${esc(meta.field)} · Day ${meta.day} · ${esc(meta.kind)}</p>
      <h2>${esc(titleOf(meta))}</h2>
      ${pictureHTML(written?.picture, "is-preview", true)}
      <p>${esc(meta.focus || "")}</p>
      ${open}
      <div class="link-list">${links}</div>
    </aside>`;
  }
  if (selection.type === "field") {
    const field = fieldOf(selection.key);
    const list = curriculum.lessons
      .filter((meta) => meta.field === selection.key)
      .map((meta) => `<button type="button" class="link-chip" data-action="${isAvailable(meta.id) ? "jump-day" : "preview-lesson"}" data-id="${esc(meta.id)}" data-from="map"><span><strong>Day ${meta.day} · ${esc(titleOf(meta))}</strong><em>${isAvailable(meta.id) ? "Written" : "Upcoming"} · ${esc(meta.focus || "")}</em></span></button>`)
      .join("");
    return `<aside class="map-sheet is-open">${fieldThumb(field.name, 88)}<p class="kicker">${esc(field.key)}</p><h2>${esc(field.name)}</h2><p>${esc(field.why)}</p><div class="link-list">${list}</div></aside>`;
  }
  const thread = curriculum.threads[Number(selection.key)];
  if (!thread) return "";
  const list = thread.lessonIds
    .map((id) => metaById.get(id))
    .filter(Boolean)
    .map((meta) => `<button type="button" class="link-chip" data-action="${isAvailable(meta.id) ? "jump-day" : "preview-lesson"}" data-id="${esc(meta.id)}" data-from="map"><span class="dot" style="background:${colourOf(meta.field)}"></span><span><strong>${esc(titleOf(meta))}</strong><em>${esc(meta.field)} · Day ${meta.day}</em></span></button>`)
    .join("");
  return `<aside class="map-sheet is-open"><p class="kicker">Thread</p><h2>${esc(thread.name)}</h2><p>${esc(thread.why)}</p><div class="link-list">${list}</div></aside>`;
}

function renderLibrary() {
  const panes = ["lessons", "fields", "resources"]
    .map((pane) => `<button type="button" data-action="pane" data-pane="${pane}" aria-pressed="${ui.pane === pane ? "true" : "false"}">${pane === "lessons" ? "Lessons" : pane === "fields" ? "Fields" : "Resources"}</button>`)
    .join("");
  let body = "";
  if (ui.pane === "fields") body = renderFields();
  else if (ui.pane === "resources") body = renderResources();
  else body = renderLessonList();
  return `<div class="library-head"><h1>Library</h1></div><div class="segmented">${panes}</div>${body}`;
}

function renderLessonList() {
  const filters = ["all", "written", "upcoming"]
    .map((key) => `<button type="button" class="chip" data-action="filter-written" data-filter="${key}" aria-pressed="${ui.writtenFilter === key ? "true" : "false"}">${key === "all" ? "All 180" : key === "written" ? "Written" : "Upcoming"}</button>`)
    .join("");
  const fieldChips = [`<button type="button" class="chip" data-action="filter-field" data-field="all" aria-pressed="${ui.fieldFilter === "all" ? "true" : "false"}">All fields</button>`]
    .concat(fields.map((field) => `<button type="button" class="chip chip-pic" data-action="filter-field" data-field="${esc(field.name)}" aria-pressed="${ui.fieldFilter === field.name ? "true" : "false"}">${fieldThumb(field.name, 24)} ${esc(fieldShort(field.name))}</button>`))
    .join("");
  const rows = filteredMetas()
    .map((meta) => {
      const written = isAvailable(meta.id);
      const done = !!state.progress.completed[meta.id];
      const score = state.progress.quiz[meta.id];
      const status = done ? "Done" : written ? "Ready" : "Soon";
      const scoreBit = score ? ` · ${score.correct}/${score.total}` : "";
      const hookPicture = written ? lessons.get(meta.id)?.picture : null;
      const thumbSrc = hookPicture && !String(hookPicture.src || "").endsWith(".svg") ? pictureSrc(hookPicture.src) : "";
      const mark = thumbSrc
        ? `<img class="lesson-thumb" src="${esc(thumbSrc)}" alt="" width="44" height="44" loading="lazy" decoding="async">`
        : `<span class="bar" style="background:${colourOf(meta.field)}"></span>`;
      return `<button type="button" class="lesson-row ${written ? "" : "is-upcoming"}" data-written="${written ? "true" : "false"}" data-action="${written ? "jump-day" : "preview-lesson"}" data-id="${esc(meta.id)}" data-from="library">
        <span class="day-num">${meta.day}</span>
        ${mark}
        <span><strong>${esc(titleOf(meta))}</strong><span class="row-meta">${esc(meta.field)} · ${esc(meta.kind)}${scoreBit}</span></span>
        <span class="status-pill">${status}</span>
      </button>`;
    })
    .join("");
  return `<div class="chips">${filters}</div><div class="chips">${fieldChips}</div>
    <input class="search" id="library-search" type="search" placeholder="Search titles and focus lines" value="${esc(ui.query)}" autocomplete="off">
    <div class="lesson-rows">${rows || "<p>No lessons match.</p>"}</div>`;
}

function filteredMetas() {
  const q = ui.query.trim().toLowerCase();
  return curriculum.lessons.filter((meta) => {
    const written = isAvailable(meta.id);
    if (ui.writtenFilter === "written" && !written) return false;
    if (ui.writtenFilter === "upcoming" && written) return false;
    if (ui.fieldFilter !== "all" && meta.field !== ui.fieldFilter) return false;
    if (!q) return true;
    const blob = `${meta.title} ${meta.focus || ""} ${meta.field} ${meta.kind} ${lessons.get(meta.id)?.title || ""}`.toLowerCase();
    return blob.includes(q);
  });
}

function renderFields() {
  const cards = fields
    .map((field) => {
      const mine = curriculum.lessons.filter((meta) => meta.field === field.name);
      const done = mine.filter((meta) => state.progress.completed[meta.id]).length;
      const links = (field.goDeeper || [])
        .map((item) => `<li><a href="${esc(item.url)}" target="_blank" rel="noopener noreferrer"><span class="type-pill">${esc(item.type)}</span>${esc(item.title)}</a></li>`)
        .join("");
      return `<article class="field-card" style="border-top-color:${hex(field.colour.main)}">
        <button type="button" class="field-card-pic" data-action="open-field" data-field="${esc(field.name)}">${fieldThumb(field.name, 160)}</button>
        <p class="kicker">${esc(field.key)} · ${done}/${mine.length}</p>
        <h2>${esc(field.name)}</h2>
        <p>${esc(field.why)}</p>
        <div class="meter" aria-hidden="true"><span style="width:${mine.length ? (done / mine.length) * 100 : 0}%;background:${hex(field.colour.main)}"></span></div>
        <ul class="source-list" style="margin-top:10px">${links}</ul>
      </article>`;
    })
    .join("");
  return `<div class="field-grid">${cards}</div>`;
}

function renderResources() {
  if (!resources.length) return `<p>The resources list has not loaded on this phone yet.</p>`;
  const q = ui.resourceQuery.trim().toLowerCase();
  const fieldChips = [`<button type="button" class="chip" data-action="filter-resource-field" data-field="all" aria-pressed="${ui.resourceField === "all" ? "true" : "false"}">All</button>`]
    .concat(fields.map((field) => `<button type="button" class="chip chip-pic" data-action="filter-resource-field" data-field="${esc(field.name)}" aria-pressed="${ui.resourceField === field.name ? "true" : "false"}">${fieldThumb(field.name, 24)} ${esc(fieldShort(field.name))}</button>`))
    .join("");
  const html = resources
    .map((section) => {
      const groups = resourceGroups(section);
      const visible = groups
        .map((group) => {
          if (ui.resourceField !== "all" && section.title === "By field") {
            if (!group.title || !headingMatchesField(group.title, ui.resourceField)) return "";
          }
          const notes = group.blocks.filter((block) => block.type === "p").map((block) => block.text).join(" ");
          const items = group.blocks.filter((block) => block.type === "item" && (!q || block.text.toLowerCase().includes(q)));
          const tables = group.blocks.filter((block) => block.type === "table");
          if (!items.length && !tables.length && ui.resourceField !== "all" && !group.title) return "";
          if (q && !items.length && !tables.some((table) => table.rows.some((row) => row.join(" ").toLowerCase().includes(q)))) return "";
          const itemHTML = items.map((item) => `<article class="resource-card"><div>${inlineHTML(item.text)}</div></article>`).join("");
          const tableHTML = tables
            .map((table) =>
              table.rows
                .filter((row) => !q || row.join(" ").toLowerCase().includes(q))
                .map((row) => {
                  const bits = row.map((cell, index) => `<p>${table.headers?.[index] ? `<span class="type-pill">${esc(table.headers[index])}</span>` : ""}${inlineHTML(cell)}</p>`).join("");
                  return `<article class="resource-card">${bits}</article>`;
                })
                .join("")
            )
            .join("");
          const noteHTML = notes && !q ? `<details class="notes"><summary>Notes</summary><p>${inlineHTML(notes)}</p></details>` : "";
          const title = group.title ? `<h2 class="group-title">${esc(group.title)}</h2>` : "";
          if (!itemHTML && !tableHTML && !noteHTML) return "";
          return `${title}${noteHTML}<div class="stack">${itemHTML}${tableHTML}</div>`;
        })
        .join("");
      if (!visible) return "";
      if (section.title === "Overview") {
        return `<section><details class="notes"><summary>How these were chosen</summary>${visible}</details></section>`;
      }
      return `<section><h2 class="group-title">${esc(section.title)}</h2>${visible}</section>`;
    })
    .join("");
  return `<div class="chips">${fieldChips}</div>
    <input class="search" id="resource-search" type="search" placeholder="Search resources" value="${esc(ui.resourceQuery)}" autocomplete="off">
    ${html || "<p>Nothing matches.</p>"}`;
}

function resourceGroups(section) {
  const groups = [{ title: null, blocks: [] }];
  for (const block of section.blocks) {
    if (block.type === "h") groups.push({ title: block.text, blocks: [] });
    else groups[groups.length - 1].blocks.push(block);
  }
  return groups;
}

function headingMatchesField(heading, fieldName) {
  const field = fieldOf(fieldName);
  const text = heading.toLowerCase();
  if (text.startsWith(field.name.toLowerCase())) return true;
  const first = field.name.split(" ")[0].toLowerCase();
  if (first.length > 3 && text.startsWith(first)) return true;
  if (field.key === "Ph" && text.startsWith("ppe")) return true;
  return false;
}

function inlineHTML(text) {
  const re = /\*\*([^*]+)\*\*|\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)|(https?:\/\/[^\s)]+)/g;
  let html = "";
  let last = 0;
  let match;
  while ((match = re.exec(text))) {
    html += esc(text.slice(last, match.index));
    if (match[1]) html += `<strong>${esc(match[1])}</strong>`;
    else if (match[2]) html += externalLink(match[3], match[2]);
    else html += externalLink(match[4], match[4].replace(/^https?:\/\//, "").replace(/\/$/, ""));
    last = match.index + match[0].length;
  }
  html += esc(text.slice(last));
  return html;
}

function externalLink(href, label) {
  try {
    const url = new URL(href);
    if (url.protocol !== "http:" && url.protocol !== "https:") return esc(label);
    return `<a href="${esc(url.href)}" target="_blank" rel="noopener noreferrer">${esc(label)}</a>`;
  } catch {
    return esc(label);
  }
}

function renderOverlay() {
  const host = $("overlay");
  if (!ui.overlay) {
    host.hidden = true;
    host.innerHTML = "";
    return;
  }
  host.hidden = false;
  if (ui.overlay === "settings") host.innerHTML = settingsSheet();
  else if (ui.overlay === "progress") host.innerHTML = progressSheet();
  else if (ui.overlay.type === "preview") {
    const meta = metaById.get(ui.overlay.id);
    host.innerHTML = `<div class="sheet" role="dialog" aria-modal="true" aria-labelledby="preview-title"><button type="button" class="ghost" data-action="close-overlay">Close</button>${meta ? renderUpcoming(meta, true).replace("<h1>", '<h1 id="preview-title">') : ""}</div>`;
  }
}

function settingsSheet() {
  return `<div class="sheet" role="dialog" aria-modal="true" aria-labelledby="settings-title">
    <h2 id="settings-title">Settings</h2>
    <p>Polymath is Cyrus Otieco's nine-field study system. Progress stays on this phone. The app stays in a light theme.</p>
    <p><strong>Review</strong></p>
    <button type="button" class="toggle" data-action="toggle-light" aria-pressed="${state.settings.light ? "true" : "false"}">${state.settings.light ? "Light mode on" : "Light mode off"}</button>
    <p class="muted">Light mode adds 3 core cards per lesson and aims for 85% recall, instead of every card at 90%.</p>
    <p><strong>Move progress between phones</strong></p>
    <div class="sheet-actions">
      <button type="button" class="primary" data-action="export">Export JSON</button>
      <label class="ghost file-btn">Import JSON<input id="import-file" type="file" accept="application/json,.json"></label>
    </div>
    <p id="install-slot" ${installPrompt ? "" : "hidden"}><button type="button" class="ghost" data-action="install">Install app</button></p>
    <p class="muted">On iPhone, use Share, then Add to Home Screen. After one online visit the lessons are stored for offline study.</p>
    <div class="sheet-actions">
      <button type="button" class="ghost" data-action="reset">${ui.resetArmed ? "Confirm erase" : "Erase progress"}</button>
      <button type="button" class="ghost" data-action="close-overlay">Close</button>
    </div>
  </div>`;
}

function progressSheet() {
  const cards = Object.values(state.cards);
  const reviewed = cards.filter((card) => card.reps > 0).length;
  return `<div class="sheet" role="dialog" aria-modal="true" aria-labelledby="progress-title">
    <h2 id="progress-title">${state.progress.streak || 0} day streak</h2>
    <p>${state.progress.lastStudyDate ? `Last study day: ${esc(state.progress.lastStudyDate)}.` : "No study day yet."} The streak grows when you finish a lesson, rate a card, or save a connect-day note, and resets if a day is missed.</p>
    <p>${Object.keys(state.progress.completed).length} lessons finished · ${reviewed} cards reviewed · ${cards.length} in the deck.</p>
    ${progressFieldsHTML()}
    <button type="button" class="primary" data-action="close-overlay">Close</button>
  </div>`;
}

function onNext() {
  const lesson = currentLesson();
  if (!lesson) return;
  if (ui.step === "hook") return goStep("ideas");
  if (ui.step === "ideas") {
    if (ui.ideaIndex < lesson.ideas.length - 1) {
      ui.ideaIndex += 1;
      render();
      return;
    }
    return goStep("links");
  }
  if (ui.step === "links") return goStep("quiz");
  if (ui.step === "quiz") {
    if (!Number.isInteger(ui.quizPicks[ui.quizIndex])) return;
    if (ui.quizIndex < lesson.quiz.length - 1) {
      ui.quizIndex += 1;
      render({ scrollStep: true });
      return;
    }
    const correct = lesson.quiz.filter((question, index) => ui.quizPicks[index] === question.answer).length;
    state.progress.quiz[lesson.id] = { correct, total: lesson.quiz.length, at: Date.now() };
    persist();
    return goStep("cards");
  }
  if (ui.step === "cards") return goStep("sources");
  if (state.progress.completed[lesson.id]) return nextLesson(lesson);
  completeLesson(lesson);
}

function onBack() {
  const lesson = currentLesson();
  if (!lesson) return;
  if (ui.step === "ideas" && ui.ideaIndex > 0) {
    ui.ideaIndex -= 1;
    render();
    return;
  }
  if (ui.step === "quiz" && ui.quizIndex > 0) {
    ui.quizIndex -= 1;
    render();
    return;
  }
  const index = STEPS.indexOf(ui.step);
  if (index > 0) goStep(STEPS[index - 1]);
}

function completeLesson(lesson) {
  if (!state.progress.completed[lesson.id]) {
    state.progress.completed[lesson.id] = localISO();
    state.progress = markStudied(state.progress);
    ensureCards(lesson);
    persist();
    toast(`Day ${lesson.day} is complete.`);
  }
  ui.furthest = STEPS.length - 1;
  render();
}

function nextLesson(lesson) {
  const later = curriculum.lessons.find((meta) => meta.day > lesson.day && isAvailable(meta.id) && !state.progress.completed[meta.id]);
  const any = curriculum.lessons.find((meta) => isAvailable(meta.id) && !state.progress.completed[meta.id]);
  const target = later || any;
  if (!target) {
    ui.viewingId = null;
    location.hash = "today";
    return;
  }
  ui.returnTo = null;
  location.hash = `lesson/${encodeURIComponent(target.id)}`;
}

function openLesson(id, from) {
  if (!metaById.has(id)) return;
  if (!isAvailable(id)) {
    ui.overlay = { type: "preview", id };
    render();
    return;
  }
  ui.returnTo = from || null;
  const hash = `#lesson/${encodeURIComponent(id)}`;
  if (location.hash === hash) {
    applyRoute();
    render();
    return;
  }
  location.hash = hash.slice(1);
}

function selectMapLesson(id) {
  if (ui.map.type === "lesson" && ui.map.key === id) ui.map = { type: null, key: null };
  else ui.map = { type: "lesson", key: id };
  render({ keepMapScroll: true });
}

function rateCurrent(grade) {
  if (!reviewQueue?.length) return;
  const id = reviewQueue.shift();
  const card = state.cards[id];
  if (!card) return;
  const now = Date.now();
  const next = rateCard(card, Number(grade), now, retention());
  state.cards[id] = next;
  if (next.state === "learning" || next.state === "relearning") reviewQueue.push(id);
  state.progress = markStudied(state.progress);
  persist();
  ui.flipped = false;
  render();
}

function toggleLight() {
  state.settings.light = !state.settings.light;
  if (!state.settings.light) {
    for (const card of Object.values(state.cards)) {
      if (card.reps === 0 && card.due == null) card.due = Date.now();
    }
  }
  persist();
  reviewQueue = buildQueue();
  ui.flipped = false;
  render();
}

function exportProgress() {
  const blob = new Blob([JSON.stringify(exportPayload(state), null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `polymath-progress-${localISO()}.json`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
  toast("Progress file downloaded.");
}

async function importProgress(file) {
  try {
    const parsed = JSON.parse(await file.text());
    state = stateFromImport(parsed);
    persist();
    applyTheme();
    reviewQueue = null;
    ui.overlay = null;
    ui.resetArmed = false;
    toast("Progress restored on this phone.");
    render();
  } catch (error) {
    toast(error.message || "Could not read that file.");
  }
}

function onClick(event) {
  const tab = event.target.closest("[data-tab]");
  if (tab) {
    const name = tab.dataset.tab;
    window.scrollTo(0, 0);
    if (name === "today") {
      ui.viewingId = null;
      location.hash = "today";
    } else if (name === "library") location.hash = `library/${ui.pane === "resources" || ui.pane === "fields" ? ui.pane : "lessons"}`;
    else location.hash = name;
    return;
  }
  const stage = event.target.closest("[data-look-stage].is-tappable");
  if (stage && !event.target.closest("[data-action]")) {
    handleStageTap(event, stage);
    return;
  }
  if (event.target.id === "overlay") {
    ui.overlay = null;
    ui.resetArmed = false;
    render();
    return;
  }
  const node = event.target.closest("[data-lesson-id]");
  if (node && event.target.closest(".map")) {
    selectMapLesson(node.dataset.lessonId);
    return;
  }
  const fieldHit = event.target.closest("[data-map-field]");
  if (fieldHit && event.target.closest(".map")) {
    const name = fieldHit.dataset.mapField;
    ui.map = ui.map.type === "field" && ui.map.key === name ? { type: null, key: null } : { type: "field", key: name };
    render({ keepMapScroll: true });
    return;
  }
  const button = event.target.closest("[data-action]");
  if (!button || button.disabled) return;
  const action = button.dataset.action;
  if (action === "next") return onNext();
  if (action === "back") return onBack();
  if (action === "step") return goStep(button.dataset.step);
  if (action === "pick-answer") {
    const index = Number(button.dataset.index);
    if (!Number.isInteger(ui.quizPicks[ui.quizIndex])) ui.quizPicks[ui.quizIndex] = index;
    render();
    document.querySelector(".explain")?.scrollIntoView({ block: "center" });
    return;
  }
  if (action === "jump-day") return openLesson(button.dataset.id, button.dataset.from || null);
  if (action === "preview-lesson") {
    ui.overlay = { type: "preview", id: button.dataset.id };
    render();
    return;
  }
  if (action === "back-to-place") {
    const dest = ui.returnTo;
    ui.returnTo = null;
    ui.viewingId = null;
    location.hash = dest === "map" ? "map" : dest === "library" ? `library/${ui.pane}` : "today";
    return;
  }
  if (action === "go-review") {
    location.hash = "review";
    return;
  }
  if (action === "go-today") {
    ui.viewingId = null;
    location.hash = "today";
    return;
  }
  if (action === "open-drills") {
    location.hash = "drills";
    return;
  }
  if (action === "open-field") {
    ui.pane = "fields";
    ui.fieldFilter = button.dataset.field;
    ui.ringField = button.dataset.field;
    location.hash = "library/fields";
    return;
  }
  if (action === "ring-field") {
    ui.ringField = ui.ringField === button.dataset.field ? null : button.dataset.field;
    render();
    return;
  }
  if (action === "start-session") {
    location.hash = `drills/${button.dataset.id}`;
    return;
  }
  if (action === "drill-choice") return answerDrill({ choice: button.dataset.id });
  if (action === "drill-match") return toggleMatch(button.dataset.id);
  if (action === "drill-order") return pushOrder(button.dataset.id);
  if (action === "drill-order-reset") {
    ui.drill.reply.order = [];
    render();
    return;
  }
  if (action === "drill-next") return nextDrill();
  if (action === "toggle-zoom") return toggleZoom(button);
  if (action === "look-choice") return answerLook({ choice: button.dataset.id });
  if (action === "look-reveal") return answerLook({ reveal: true }, true);
  if (action === "board-plan") return onBoardPlan(button.dataset.id);
  if (action === "board-num") return toggleBoardPick(Number(button.dataset.id));
  if (action === "board-check") return finishBoard();
  if (action === "board-place") return answerLook({ place: button.dataset.id });
  if (action === "board-side") return answerLook({ side: button.dataset.id });
  if (action === "board-trade") return onBoardTrade(button.dataset.who, button.dataset.id);
  if (action === "board-hold") {
    ui.look.reply.hold = button.dataset.id;
    render();
    return;
  }
  if (action === "board-cell") return onBoardCell(button.dataset.id);
  if (action === "board-cave-hit") return answerLook({ cave: button.dataset.id });
  if (action === "board-layer") {
    const look = currentLook();
    return pushLookOrder(button.dataset.id, look?.board === "odd-plus-odd" ? 3 : 5);
  }
  if (action === "board-job") return toggleLookPick(button.dataset.id);
  if (action === "board-proof") return toggleLookPick(button.dataset.id, 2);
  if (action === "board-mean") return answerLook({ mean: button.dataset.id });
  if (action === "board-branch") return answerLook({ branch: button.dataset.id });
  if (action === "board-sd") return answerLook({ sd: true });
  if (action === "study-anyway") {
    state.bypassWeek = weekKey();
    persist();
    render();
    return;
  }
  if (action === "save-reflection") {
    const thread = button.dataset.thread;
    const box = $("reflection");
    if (box) state.reflections[thread] = box.value;
    state.progress = markStudied(state.progress);
    persist();
    toast("Note saved. The streak counts today.");
    render();
    return;
  }
  if (action === "flip") {
    ui.flipped = !ui.flipped;
    render();
    return;
  }
  if (action === "grade") return rateCurrent(button.dataset.grade);
  if (action === "toggle-light") return toggleLight();
  if (action === "open-settings") {
    ui.overlay = "settings";
    ui.resetArmed = false;
    render();
    return;
  }
  if (action === "open-progress") {
    ui.overlay = "progress";
    render();
    return;
  }
  if (action === "close-overlay") {
    ui.overlay = null;
    ui.resetArmed = false;
    render();
    return;
  }
  if (action === "export") return exportProgress();
  if (action === "reset") {
    if (!ui.resetArmed) {
      ui.resetArmed = true;
      render();
      return;
    }
    localStorage.removeItem("polymath.v1");
    location.reload();
    return;
  }
  if (action === "install" && installPrompt) {
    installPrompt.prompt();
    installPrompt = null;
    render();
    return;
  }
  if (action === "pane") {
    ui.pane = button.dataset.pane;
    location.hash = `library/${ui.pane}`;
    return;
  }
  if (action === "filter-written") {
    ui.writtenFilter = button.dataset.filter;
    render({ focus: "library-search" });
    return;
  }
  if (action === "filter-field") {
    ui.fieldFilter = button.dataset.field;
    render({ focus: "library-search" });
    return;
  }
  if (action === "filter-resource-field") {
    ui.resourceField = button.dataset.field;
    render({ focus: "resource-search" });
    return;
  }
  if (action === "map-thread") {
    const key = button.dataset.thread;
    ui.map = ui.map.type === "thread" && ui.map.key === key ? { type: null, key: null } : { type: "thread", key };
    render({ keepMapScroll: true });
    return;
  }
  if (action === "map-field") {
    const key = button.dataset.field;
    ui.map = ui.map.type === "field" && ui.map.key === key ? { type: null, key: null } : { type: "field", key };
    render({ keepMapScroll: true });
    return;
  }
  if (action === "clear-map") {
    ui.map = { type: null, key: null };
    render({ keepMapScroll: true });
  }
}

function onInput(event) {
  if (event.target.id === "library-search") {
    ui.query = event.target.value;
    render({ focus: "library-search" });
  } else if (event.target.id === "resource-search") {
    ui.resourceQuery = event.target.value;
    render({ focus: "resource-search" });
  } else if (event.target.id === "reflection") {
    state.reflections[event.target.dataset.thread] = event.target.value;
  }
}

function onKey(event) {
  if (event.key === "Escape" && ui.overlay) {
    ui.overlay = null;
    ui.resetArmed = false;
    render();
    return;
  }
  if (event.target.matches("input, textarea")) return;
  if ((event.key === "Enter" || event.key === " ") && event.target.closest(".map [data-lesson-id]")) {
    event.preventDefault();
    selectMapLesson(event.target.closest("[data-lesson-id]").dataset.lessonId);
    return;
  }
  if (ui.tab === "review" && reviewQueue?.length) {
    if (event.key === " " || event.key === "Enter") {
      event.preventDefault();
      ui.flipped = !ui.flipped;
      render();
      return;
    }
    if (ui.flipped && ["1", "2", "3", "4"].includes(event.key)) rateCurrent(Number(event.key));
  }
  if (ui.tab === "today" && ui.step === "quiz" && ["1", "2", "3", "4"].includes(event.key)) {
    const index = Number(event.key) - 1;
    const lesson = currentLesson();
    if (lesson && index < lesson.quiz[ui.quizIndex].options.length && !Number.isInteger(ui.quizPicks[ui.quizIndex])) {
      ui.quizPicks[ui.quizIndex] = index;
      render();
    }
  }
}

let swipe = null;
function onPointerDown(event) {
  const card = event.target.closest("[data-swipe]");
  if (!card) return;
  swipe = { x: event.clientX, y: event.clientY };
}
function onPointerUp(event) {
  if (!swipe) return;
  const dx = event.clientX - swipe.x;
  const dy = event.clientY - swipe.y;
  swipe = null;
  if (Math.abs(dx) < 48 || Math.abs(dx) < Math.abs(dy)) return;
  const lesson = currentLesson();
  if (!lesson || ui.step !== "ideas") return;
  if (dx < 0) {
    if (ui.ideaIndex < lesson.ideas.length - 1) ui.ideaIndex += 1;
    else goStep("links");
  } else if (ui.ideaIndex > 0) ui.ideaIndex -= 1;
  if (ui.step === "ideas") render();
}

async function loadContent() {
  const [fieldFile, curriculumFile, index, resourcesMd, visualFile, lookFile] = await Promise.all([
    fetchJson("./content/fields.json"),
    fetchJson("./content/curriculum.json"),
    fetchJson("./content/lessons-index.json"),
    fetch("./resources.md").then((res) => (res.ok ? res.text() : "")).catch(() => ""),
    fetchJson("./content/visuals.json"),
    fetchJson("./content/looks.json").catch(() => ({ lessons: {} })),
  ]);
  visuals = visualFile;
  looks = lookFile;
  fields = fieldFile.fields;
  fieldByName = new Map(fields.map((field) => [field.name, field]));
  curriculum = curriculumFile;
  curriculum.lessons.sort((a, b) => a.day - b.day);
  metaById = new Map(curriculum.lessons.map((meta) => [meta.id, meta]));
  const files = new Set(index.files || []);
  for (const meta of curriculum.lessons) {
    if (meta.file) files.add(meta.file);
  }
  const loaded = await Promise.all(
    [...files].map(async (file) => {
      const data = await fetchJson(file.startsWith("./") ? file : `./${file}`);
      return data;
    })
  );
  lessons = new Map();
  for (const lesson of loaded) {
    if (lesson?.id && metaById.has(lesson.id)) lessons.set(lesson.id, lesson);
  }
  resources = parseResources(resourcesMd);
}

function progressFieldsHTML() {
  const drills = drillsOf(state.progress);
  const doneRounds = Object.keys(drills.rounds).length;
  const cards = fields
    .map((field) => {
      const mine = curriculum.lessons.filter((meta) => meta.field === field.name);
      const done = mine.filter((meta) => state.progress.completed[meta.id]).length;
      return `<article class="progress-field">
        ${fieldThumb(field.name, 56)}
        <div>
          <strong>${esc(field.name)}</strong>
          <em>${done} of ${mine.length} lessons</em>
          <div class="meter"><span style="width:${mine.length ? (done / mine.length) * 100 : 0}%;background:${hex(field.colour.main)}"></span></div>
        </div>
      </article>`;
    })
    .join("");
  return `<p>${doneRounds} of ${(visuals?.rounds || []).length} visual rounds tried.</p><div class="progress-fields">${cards}</div>`;
}

function startDrillSession(id) {
  ui.drill = { sessionId: id, index: 0, answered: false, ok: false, reply: {}, zoom: false };
}

function currentRound() {
  const session = sessionById(visuals, ui.drill.sessionId);
  if (!session) return null;
  return roundById(visuals, session.rounds[ui.drill.index]);
}

function renderDrills() {
  if (ui.drill.sessionId && sessionById(visuals, ui.drill.sessionId)) return renderDrillRound();
  const drills = drillsOf(state.progress);
  const cards = (visuals?.sessions || [])
    .map((session, index) => {
      const score = sessionScore(session, drills);
      const thumbs = session.rounds
        .slice(0, 5)
        .map((id) => {
          const round = roundById(visuals, id);
          const image = imageById(visuals, round?.image);
          const src = visualSrc(image?.file);
          return src ? `<img src="${esc(src)}" alt="">` : "";
        })
        .join("");
      return `<button type="button" class="session-card" data-action="start-session" data-id="${esc(session.id)}">
        <span class="session-thumbs">${thumbs}</span>
        <strong>Session ${index + 1}</strong>
        <em>${score.done}/${score.total} rounds · ${score.correct} right</em>
      </button>`;
    })
    .join("");
  return `<div class="library-head"><h1>Visual drills</h1></div>
    <p class="muted">Five short rounds. Look at the picture, then answer. Captions wait until after.</p>
    <div class="session-list">${cards}</div>`;
}

function renderDrillRound() {
  const session = sessionById(visuals, ui.drill.sessionId);
  const round = currentRound();
  if (!round) {
    return `<section class="clear"><h1>Session done.</h1><p>${sessionScore(session, drillsOf(state.progress)).correct} of ${session.rounds.length} right.</p><button type="button" class="primary" data-action="open-drills">Back to sessions</button></section>`;
  }
  const image = imageById(visuals, round.image);
  const src = visualSrc(image?.file);
  const answered = ui.drill.answered;
  const alt = answered ? image?.alt_after || image?.alt : image?.alt_before || "Drill picture";
  let controls = "";
  if (!answered && round.interaction === "choice") controls = choiceHTML(round.choices, ui.drill.reply.choice, round.answer, false);
  if (!answered && round.interaction === "match") {
    controls = `${choiceHTML(round.choices, ui.drill.reply.picks || [], round.answer, false, "drill-match")}
      <button type="button" class="primary" data-action="drill-choice" data-id="__check" ${(ui.drill.reply.picks || []).length === 2 ? "" : "disabled"}>Check</button>`;
  }
  if (round.interaction === "order") controls = orderHTML(round.panels, ui.drill.reply.order || [], answered);
  if (!answered && round.interaction === "tap") {
    controls = `<p class="muted">${esc(round.zoomHint || "Tap the picture. Zoom if a detail is small.")}</p>`;
  }
  const links = answered
    ? `<div class="link-list">${(round.lessons || [])
        .map((id) => metaById.get(id))
        .filter(Boolean)
        .map((meta) => `<button type="button" class="link-chip" data-action="jump-day" data-id="${esc(meta.id)}">${fieldThumb(meta.field, 36)}<span><strong>${esc(titleOf(meta))}</strong><em>${esc(meta.field)} · Day ${meta.day}</em></span></button>`)
        .join("")}</div>`
    : "";
  const after = answered
    ? afterHTML({
        title: round.title_after_answer,
        caption: round.caption_after_answer,
        credit: image?.kind === "created" ? "" : creditLine(image),
        illustration: image?.kind === "created" ? esc(image.label_after_answer || "") : "",
        feedback: `${round.feedback}${round.answer_text ? ` ${round.answer_text}` : ""}`,
        ok: ui.drill.ok,
        links,
      })
    : "";
  const next = answered
    ? `<div class="drill-next-bar"><button type="button" class="primary" data-action="drill-next">${ui.drill.index < session.rounds.length - 1 ? "Next round" : "Finish session"}</button></div>`
    : "";
  return `<article class="drill-round${answered ? " is-answered" : ""}">
    <p class="kicker">Session ${session.id.slice(1)} · Round ${ui.drill.index + 1} of ${session.rounds.length}</p>
    <h1 class="drill-prompt">${esc(round.prompt)}</h1>
    ${pictureStageHTML({
      src,
      alt,
      answered,
      zoom: !!round.zoom,
      tap: round.interaction === "tap",
      mark: answered && round.interaction === "tap" ? hotspotMarksHTML(round.hotspots, ui.drill.reply) : "",
      focusY: round.hotspots?.[0]?.y,
    })}
    ${round.interaction === "order" && !answered ? `<p class="muted">The full picture stays above. Tap the panels in order.</p>` : ""}
    ${controls}
    ${next}
    ${after}
    <button type="button" class="ghost" data-action="open-drills">All sessions</button>
  </article>`;
}

function imagePoint(event, stage) {
  const img = stage.querySelector(".look-image");
  if (!img) return null;
  const box = img.getBoundingClientRect();
  if (!box.width || !box.height) return null;
  return {
    nx: (event.clientX - box.left) / box.width,
    ny: (event.clientY - box.top) / box.height,
    w: box.width,
    h: box.height,
  };
}

function handleStageTap(event, stage) {
  const pt = imagePoint(event, stage);
  if (!pt || pt.nx < 0 || pt.ny < 0 || pt.nx > 1 || pt.ny > 1) return;
  if (ui.tab === "drills" && ui.drill.sessionId && !ui.drill.answered) {
    const round = currentRound();
    if (round?.interaction !== "tap") return;
    const hit = tapHits(pt.nx, pt.ny, round.hotspots, pt.w, pt.h);
    answerDrill({ hit, nx: pt.nx, ny: pt.ny });
    return;
  }
  if (ui.tab === "today" && ui.viewingId && !ui.look.answered) {
    const lesson = currentLesson();
    const look = ui.step === "hook" ? lookFor(lesson, looks) : lookFor(lesson, looks, ui.ideaIndex);
    if (look?.interaction !== "tap") return;
    const hit = tapHits(pt.nx, pt.ny, look.hotspots, pt.w, pt.h);
    answerLook({ hit, nx: pt.nx, ny: pt.ny });
  }
}

function answerDrill(reply) {
  const round = currentRound();
  if (!round || ui.drill.answered) return;
  if (round.interaction === "match" && reply.choice === "__check") {
    reply = { picks: ui.drill.reply.picks || [] };
  } else if (round.interaction === "choice") {
    ui.drill.reply.choice = reply.choice;
  }
  const ok = gradeRound(round, { ...ui.drill.reply, ...reply });
  ui.drill.answered = true;
  ui.drill.ok = ok;
  ui.drill.reply = { ...ui.drill.reply, ...reply };
  const drills = drillsOf(state.progress);
  drills.rounds[round.id] = { correct: ok, at: Date.now() };
  state.progress.drills = drills;
  persist();
  render();
  document.querySelector(".drill-next-bar, .hotspot-mark")?.scrollIntoView({ block: "nearest" });
}

function toggleMatch(id) {
  if (ui.drill.answered) return;
  const picks = new Set(ui.drill.reply.picks || []);
  if (picks.has(id)) picks.delete(id);
  else if (picks.size < 2) picks.add(id);
  ui.drill.reply.picks = [...picks];
  render();
}

function pushOrder(id) {
  if (ui.drill.answered) return;
  const order = [...(ui.drill.reply.order || [])];
  if (!order.includes(id)) order.push(id);
  ui.drill.reply.order = order;
  const round = currentRound();
  if (round && order.length === (round.panels || []).length) answerDrill({ order });
  else render();
}

function nextDrill() {
  const session = sessionById(visuals, ui.drill.sessionId);
  if (!session) return;
  if (ui.drill.index < session.rounds.length - 1) {
    ui.drill.index += 1;
    ui.drill.answered = false;
    ui.drill.ok = false;
    ui.drill.reply = {};
    ui.drill.zoom = false;
    render();
    return;
  }
  const drills = drillsOf(state.progress);
  const score = sessionScore(session, drills);
  drills.sessions[session.id] = { done: true, correct: score.correct, at: Date.now() };
  drills.lastSession = session.id;
  state.progress.drills = drills;
  state.progress = markStudied(state.progress);
  persist();
  ui.drill.sessionId = null;
  location.hash = "drills";
}

function toggleZoom(button) {
  const stage = button.closest("[data-look-stage]");
  if (!stage) return;
  const on = stage.classList.toggle("is-zoomed");
  button.setAttribute("aria-pressed", on ? "true" : "false");
  button.textContent = on ? "Zoom out" : "Zoom";
  const frame = stage.querySelector(".look-frame");
  if (on && frame) {
    frame.scrollLeft = Math.max(0, (frame.scrollWidth - frame.clientWidth) / 2);
    frame.scrollTop = Math.max(0, (frame.scrollHeight - frame.clientHeight) * 0.35);
  }
}

function currentLook() {
  const lesson = currentLesson();
  if (!lesson) return null;
  return ui.step === "hook" ? lookFor(lesson, looks) : lookFor(lesson, looks, ui.ideaIndex);
}

function answerLook(reply, forceOk = false) {
  const look = currentLook();
  if (!look || ui.look.answered) return;
  ui.look.reply = { ...ui.look.reply, ...reply };
  let ok = forceOk;
  if (!forceOk) {
    if (look.interaction === "tap") ok = !!reply.hit;
    else if (look.interaction === "choice") ok = reply.choice === look.answer;
    else if (look.interaction === "reveal") ok = true;
    else if (look.interaction === "board") ok = gradeBoard(look.board, ui.look.reply);
  }
  ui.look.answered = true;
  ui.look.ok = ok;
  render();
  document.querySelector(".hotspot-mark, .look-after")?.scrollIntoView({ block: "nearest" });
}

function onBoardPlan(id) {
  if (ui.look.answered) return;
  if (!ui.look.reply.pick) {
    ui.look.reply.pick = id;
    render();
    return;
  }
  if (id === ui.look.reply.pick) return;
  ui.look.reply.cost = id;
  answerLook({ cost: id });
}

function toggleBoardPick(id) {
  if (ui.look.answered) return;
  const picks = new Set(ui.look.reply.picks || []);
  if (picks.has(id)) picks.delete(id);
  else picks.add(id);
  ui.look.reply.picks = [...picks];
  render();
}

function finishBoard() {
  answerLook({});
}

function onBoardTrade(who, id) {
  if (ui.look.answered) return;
  ui.look.reply.picks = { ...(ui.look.reply.picks || {}), [who]: id };
  if (ui.look.reply.picks.portugal && ui.look.reply.picks.england) answerLook({});
  else render();
}

function onBoardCell(id) {
  if (ui.look.answered || !ui.look.reply.hold) return;
  ui.look.reply.placed = { ...(ui.look.reply.placed || {}), [id]: ui.look.reply.hold };
  ui.look.reply.hold = null;
  if (Object.keys(ui.look.reply.placed).length === 4) answerLook({});
  else render();
}

function pushLookOrder(id, total) {
  if (ui.look.answered) return;
  const order = [...(ui.look.reply.order || [])];
  if (!order.includes(id)) order.push(id);
  ui.look.reply.order = order;
  if (order.length === total) answerLook({ order });
  else render();
}

function toggleLookPick(id, need) {
  if (ui.look.answered) return;
  const picks = new Set(ui.look.reply.picks || []);
  if (picks.has(id)) picks.delete(id);
  else picks.add(id);
  ui.look.reply.picks = [...picks];
  if (need && picks.size === need) answerLook({});
  else render();
}

function showFatal(error) {
  $("boot").hidden = false;
  $("boot").innerHTML = `<p class="boot-mark">Polymath</p><p>The lessons could not be loaded. Open the app once while online, then it works without a connection.</p><p>${esc(error.message || "Load failed")}</p><button type="button" class="primary" onclick="location.reload()">Try again</button>`;
}

async function start() {
  try {
    await loadContent();
  } catch (error) {
    showFatal(error);
    return;
  }
  ready = true;
  applyTheme();
  applyRoute();
  $("boot").hidden = true;
  $("shell").hidden = false;
  document.body.addEventListener("click", onClick);
  document.body.addEventListener("input", onInput);
  document.body.addEventListener("change", (event) => {
    if (event.target.id === "import-file" && event.target.files?.[0]) {
      importProgress(event.target.files[0]);
      event.target.value = "";
    }
  });
  document.body.addEventListener("keydown", onKey);
  document.body.addEventListener("pointerdown", onPointerDown);
  document.body.addEventListener("pointerup", onPointerUp);
  window.addEventListener("hashchange", () => {
    if (!ready) return;
    applyRoute();
    render();
    window.scrollTo(0, 0);
  });
  window.addEventListener("online", paintChrome);
  window.addEventListener("offline", paintChrome);
  window.addEventListener("beforeinstallprompt", (event) => {
    event.preventDefault();
    installPrompt = event;
  });
  let resizeTimer = 0;
  window.addEventListener("resize", () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => {
      if (ready && ui.tab === "map") render({ keepMapScroll: true });
    }, 150);
  });
  if ("serviceWorker" in navigator) {
    navigator.serviceWorker.register("./sw.js", { scope: "./", updateViaCache: "none" }).catch(() => {
      navigator.serviceWorker.register("./sw.js", { scope: "./" }).catch(() => {});
    });
  }
  render();
}

start();

/** Visual drills, field pictures, connection ring, and lesson look puzzles. */

export const FIELD_FILE = {
  History: "field-history",
  "Theology & religion": "field-theology",
  Economics: "field-economics",
  Literature: "field-literature",
  Politics: "field-politics",
  Mathematics: "field-mathematics",
  Sociology: "field-sociology",
  "PPE (philosophy, politics and economics)": "field-ppe",
  Languages: "field-languages",
};

export const FIELD_SHORT = {
  History: "History",
  "Theology & religion": "Faith",
  Economics: "Econ",
  Literature: "Lit",
  Politics: "Politics",
  Mathematics: "Maths",
  Sociology: "Society",
  "PPE (philosophy, politics and economics)": "PPE",
  Languages: "Lang",
};

export function fieldShort(name) {
  return FIELD_SHORT[name] || name;
}

export function visualSrc(file) {
  const value = String(file || "");
  if (!/^images\/visuals\/[a-z0-9._-]+\.webp$/.test(value)) return "";
  return `./${value}`;
}

export function fieldImage(fieldName) {
  const id = FIELD_FILE[fieldName];
  return id ? visualSrc(`images/visuals/${id}.webp`) : "";
}

export function imageById(pack, id) {
  return (pack?.images || []).concat(pack?.app_visuals || []).find((item) => item.id === id) || null;
}

export function roundById(pack, id) {
  return (pack?.rounds || []).find((item) => item.id === id) || null;
}

export function sessionById(pack, id) {
  return (pack?.sessions || []).find((item) => item.id === id) || null;
}

export function emptyDrills() {
  return { rounds: {}, sessions: {}, lastSession: null };
}

export function drillsOf(progress) {
  const raw = progress?.drills;
  if (!raw || typeof raw !== "object") return emptyDrills();
  return {
    rounds: raw.rounds && typeof raw.rounds === "object" ? raw.rounds : {},
    sessions: raw.sessions && typeof raw.sessions === "object" ? raw.sessions : {},
    lastSession: raw.lastSession || null,
  };
}

export function pointInHotspot(nx, ny, spot, imgW = 350, imgH = 260) {
  if (!spot) return false;
  const minW = Math.max(Number(spot.w) || 0, 44 / Math.max(imgW, 1));
  const minH = Math.max(Number(spot.h) || 0, 44 / Math.max(imgH, 1));
  const cx = Number(spot.x) + (Number(spot.w) || 0) / 2;
  const cy = Number(spot.y) + (Number(spot.h) || 0) / 2;
  const x = Math.max(0, cx - minW / 2);
  const y = Math.max(0, cy - minH / 2);
  return nx >= x && nx <= x + minW && ny >= y && ny <= y + minH;
}

export function tapHits(nx, ny, hotspots, imgW, imgH) {
  return (hotspots || []).some((spot) => pointInHotspot(nx, ny, spot, imgW, imgH));
}

export function sameSet(a, b) {
  const left = [...(a || [])].map(String).sort();
  const right = [...(b || [])].map(String).sort();
  return left.length === right.length && left.every((item, index) => item === right[index]);
}

export function sameOrder(a, b) {
  const left = a || [];
  const right = b || [];
  return left.length === right.length && left.every((item, index) => item === right[index]);
}

export function gradeRound(round, reply) {
  if (!round) return false;
  if (round.interaction === "tap") return !!reply?.hit;
  if (round.interaction === "choice") return reply?.choice === round.answer;
  if (round.interaction === "match") return sameSet(reply?.picks, round.answer);
  if (round.interaction === "order") return sameOrder(reply?.order, round.answer);
  return false;
}

export function nextOpenSession(pack, drills) {
  const sessions = pack?.sessions || [];
  for (const session of sessions) {
    if (!drills.sessions[session.id]?.done) return session;
  }
  return sessions[0] || null;
}

export function sessionScore(session, drills) {
  const ids = session?.rounds || [];
  const done = ids.filter((id) => drills.rounds[id]).length;
  const correct = ids.filter((id) => drills.rounds[id]?.correct).length;
  return { done, correct, total: ids.length };
}

export function fieldLinks(curriculum, fields) {
  const names = (fields || []).map((field) => field.name);
  const meta = new Map((curriculum?.lessons || []).map((item) => [item.id, item]));
  const edges = new Map();
  const add = (a, b, why) => {
    if (!a || !b || a === b) return;
    const key = [a, b].sort().join("||");
    const current = edges.get(key) || { a: [a, b].sort()[0], b: [a, b].sort()[1], count: 0, why: [] };
    current.count += 1;
    if (why && current.why.length < 4 && !current.why.includes(why)) current.why.push(why);
    edges.set(key, current);
  };
  for (const edge of curriculum?.connections || []) {
    const from = meta.get(edge.from);
    const to = meta.get(edge.to);
    if (from && to) add(from.field, to.field, edge.why);
  }
  return { names, edges: [...edges.values()].sort((x, y) => y.count - x.count) };
}

export function lookFor(lesson, looks, ideaIndex = null) {
  const own = lesson?.look;
  const packed = looks?.lessons?.[lesson?.id];
  const source = own || packed;
  if (!source) return null;
  if (ideaIndex == null) return source.hook || source;
  const ideas = source.ideas;
  if (!ideas) return null;
  if (Array.isArray(ideas)) return ideas[ideaIndex] || null;
  return ideas[String(ideaIndex)] || ideas[ideaIndex] || null;
}

function esc(value) {
  return String(value ?? "").replace(/[&<>"']/g, (ch) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;",
  }[ch]));
}

export function creditLine(image) {
  if (!image) return "";
  if (image.kind === "created") return image.label_after_answer || "Illustration created for Polymath. It is not a real photograph.";
  const credit = image.credit;
  if (!credit) return "";
  const bits = [credit.title, credit.author, credit.licence].filter(Boolean);
  const label = bits.join(" · ");
  if (credit.source_url) {
    return `<a href="${esc(credit.source_url)}" target="_blank" rel="noopener noreferrer">${esc(label)}</a>`;
  }
  return esc(label);
}

export function hotspotMarksHTML(hotspots, reply) {
  const marks = (hotspots || [])
    .map(
      (spot) =>
        `<i class="hotspot-mark" style="left:${Number(spot.x) * 100}%;top:${Number(spot.y) * 100}%;width:${Number(spot.w) * 100}%;height:${Number(spot.h) * 100}%"></i>`
    )
    .join("");
  const tap =
    reply && Number.isFinite(reply.nx) && Number.isFinite(reply.ny)
      ? `<i class="tap-mark${reply.hit ? " is-hit" : " is-miss"}" style="left:${reply.nx * 100}%;top:${reply.ny * 100}%"></i>`
      : "";
  return `${marks}${tap}`;
}

export function pictureStageHTML({ src, alt, answered, zoom, tap, mark, tall, focusY }) {
  const zoomBtn = zoom
    ? `<button type="button" class="zoom-btn" data-action="toggle-zoom" aria-pressed="false">Zoom</button>`
    : "";
  return `<div class="look-stage${tap && !answered ? " is-tappable" : ""}${answered ? " is-answered" : ""}${tall ? " is-tall" : ""}" data-look-stage${focusY != null ? ` data-focus-y="${focusY}"` : ""}>
    ${zoomBtn}
    <div class="look-frame${tall ? " is-tall" : ""}">
      <div class="look-canvas">
        <img class="look-image" src="${esc(src)}" alt="${esc(alt)}" decoding="async" draggable="false">
        ${mark || ""}
      </div>
    </div>
  </div>`;
}

export function afterHTML({ title, caption, credit, illustration, feedback, ok, links }) {
  return `<div class="look-after" role="status">
    <p class="look-verdict ${ok ? "is-good" : "is-bad"}"><strong>${ok ? "Yes." : "Not quite."}</strong> ${esc(feedback || "")}</p>
    ${title ? `<h2 class="look-title">${esc(title)}</h2>` : ""}
    ${caption ? `<p class="look-caption">${esc(caption)}</p>` : ""}
    ${illustration && illustration !== credit ? `<p class="look-label">${illustration}</p>` : ""}
    ${credit ? `<p class="look-credit">${credit}</p>` : ""}
    ${links || ""}
  </div>`;
}

export function choiceHTML(choices, picked, answer, locked, action = "drill-choice") {
  return `<div class="options">${(choices || [])
    .map((choice) => {
      const id = choice.id;
      const correct = locked && (Array.isArray(answer) ? answer.includes(id) : id === answer);
      const wrong = locked && picked?.includes?.(id) && !correct;
      const on = picked?.includes?.(id) || picked === id;
      return `<button type="button" class="option${correct ? " is-correct" : ""}${wrong ? " is-wrong" : ""}${on && !locked ? " is-picked" : ""}" data-action="${action}" data-id="${esc(id)}" ${locked ? "disabled" : ""}>${esc(choice.text)}</button>`;
    })
    .join("")}</div>`;
}

export function orderHTML(panels, order, locked) {
  const slots = (panels || [])
    .map((_, index) => {
      const id = order[index];
      const panel = (panels || []).find((item) => item.id === id);
      return `<li class="order-slot">${panel ? esc(panel.id) : index + 1}</li>`;
    })
    .join("");
  const buttons = (panels || [])
    .map((panel) => {
      const used = order.includes(panel.id);
      return `<button type="button" class="order-panel" data-action="drill-order" data-id="${esc(panel.id)}" ${locked || used ? "disabled" : ""}>
        <span class="order-crop" style="--rx:${panel.region.x};--ry:${panel.region.y};--rw:${panel.region.w};--rh:${panel.region.h}"></span>
        <span>Panel ${esc(panel.id)}</span>
      </button>`;
    })
    .join("");
  return `<ol class="order-slots" aria-label="Your order">${slots}</ol><div class="order-panels">${buttons}</div>
    ${locked ? "" : `<button type="button" class="ghost" data-action="drill-order-reset">Start the order again</button>`}`;
}

export function boardHTML(board, state) {
  const locked = !!state?.locked;
  if (board === "opportunity-cost") {
    const pick = state?.pick;
    const cost = state?.cost;
    const plans = [
      { id: "shift", title: "Work a shift", detail: "£90" },
      { id: "birthday", title: "Birthday", detail: "time with a friend" },
      { id: "study", title: "Study", detail: "progress on the course" },
    ];
    const cards = plans
      .map((plan) => {
        const chosen = pick === plan.id;
        const marked = locked && cost === plan.id;
        return `<button type="button" class="board-card${chosen ? " is-picked" : ""}${marked ? " is-correct" : ""}" data-action="board-plan" data-id="${plan.id}" ${locked ? "disabled" : ""}>
          <strong>${esc(plan.title)}</strong><span>${esc(plan.detail)}</span>
        </button>`;
      })
      .join("");
    const hint = !pick ? "First tap the plan you would take." : !cost && !locked ? "Now tap the next-best plan you give up." : "";
    return `<div class="board board-sat"><p class="board-kicker">A free Saturday · pick only one</p><div class="board-row">${cards}</div>${hint ? `<p class="muted">${hint}</p>` : ""}</div>`;
  }
  if (board === "base-60") {
    const nums = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 12, 14, 15, 18, 20, 30, 60];
    const picked = new Set(state?.picks || []);
    const cells = nums
      .map((n) => {
        const on = picked.has(n);
        const good = locked && 60 % n === 0;
        const bad = locked && on && 60 % n !== 0;
        return `<button type="button" class="board-num${on ? " is-picked" : ""}${good ? " is-correct" : ""}${bad ? " is-wrong" : ""}" data-action="board-num" data-id="${n}" ${locked ? "disabled" : ""}>${n}</button>`;
      })
      .join("");
    return `<div class="board"><div class="board-circle" aria-hidden="true"><span>60</span></div><div class="board-nums">${cells}</div>
      ${locked ? "" : `<button type="button" class="primary" data-action="board-check">Check my picks</button>`}</div>`;
  }
  if (board === "place-value") {
    return `<div class="board board-place">
      <button type="button" class="place-card" data-action="board-place" data-id="hundreds" ${locked ? "disabled" : ""}>
        <span>Base 10</span><b>3 0 0</b><em>tap the 3</em>
      </button>
      <button type="button" class="place-card" data-action="board-place" data-id="ones" ${locked ? "disabled" : ""}>
        <span>Ones place</span><b>0 0 3</b><em>tap the 3</em>
      </button>
    </div>`;
  }
  if (board === "troubles-issues") {
    return `<div class="board board-split">
      <button type="button" class="board-card" data-action="board-side" data-id="trouble" ${locked ? "disabled" : ""}>
        <i class="person"></i><strong>One person</strong><span>loses a job</span>
      </button>
      <button type="button" class="board-card" data-action="board-side" data-id="issue" ${locked ? "disabled" : ""}>
        <i class="crowd"></i><strong>Many people</strong><span>lose work at once</span>
      </button>
    </div>`;
  }
  if (board === "comparative-advantage") {
    const pick = state?.picks || {};
    return `<div class="board">
      <div class="board-split">
        <div class="board-card is-static"><strong>Portugal</strong><span>better at wine and cloth</span>
          <button type="button" class="chip${pick.portugal === "wine" ? " is-on" : ""}" data-action="board-trade" data-who="portugal" data-id="wine" ${locked ? "disabled" : ""}>Wine</button>
          <button type="button" class="chip${pick.portugal === "cloth" ? " is-on" : ""}" data-action="board-trade" data-who="portugal" data-id="cloth" ${locked ? "disabled" : ""}>Cloth</button>
        </div>
        <div class="board-card is-static"><strong>England</strong><span>less bad at cloth than wine</span>
          <button type="button" class="chip${pick.england === "wine" ? " is-on" : ""}" data-action="board-trade" data-who="england" data-id="wine" ${locked ? "disabled" : ""}>Wine</button>
          <button type="button" class="chip${pick.england === "cloth" ? " is-on" : ""}" data-action="board-trade" data-who="england" data-id="cloth" ${locked ? "disabled" : ""}>Cloth</button>
        </div>
      </div>
    </div>`;
  }
  if (board === "odd-plus-odd") {
    const steps = [
      { id: "a", text: "Odd means 2n + 1" },
      { id: "b", text: "Two odds: (2n + 1) + (2m + 1)" },
      { id: "c", text: "= 2(n + m + 1), so even" },
    ];
    const order = state?.order || [];
    return `<div class="board"><ol class="order-slots">${steps
      .map((_, index) => `<li class="order-slot">${esc(order[index] || String(index + 1))}</li>`)
      .join("")}</ol><div class="stack">${steps
      .map((step) => `<button type="button" class="option" data-action="board-layer" data-id="${step.id}" ${locked || order.includes(step.id) ? "disabled" : ""}>${esc(step.text)}</button>`)
      .join("")}</div></div>`;
  }
  if (board === "integration-regulation") {
    const names = [
      { id: "egoistic", text: "Egoistic" },
      { id: "altruistic", text: "Altruistic" },
      { id: "anomic", text: "Anomic" },
      { id: "fatalistic", text: "Fatalistic" },
    ];
    const cells = [
      { id: "low-low", text: "low ties · weak rules" },
      { id: "high-low", text: "strong ties · weak rules" },
      { id: "low-high", text: "weak ties · tight rules" },
      { id: "high-high", text: "strong ties · tight rules" },
    ];
    return `<div class="board"><div class="chips">${names
      .map((item) => `<button type="button" class="chip${state?.hold === item.id ? " is-on" : ""}" data-action="board-hold" data-id="${item.id}" ${locked ? "disabled" : ""}>${esc(item.text)}</button>`)
      .join("")}</div>
      <div class="board-grid">${cells
        .map((cell) => `<button type="button" class="board-card" data-action="board-cell" data-id="${cell.id}" ${locked ? "disabled" : ""}><strong>${esc(state?.placed?.[cell.id] || "Place a name")}</strong><span>${esc(cell.text)}</span></button>`)
        .join("")}</div></div>`;
  }
  if (board === "plato-cave") {
    return `<div class="board cave-board" data-action="board-cave">
      <button type="button" class="cave-light" data-action="board-cave-hit" data-id="light" ${locked ? "disabled" : ""}>Light</button>
      <div class="cave-body">
        <span class="cave-wall">Wall</span>
        <span class="cave-people">Prisoners</span>
        <span class="cave-fire">Fire</span>
      </div>
    </div>`;
  }
  if (board === "language-layers") {
    const layers = [
      { id: "phonology", text: "Sounds" },
      { id: "morphology", text: "Word parts" },
      { id: "syntax", text: "Sentences" },
      { id: "semantics", text: "Word meaning" },
      { id: "pragmatics", text: "Meaning in context" },
    ];
    const order = state?.order || [];
    return `<div class="board"><ol class="order-slots">${layers
      .map((_, index) => `<li class="order-slot">${esc(order[index] || String(index + 1))}</li>`)
      .join("")}</ol>
      <div class="stack">${layers
        .map((layer) => `<button type="button" class="option" data-action="board-layer" data-id="${layer.id}" ${locked || order.includes(layer.id) ? "disabled" : ""}>${esc(layer.text)}</button>`)
        .join("")}</div></div>`;
  }
  if (board === "three-jobs") {
    const jobs = [
      { id: "exchange", text: "You can pay with it" },
      { id: "account", text: "Prices are stated in it" },
      { id: "store", text: "You can save it for later" },
    ];
    return `<div class="board board-row">${jobs
      .map((job) => `<button type="button" class="board-card${(state?.picks || []).includes(job.id) ? " is-picked" : ""}" data-action="board-job" data-id="${job.id}" ${locked ? "disabled" : ""}><strong>${esc(job.text)}</strong></button>`)
      .join("")}</div>
      ${locked ? "" : `<p class="muted">Tap all three jobs, then check.</p><button type="button" class="primary" data-action="board-check">Check</button>`}`;
  }
  if (board === "pythagoras-proof") {
    return `<div class="board proof-board">
      <button type="button" class="proof-square" data-action="board-proof" data-id="left" ${locked ? "disabled" : ""}>
        <span class="proof-tilt"></span><em>Left leftover</em>
      </button>
      <button type="button" class="proof-square" data-action="board-proof" data-id="right" ${locked ? "disabled" : ""}>
        <span class="proof-legs"></span><em>Right leftover</em>
      </button>
    </div>`;
  }
  if (board === "golden-mean") {
    return `<div class="board mean-board">
      <button type="button" class="mean-end" data-action="board-mean" data-id="cowardice" ${locked ? "disabled" : ""}>Cowardice</button>
      <button type="button" class="mean-mid" data-action="board-mean" data-id="courage" ${locked ? "disabled" : ""}>Courage</button>
      <button type="button" class="mean-end" data-action="board-mean" data-id="recklessness" ${locked ? "disabled" : ""}>Recklessness</button>
    </div>`;
  }
  if (board === "language-families") {
    const branches = [
      { id: "indo-iranian", text: "Indo-Iranian" },
      { id: "greek", text: "Greek" },
      { id: "italic", text: "Italic" },
      { id: "germanic", text: "Germanic" },
      { id: "balto-slavic", text: "Balto-Slavic" },
    ];
    return `<div class="board"><p class="board-kicker">Proto-Indo-European</p><div class="board-row">${branches
      .map((item) => `<button type="button" class="board-card" data-action="board-branch" data-id="${item.id}" ${locked ? "disabled" : ""}><strong>${esc(item.text)}</strong></button>`)
      .join("")}</div></div>`;
  }
  if (board === "supply-demand") {
    return `<div class="board sd-board" data-action="board-sd">
      <svg viewBox="0 0 320 220" role="img" aria-label="Two curves on a price and quantity chart">
        <line x1="36" y1="190" x2="300" y2="190" stroke="#1d1d1f" stroke-width="2"/>
        <line x1="36" y1="190" x2="36" y2="16" stroke="#1d1d1f" stroke-width="2"/>
        <line x1="56" y1="36" x2="280" y2="170" stroke="#4f46e5" stroke-width="4" stroke-linecap="round"/>
        <line x1="56" y1="170" x2="280" y2="36" stroke="#1b7f4a" stroke-width="4" stroke-linecap="round"/>
        <circle cx="168" cy="103" r="16" fill="transparent" data-sd-hit="1"/>
      </svg>
      <p class="muted">Tap where the lines cross.</p>
    </div>`;
  }
  return "";
}

export function gradeBoard(board, state) {
  if (board === "opportunity-cost") {
    if (!state?.pick || !state?.cost) return false;
    return state.pick !== state.cost;
  }
  if (board === "base-60") {
    const need = [1, 2, 3, 4, 5, 6, 10, 12, 15, 20, 30, 60];
    return sameSet(state?.picks, need);
  }
  if (board === "place-value") return state?.place === "hundreds";
  if (board === "troubles-issues") return state?.side === "issue";
  if (board === "comparative-advantage") return state?.picks?.portugal === "wine" && state?.picks?.england === "cloth";
  if (board === "odd-plus-odd") return sameOrder(state?.order, ["a", "b", "c"]);
  if (board === "integration-regulation") {
    const placed = state?.placed || {};
    return placed["low-low"] === "egoistic" && placed["high-low"] === "altruistic" && placed["low-high"] === "anomic" && placed["high-high"] === "fatalistic";
  }
  if (board === "plato-cave") return state?.cave === "light";
  if (board === "language-layers") return sameOrder(state?.order, ["phonology", "morphology", "syntax", "semantics", "pragmatics"]);
  if (board === "three-jobs") return sameSet(state?.picks, ["exchange", "account", "store"]);
  if (board === "pythagoras-proof") return sameSet(state?.picks, ["left", "right"]);
  if (board === "golden-mean") return state?.mean === "courage";
  if (board === "language-families") return state?.branch === "germanic";
  if (board === "supply-demand") return !!state?.sd;
  return false;
}

export function connectionRingHTML(fields, links, selected) {
  const n = fields.length || 9;
  const nodes = fields
    .map((field, index) => {
      const angle = -Math.PI / 2 + (index * 2 * Math.PI) / n;
      const x = 50 + Math.cos(angle) * 36;
      const y = 50 + Math.sin(angle) * 36;
      const src = fieldImage(field.name);
      const on = selected === field.name;
      return `<button type="button" class="ring-node${on ? " is-on" : ""}" style="left:${x}%;top:${y}%" data-action="ring-field" data-field="${esc(field.name)}" aria-pressed="${on ? "true" : "false"}" aria-label="${esc(field.name)}">
        <img src="${esc(src)}" alt="" width="72" height="72">
        <span>${esc(fieldShort(field.name))}</span>
      </button>`;
    })
    .join("");
  const lines = (links.edges || [])
    .map((edge) => {
      const ia = fields.findIndex((field) => field.name === edge.a);
      const ib = fields.findIndex((field) => field.name === edge.b);
      if (ia < 0 || ib < 0) return "";
      const pa = ringPoint(ia, n);
      const pb = ringPoint(ib, n);
      const hot = selected && (edge.a === selected || edge.b === selected);
      const quiet = !selected;
      return `<line class="ring-line${hot ? " is-hot" : ""}${quiet ? " is-quiet" : ""}${selected && !hot ? " is-dim" : ""}" x1="${pa.x}" y1="${pa.y}" x2="${pb.x}" y2="${pb.y}" data-action="ring-edge" data-a="${esc(edge.a)}" data-b="${esc(edge.b)}"></line>`;
    })
    .join("");
  return `<div class="connect-ring" aria-label="Nine fields and the links between them">
    <svg class="ring-svg" viewBox="0 0 100 100" aria-hidden="true">${lines}</svg>
    <div class="ring-core" aria-hidden="true"><b>9</b><span>fields</span></div>
    ${nodes}
  </div>`;
}

function ringPoint(index, n) {
  const angle = -Math.PI / 2 + (index * 2 * Math.PI) / n;
  return { x: 50 + Math.cos(angle) * 36, y: 50 + Math.sin(angle) * 36 };
}

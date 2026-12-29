import assert from "node:assert/strict";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const puppeteer = require(process.env.PUPPETEER || "/tmp/node_modules/puppeteer-core");

const base = process.env.POLYMATH_URL || "http://127.0.0.1:8765/polymath/";

async function boot(browser, viewport) {
  const context = await browser.createBrowserContext();
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (error) => errors.push(`pageerror: ${error.message}`));
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(`console: ${message.text()}`);
  });
  page.on("response", (response) => {
    const url = response.url();
    if (url.startsWith(base) && response.status() >= 400) {
      errors.push(`http ${response.status()} ${url}`);
    }
  });
  await page.setViewport(viewport);
  await page.goto(base, { waitUntil: "networkidle0" });
  await page.waitForSelector(".connect-ring", { timeout: 15000 });
  await page.waitForSelector(".today-card .picture img, .today-card img");
  const hero = await page.$eval(".today-card img", (img) => ({
    alt: img.getAttribute("alt") || "",
    width: img.naturalWidth,
    src: img.getAttribute("src") || "",
  }));
  assert.ok(hero.width > 0, "home lesson picture did not load");
  assert.match(hero.src, /^\.\/images\/(lessons|visuals)\//);
  return { page, context, errors };
}

async function openTodayLesson(page) {
  await page.click(".today-card");
  await page.waitForSelector("h1.lesson-title", { timeout: 15000 });
  await page.waitForSelector(".look-image, .picture img, .board");
}

async function studyFirstLesson(page) {
  await openTodayLesson(page);
  for (let i = 0; i < 12; i += 1) {
    if (await page.$(".quiz")) break;
    const next = await page.$(".step-nav .primary");
    assert.ok(next, "missing continue button before the quiz");
    await next.click();
    await new Promise((resolve) => setTimeout(resolve, 30));
  }
  assert.ok(await page.$(".quiz"), "quiz did not open");
  for (let q = 0; q < 4; q += 1) {
    await page.waitForSelector(".option:not([disabled])");
    await page.click(".option");
    await page.waitForSelector(".explain");
    const explain = await page.$eval(".explain", (el) => el.textContent.trim());
    assert.ok(explain.length > 8, "quiz explanation was empty");
    assert.ok(await page.$(".option.is-correct"), "correct option was not marked");
    await page.click(".step-nav .primary");
  }
  await page.waitForSelector(".card-list");
  const stored = await page.evaluate(() => JSON.parse(localStorage.getItem("polymath.v1")));
  const cards = Object.values(stored.cards);
  assert.equal(cards.length, 6, "lesson should add six cards");
  assert.equal(cards.filter((card) => card.core).length, 3);

  await page.click('[data-tab="review"]');
  await page.waitForSelector(".flashcard");
  await page.click(".flashcard");
  await page.waitForSelector('[data-grade="3"]');
  await page.click('[data-grade="3"]');
  const after = await page.evaluate(() => Object.values(JSON.parse(localStorage.getItem("polymath.v1")).cards));
  const reviewed = after.find((card) => card.reps === 1);
  assert.ok(reviewed, "a rating did not persist");
  assert.equal(reviewed.state, "review");
  assert.equal(reviewed.scheduledDays, 3);

  await page.reload({ waitUntil: "networkidle0" });
  await page.waitForSelector(".flashcard, .clear");
  const still = await page.evaluate(() => Object.values(JSON.parse(localStorage.getItem("polymath.v1")).cards).some((card) => card.reps === 1 && card.state === "review"));
  assert.equal(still, true, "the rated card did not survive reload");

  await page.click(".toggle");
  await page.waitForSelector('.toggle[aria-pressed="true"]');
  assert.match(await page.$eval(".light-note", (el) => el.textContent), /85%/);
  await page.reload({ waitUntil: "networkidle0" });
  await page.waitForSelector('.toggle[aria-pressed="true"]');
}

async function playDrills(page) {
  await page.click('[data-tab="drills"]');
  await page.waitForSelector(".session-card");
  const sessions = await page.$$eval(".session-card", (els) => els.length);
  assert.equal(sessions, 4, "drills should show four sessions");
  await page.click(".session-card");
  await page.waitForSelector(".drill-prompt");
  const prompt = await page.$eval(".drill-prompt", (el) => el.textContent);
  assert.ok(prompt.length > 12, "drill prompt missing");
  assert.equal(await page.$(".look-after"), null, "caption showed before the answer");
  const beforeAlt = await page.$eval(".look-image", (img) => img.getAttribute("alt") || "");
  assert.doesNotMatch(beforeAlt, /granary and storage jars/i);
  const box = await page.$eval(".look-image", (img) => {
    const rect = img.getBoundingClientRect();
    return { left: rect.left, top: rect.top, width: rect.width, height: rect.height };
  });
  await page.mouse.click(box.left + box.width * 0.16, box.top + box.height * 0.5);
  await page.waitForSelector(".look-after");
  const after = await page.$eval(".look-after", (el) => el.textContent);
  assert.match(after, /surplus|storeroom|grain/i);
  const stored = await page.evaluate(() => JSON.parse(localStorage.getItem("polymath.v1")));
  assert.ok(stored.progress.drills.rounds.R01, "drill progress was not saved");
}

async function browse(page) {
  await page.click('[data-tab="map"]');
  await page.waitForSelector('[data-lesson-id="001-farming-and-first-cities"]');
  const nodes = await page.$$eval("[data-lesson-id]", (els) => els.length);
  assert.equal(nodes, 180, "map should draw every lesson");
  const edges = await page.$$eval(".map-edge", (els) => els.length);
  assert.equal(edges, 134, "map should draw every connection");
  await page.click('[data-lesson-id="004-gilgamesh"]');
  await page.waitForSelector(".map-sheet h2");
  const title = await page.$eval(".map-sheet h2", (el) => el.textContent);
  assert.match(title, /Gilgamesh/);
  await page.click('[data-action="map-thread"]');
  await page.waitForSelector(".map-edge.is-hot");

  await page.click('[data-tab="library"]');
  await page.waitForSelector('[data-filter="written"]');
  await page.click('[data-filter="written"]');
  const written = await page.$$eval('[data-written="true"]', (els) => els.length);
  assert.equal(written, 30);
  await page.click('[data-filter="upcoming"]');
  const upcoming = await page.$$eval('[data-written="false"]', (els) => els.length);
  assert.equal(upcoming, 150);
  await page.click('[data-pane="resources"]');
  await page.waitForSelector(".resource-card");
  await page.waitForSelector(".group-title");
}

async function roundTripProgress(page) {
  await page.click('[data-action="open-settings"]');
  await page.waitForSelector("#import-file");
  const file = "/tmp/polymath-progress.json";
  const payload = await page.evaluate(() => {
    const data = JSON.parse(localStorage.getItem("polymath.v1"));
    data.progress.streak = 4;
    return JSON.stringify({
      app: "polymath",
      version: 1,
      exportedAt: new Date().toISOString(),
      progress: data.progress,
      cards: data.cards,
      settings: data.settings,
      reflections: data.reflections || {},
      bypassWeek: null,
    });
  });
  const fs = await import("node:fs");
  fs.writeFileSync(file, payload);
  await page.click('[data-action="export"]');
  await page.waitForFunction(() => document.getElementById("toast") && !document.getElementById("toast").hidden);
  const input = await page.$("#import-file");
  await input.uploadFile(file);
  await page.waitForFunction(() => document.getElementById("streak-count")?.textContent === "4");
}

function isOfflineNoise(message) {
  return /ERR_INTERNET_DISCONNECTED|Failed to update a ServiceWorker|net::ERR_FAILED|An unknown error occurred when fetching the script/i.test(message);
}

async function offline(page, errors) {
  const before = errors.length;
  await page.evaluate(async () => {
    const ready = await navigator.serviceWorker.ready;
    if (!ready.active) throw new Error("service worker inactive");
  });
  await page.reload({ waitUntil: "networkidle0" });
  await page.setOfflineMode(true);
  await page.reload({ waitUntil: "domcontentloaded" });
  await page.waitForSelector("h1, .flashcard, .clear, .connect-ring", { timeout: 15000 });
  const title = await page.title();
  assert.match(title, /Polymath/);
  const lesson = await page.evaluate(async () => {
    const res = await fetch("./content/lessons/001-farming-and-first-cities.json");
    if (!res.ok) return null;
    return res.json();
  });
  assert.equal(lesson?.day, 1, "offline cache did not serve the lesson");
  const picture = await page.evaluate(async () => {
    const res = await fetch("./images/lessons/001-warka-vase.webp");
    return res.ok ? (await res.blob()).size : 0;
  });
  assert.ok(picture > 1000, "offline cache did not serve the lesson picture");
  const drillPic = await page.evaluate(async () => {
    const res = await fetch("./images/visuals/drill-01-surplus.webp");
    return res.ok ? (await res.blob()).size : 0;
  });
  assert.ok(drillPic > 1000, "offline cache did not serve the drill picture");
  await page.setOfflineMode(false);
  const noisy = errors.slice(before).filter(isOfflineNoise);
  errors.splice(before, errors.length - before, ...errors.slice(before).filter((item) => !isOfflineNoise(item)));
  void noisy;
}

const browser = await puppeteer.launch({
  executablePath: process.env.CHROME || "/usr/bin/google-chrome",
  headless: "new",
  args: ["--no-sandbox", "--disable-gpu", "--disable-dev-shm-usage"],
});

try {
  for (const viewport of [
    { width: 390, height: 844, isMobile: true, hasTouch: true },
    { width: 1280, height: 800 },
  ]) {
    const { page, context, errors } = await boot(browser, viewport);
    await studyFirstLesson(page);
    await roundTripProgress(page);
    await playDrills(page);
    await browse(page);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth + 2);
    assert.equal(overflow, false, `horizontal overflow at ${viewport.width}px`);
    const fs = await import("node:fs");
    fs.mkdirSync("/tmp/shots", { recursive: true });
    await page.screenshot({ path: `/tmp/shots/${viewport.width}-library.png` });
    await page.click('[data-tab="today"]');
    await page.waitForSelector("h1.home-title, h1.lesson-title, .connect-card h2, .upcoming h1");
    await page.screenshot({ path: `/tmp/shots/${viewport.width}-today.png` });
    await page.click('[data-tab="map"]');
    await page.waitForSelector('[data-lesson-id="004-gilgamesh"]');
    await page.click('[data-lesson-id="004-gilgamesh"]');
    await page.waitForSelector(".map-sheet h2");
    await page.screenshot({ path: `/tmp/shots/${viewport.width}-map.png` });
    if (viewport.width === 390) await offline(page, errors);
    assert.deepEqual(errors, [], `console/network errors at ${viewport.width}px:\n${errors.join("\n")}`);
    await context.close();
  }
  console.log("smoke ok");
} finally {
  await browser.close();
}

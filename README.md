# Polymath

A phone-first study app for Cyrus Otieco's nine-field course: History, Theology & religion, Economics, Literature, Politics, Mathematics, Sociology, PPE, and Languages. One short lesson a day, a quiz, FSRS flashcards, and a map of how the lessons connect.

The live site is [https://mhccog.github.io/polymath/](https://mhccog.github.io/polymath/). Everything is static. Progress stays in `localStorage` on the phone. There is no account.

## Study

- **Today** opens on a picture home: the nine field illustrations in a connection ring, a drills card, and today's lesson. The day rail jumps to any written lesson (days 1–30). A session runs hook → ideas → cross-field links → quiz (the explanation shows as soon as you answer) → flashcards → sources. Lessons open with the picture and the key points; longer text sits in expandable sections.
- **Drills** (`#drills`) plays 20 visual rounds in four sessions of five. Tap, order, choice and match. Captions, credits and the illustration label appear only after you answer.
- **Review** schedules those cards with FSRS-5 (Again, Hard, Good, Easy). **Light mode** keeps the three core cards from each lesson and aims for 85% recall instead of every card at 90%.
- **Map** is the nine fields, the nine named threads, and all 134 lesson-to-lesson links. Tap a dot, a field, or a thread. Written lessons open; later days show their title and focus.
- **Library** browses all 180 days, the nine fields, and the reading list in `resources.md`.

A streak counts a day when you finish a lesson, rate a card, or save a connect-day note. After six different lesson days in a week, Today becomes a connect day: one thread, reviews, and a note in your own words.

**Export JSON** and **Import JSON** are in Settings, so a phone change does not wipe the deck.

## Offline

`sw.js` precaches the app shell and every file under `content/`. The cache name is the `CACHE_VERSION` string at the top of that file. The Pages workflow replaces it with `polymath-<commit>` on each deploy so phones drop the old copy.

Add the site to your home screen (browser menu → Install, or on iPhone Share → Add to Home Screen). Open it once while online. After that it reads from the saved copy.

## Add lessons 31–180

Drop `content/lessons/031-some-slug.json` in, using the same schema as the first thirty. The id inside the file must match the filename and the id already listed in `content/curriculum.json`.

Push to `main`. The Pages workflow runs `scripts/prepare-site.py`, which rewrites `content/lessons-index.json` from the folder. The app loads that index, so the new lesson shows up as written without a change to the interface. You can also run the script locally before you commit:

```bash
python3 scripts/prepare-site.py
```

A lesson whose `file` field is set in `content/curriculum.json` is loaded even if the index is one deploy behind.

## Enable GitHub Pages

The site is the repository root. Relative URLs keep it working at `/polymath/`.

1. On GitHub, open **Settings → Pages**.
2. Under **Build and deployment**, set **Source** to **GitHub Actions**.
3. Merge this branch to `main`. `.github/workflows/pages.yml` publishes the site.

The address is `https://mhccog.github.io/polymath/`. The first run needs the `github-pages` environment, which GitHub creates when the workflow is allowed to deploy.

If Actions is not available, Pages can also deploy the `main` branch from the repository root. Run `python3 scripts/prepare-site.py` yourself whenever you add lesson files, and bump `CACHE_VERSION` in `sw.js` so installed copies refresh.

## Content

| File | What it is |
|---|---|
| `design.md` | The learning method, the shape of a session, and the pace |
| `curriculum.md` | The 180 days, nine threads, and the connections, in prose |
| `resources.md` | Creators, podcasts, courses, and repos for each field |
| `content/curriculum.json` | 180 lessons, 134 connections, 9 threads |
| `content/fields.json` | The nine fields, colours, and go-deeper links |
| `content/lessons/*.json` | Fully written daily lessons |
| `content/lessons-index.json` | Generated list of lesson files and picture paths |
| `images/lessons/` | Local lesson pictures and diagrams |
| `images/visuals/` | Drill pictures, field illustrations, stored locally |
| `content/visuals.json` | Twenty drill rounds, four sessions, field pictures |
| `content/looks.json` | Optional look-first puzzles for the written lessons |
| `images/CREDITS.md` | Captions and credits for those pictures |

### Lesson schema

```json
{"id":"001-slug","day":1,"field":"History","title":"","minutes":12,
 "hook":"a short story or question, 2-4 sentences",
 "picture":{"src":"images/lessons/001-example.webp","alt":"","caption":"","credit":"","creditUrl":"https://commons.wikimedia.org/wiki/File:Example.jpg"},
 "ideas":[{"heading":"","text":"2-4 sentences","picture":{"src":"images/lessons/001-idea.svg","alt":"","caption":"","credit":"Diagram drawn for Polymath."}}],
 "connects":[{"field":"","lessonId":"","why":"one line"}],
 "quiz":[{"q":"","options":["","","",""],"answer":0,"explain":""}],
 "cards":[{"front":"","back":""}],
 "sources":[{"title":"","url":""}],
 "deeper":[{"type":"book|video|podcast|lecture","title":"","url":""}],
 "look":{"hook":{"interaction":"tap|choice|reveal|board","prompt":"","feedback":""},"ideas":{"0":{}}}}
```

`look` is optional. Old lesson files without it still load. A new lesson opts in by adding `look` on the lesson JSON, or by adding an entry in `content/looks.json`. `lesson.look` wins if both exist. Tap looks need `hotspots` with normalised `x,y,w,h` (top-left). Choice looks need `choices` and `answer`. Board looks name one of the built-in boards (`opportunity-cost`, `supply-demand`, and the others listed in `scripts/validate.py`).

Three to five ideas, three to five quiz questions, five to eight cards. `answer` is the index of the correct option. A card may set `"core": true` (or `"star": true`); otherwise light mode uses the first three.

Each written lesson needs a `picture` for the hook. An idea may add its own `picture` when a photo or diagram helps. `src` must be a local file under `images/lessons/`. Photographs need `alt`, `caption`, `credit` and an `https` `creditUrl`. Diagrams need `alt`, `caption` and `credit`, and should not invent an external source. Keep files light for phones. `scripts/prepare-site.py` copies every picture path into `content/lessons-index.json`, and the service worker precaches them for offline study.

### Curriculum and fields

`content/curriculum.json` holds `lessons`, `connections`, `threads`, and `botLinks`. A lesson with `"written": false` and `"file": null` still has a title and a one-line `focus`, which is what the map and library show until the file exists.

`content/fields.json` holds each field's `why`, `colour`, `icon`, and `goDeeper` links.

## Check locally

```bash
python3 -m http.server 8765
```

Open `http://127.0.0.1:8765/`. For the GitHub Pages path, serve the parent folder so the app is at `/polymath/`.

Scheduler checks:

```bash
node --test tests/fsrs.test.mjs tests/visuals.test.mjs
```

The interface stays light. It uses the system font (SF Pro on Apple devices, Segoe UI elsewhere) and does not follow a dark colour scheme. Sharper terms in a lesson sit in brackets, and the app draws the word inside in indigo so it stays readable.

Check the content files with:

```bash
python3 scripts/validate.py
```

The font files in `fonts/` (Fraunces and Source Sans 3, SIL Open Font License) are no longer used by the interface.

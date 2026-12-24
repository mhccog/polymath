#!/usr/bin/env python3
"""Check that content JSON parses and matches the Polymath lesson schema.

Confirms every lesson file, curriculum id, connection, thread and bot link
resolves, and that each written lesson stays inside the published shape:
3–5 ideas, 3–5 quiz questions, 5–8 cards.
"""

from __future__ import annotations

import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
LESSONS = ROOT / "content" / "lessons"
CURRICULUM = ROOT / "content" / "curriculum.json"
FIELDS = ROOT / "content" / "fields.json"

REQUIRED_LESSON = {
    "id",
    "day",
    "field",
    "title",
    "minutes",
    "hook",
    "ideas",
    "connects",
    "quiz",
    "cards",
    "sources",
    "deeper",
}
DEEPER_TYPES = {"book", "video", "podcast", "lecture"}
PICTURE_SRC = re.compile(r"^images/lessons/[a-z0-9._-]+\.(webp|svg|jpg|jpeg|png)$")


def check_picture(lesson_id: str, where: str, picture, errors: list[str]) -> None:
    if picture is None:
        return
    if not isinstance(picture, dict):
        errors.append(f"{lesson_id}: {where} picture is not an object")
        return
    src = picture.get("src")
    if not isinstance(src, str) or not PICTURE_SRC.match(src):
        errors.append(f"{lesson_id}: {where} picture src {src!r} is not a local images/lessons file")
        return
    if ".." in src or src.startswith("/"):
        errors.append(f"{lesson_id}: {where} picture src must stay inside images/lessons")
    path = ROOT / src
    if not path.is_file():
        errors.append(f"{lesson_id}: {where} picture file missing ({src})")
    elif path.stat().st_size > 220_000:
        errors.append(f"{lesson_id}: {where} picture {src} is {path.stat().st_size} bytes (keep under 220KB)")
    for key in ("alt", "caption", "credit"):
        if not isinstance(picture.get(key), str) or not picture.get(key).strip():
            errors.append(f"{lesson_id}: {where} picture missing {key}")
    url = picture.get("creditUrl")
    if url is not None and (
        not isinstance(url, str) or not url.startswith("https://")
    ):
        errors.append(f"{lesson_id}: {where} picture creditUrl must be an https URL")
    if src.endswith(".svg") and url:
        errors.append(f"{lesson_id}: {where} diagram should not claim an external creditUrl")
    if not src.endswith(".svg") and not url:
        errors.append(f"{lesson_id}: {where} photograph needs a creditUrl")


def load(path: Path):
    try:
        return json.loads(path.read_text(encoding="utf-8"))
    except json.JSONDecodeError as exc:
        raise SystemExit(f"{path}: invalid JSON ({exc})") from exc


def main() -> None:
    errors: list[str] = []
    curriculum = load(CURRICULUM)
    fields = load(FIELDS)
    lesson_ids = [item.get("id") for item in curriculum.get("lessons", [])]
    id_set = set(lesson_ids)
    if len(lesson_ids) != len(id_set):
        errors.append("curriculum has duplicate lesson ids")
    if curriculum.get("totalLessons") != len(lesson_ids):
        errors.append(
            f"totalLessons {curriculum.get('totalLessons')} != {len(lesson_ids)} lessons"
        )

    field_names = {item.get("name") for item in fields.get("fields", [])}
    meta_by_id = {
        item["id"]: item for item in curriculum.get("lessons", []) if item.get("id")
    }

    files = sorted(LESSONS.glob("*.json"))
    if len(files) != 30:
        errors.append(f"expected 30 lesson files, found {len(files)}")

    seen: set[str] = set()
    for path in files:
        data = load(path)
        missing = REQUIRED_LESSON - set(data)
        if missing:
            errors.append(f"{path.name}: missing {sorted(missing)}")
        lesson_id = data.get("id")
        if path.name != f"{lesson_id}.json":
            errors.append(f"{path.name}: filename does not match id {lesson_id}")
        if lesson_id in seen:
            errors.append(f"duplicate lesson file id {lesson_id}")
        seen.add(lesson_id)
        meta = meta_by_id.get(lesson_id)
        if not meta:
            errors.append(f"{lesson_id}: not in curriculum")
        else:
            if data.get("day") != meta.get("day"):
                errors.append(
                    f"{lesson_id}: day {data.get('day')} != curriculum {meta.get('day')}"
                )
            if data.get("field") != meta.get("field"):
                errors.append(
                    f"{lesson_id}: field {data.get('field')} != curriculum {meta.get('field')}"
                )
            expected_file = f"content/lessons/{path.name}"
            if meta.get("file") != expected_file:
                errors.append(f"{lesson_id}: curriculum file is {meta.get('file')}")
            if meta.get("written") is not True:
                errors.append(f"{lesson_id}: curriculum written flag is not true")
        if data.get("field") not in field_names:
            errors.append(f"{lesson_id}: unknown field {data.get('field')}")

        ideas = data.get("ideas") or []
        quiz = data.get("quiz") or []
        cards = data.get("cards") or []
        if not 3 <= len(ideas) <= 5:
            errors.append(f"{lesson_id}: {len(ideas)} ideas (need 3-5)")
        if not 3 <= len(quiz) <= 5:
            errors.append(f"{lesson_id}: {len(quiz)} quiz questions (need 3-5)")
        if not 5 <= len(cards) <= 8:
            errors.append(f"{lesson_id}: {len(cards)} cards (need 5-8)")
        if not isinstance(data.get("hook"), str) or not str(data.get("hook", "")).strip():
            errors.append(f"{lesson_id}: empty hook")
        check_picture(lesson_id, "lesson", data.get("picture"), errors)
        if not data.get("picture"):
            errors.append(f"{lesson_id}: missing lesson picture")
        for index, idea in enumerate(ideas):
            if not isinstance(idea, dict) or not idea.get("heading") or not idea.get("text"):
                errors.append(f"{lesson_id}: idea {index} missing heading or text")
            elif idea.get("picture") is not None:
                check_picture(lesson_id, f"idea {index}", idea.get("picture"), errors)
        for index, question in enumerate(quiz):
            if not isinstance(question, dict):
                errors.append(f"{lesson_id}: quiz {index} is not an object")
                continue
            options = question.get("options") or []
            answer = question.get("answer")
            if not question.get("q") or not question.get("explain"):
                errors.append(f"{lesson_id}: quiz {index} missing q or explain")
            if not isinstance(options, list) or len(options) < 2:
                errors.append(f"{lesson_id}: quiz {index} needs options")
            elif not isinstance(answer, int) or not 0 <= answer < len(options):
                errors.append(f"{lesson_id}: quiz {index} answer {answer} out of range")
        for index, card in enumerate(cards):
            if not isinstance(card, dict) or not card.get("front") or not card.get("back"):
                errors.append(f"{lesson_id}: card {index} missing front or back")
        for index, link in enumerate(data.get("connects") or []):
            target = link.get("lessonId") if isinstance(link, dict) else None
            if target not in id_set:
                errors.append(
                    f"{lesson_id}: connects[{index}] lessonId {target} does not resolve"
                )
            elif not link.get("why"):
                errors.append(f"{lesson_id}: connects[{index}] missing why")
        for index, source in enumerate(data.get("sources") or []):
            if not isinstance(source, dict) or not source.get("title") or not source.get("url"):
                errors.append(f"{lesson_id}: source {index} missing title or url")
        for index, item in enumerate(data.get("deeper") or []):
            if not isinstance(item, dict):
                errors.append(f"{lesson_id}: deeper[{index}] is not an object")
                continue
            if item.get("type") not in DEEPER_TYPES:
                errors.append(
                    f"{lesson_id}: deeper[{index}] type {item.get('type')!r} not allowed"
                )
            if not item.get("title") or not item.get("url"):
                errors.append(f"{lesson_id}: deeper[{index}] missing title or url")

    for meta in curriculum.get("lessons", []):
        if meta.get("written"):
            file = meta.get("file")
            if not file or not (ROOT / file).is_file():
                errors.append(f"{meta.get('id')}: written but file missing ({file})")
        for target in meta.get("connects") or []:
            if target not in id_set:
                errors.append(f"{meta.get('id')}: curriculum connects to unknown {target}")

    for edge in curriculum.get("connections") or []:
        for key in ("from", "to"):
            if edge.get(key) not in id_set:
                errors.append(f"connection {key} {edge.get(key)} does not resolve")
        if not edge.get("why"):
            errors.append(f"connection {edge.get('from')} -> {edge.get('to')} missing why")

    for thread in curriculum.get("threads") or []:
        for target in thread.get("lessonIds") or []:
            if target not in id_set:
                errors.append(f"thread {thread.get('name')}: unknown lesson {target}")

    for bot, links in (curriculum.get("botLinks") or {}).items():
        for link in links:
            if link.get("lessonId") not in id_set:
                errors.append(f"bot {bot}: unknown lesson {link.get('lessonId')}")

    if errors:
        print("\n".join(errors))
        raise SystemExit(f"{len(errors)} validation error(s)")
    print(
        f"ok: {len(files)} lessons, {len(lesson_ids)} curriculum ids, "
        f"{len(curriculum.get('connections') or [])} connections"
    )


if __name__ == "__main__":
    main()

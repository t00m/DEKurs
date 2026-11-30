"""Produce the JSON bundles the app downloads (see docs/CONTENT_FORMAT.md §6)."""

from __future__ import annotations

import hashlib
import json
import shutil
from pathlib import Path
from typing import Any

from . import SCHEMA_VERSION
from .loader import LoadedItem
from .models import Course, Noun, Word
from .validate import CheckResult, _references


class OutputDirError(Exception):
    pass


def item_json(item: Any) -> dict[str, Any]:
    data = item.model_dump(mode="json", exclude_none=True, exclude_defaults=False)
    data["headword"] = item.headword
    if isinstance(item, Noun):
        data["article"] = item.article
    return data


def index_entry(item_id: str, item: Any, units: list[str]) -> dict[str, Any]:
    """One line of index.json: enough for the app's dictionary (Words) without the unit bundles."""
    entry: dict[str, Any] = {
        "id": item_id,
        "type": item.type,
        "headword": item.headword,
        "level": item.level,
        "units": units,
    }
    if isinstance(item, Noun):
        entry["article"] = item.article
        if item.plural:
            entry["plural"] = item.plural
    if isinstance(item, Word):
        entry["pos"] = item.pos
    translations = getattr(item, "translations", None)
    if item.type in ("noun", "verb", "word") and translations:
        entry["translations"] = dict(translations)
    title = getattr(item, "title", None)
    if item.type in ("grammar", "text", "media") and title:
        entry["title"] = dict(title)
    return entry


def _closure(start: list[str], by_id: dict[str, LoadedItem]) -> list[str]:
    """Lesson items plus everything they reference (glossary, related, …)."""
    seen: list[str] = []
    stack = list(reversed(start))
    while stack:
        item_id = stack.pop()
        if item_id in seen or item_id not in by_id:
            continue
        seen.append(item_id)
        stack.extend(reversed(_references(by_id[item_id].item)))
    return seen


def _dump(data: Any) -> bytes:
    return (json.dumps(data, ensure_ascii=False, indent=2) + "\n").encode("utf-8")


def _sha(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def _prepare_out(out_dir: Path) -> None:
    if out_dir.exists():
        if any(out_dir.iterdir()) and not (out_dir / "manifest.json").exists():
            raise OutputDirError(f"{out_dir} is not empty and is not a previous build; refusing to overwrite it")
        shutil.rmtree(out_dir)
    out_dir.mkdir(parents=True)


def build(course: Course, result: CheckResult, content_dir: Path, out_dir: Path) -> dict[str, Any]:
    by_id = result.by_id
    _prepare_out(out_dir)
    (out_dir / "units").mkdir()

    units_meta = []
    item_units: dict[str, list[str]] = {}
    for level_id, units in result.levels.items():
        for unit_file in units:
            unit = unit_file.as_unit()
            lesson_items = [i for lesson in unit.lessons for i in lesson.items]
            ids = _closure(lesson_items, by_id)
            for item_id in ids:
                item_units.setdefault(item_id, []).append(unit.id)
            bundle = {
                "schema_version": SCHEMA_VERSION,
                "level": level_id,
                "unit": unit.model_dump(mode="json"),
                "items": {i: item_json(by_id[i].item) for i in ids},
            }
            data = _dump(bundle)
            rel = f"units/{unit.id}.json"
            (out_dir / rel).write_bytes(data)
            units_meta.append({
                "id": unit.id,
                "level": level_id,
                "title": unit.title,
                "file": rel,
                "sha256": _sha(data),
                "size": len(data),
                "items": len(ids),
            })

    index = [index_entry(item_id, entry.item, item_units.get(item_id, [])) for item_id, entry in sorted(by_id.items())]
    index_data = _dump(index)
    (out_dir / "index.json").write_bytes(index_data)

    media_meta = []
    media_src = content_dir / "media"
    if media_src.is_dir():
        for src in sorted(p for p in media_src.rglob("*") if p.is_file() and not p.name.startswith(".")):
            rel = src.relative_to(content_dir).as_posix()
            dst = out_dir / rel
            dst.parent.mkdir(parents=True, exist_ok=True)
            shutil.copyfile(src, dst)
            data = src.read_bytes()
            media_meta.append({"path": rel, "sha256": _sha(data), "size": len(data)})

    version_src = "".join(u["sha256"] for u in units_meta) + _sha(index_data) + "".join(m["sha256"] for m in media_meta)
    manifest = {
        "schema_version": SCHEMA_VERSION,
        "content_version": _sha(version_src.encode())[:16],
        "course": {
            "id": course.id,
            "title": course.title,
            "source_locale": course.source_locale,
            "helper_locales": course.helper_locales,
            "levels": [{"id": lv, "units": [u.id for u in result.levels[lv]]} for lv in course.levels],
        },
        "index": {"file": "index.json", "sha256": _sha(index_data), "size": len(index_data)},
        "units": units_meta,
        "media": media_meta,
    }
    (out_dir / "manifest.json").write_bytes(_dump(manifest))
    return manifest

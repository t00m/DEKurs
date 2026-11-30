"""Cross-file checks: units, unique IDs (with merging of agreeing duplicates),
references, media files, missing translations."""

from __future__ import annotations

from dataclasses import dataclass, field
from pathlib import Path

from .diagnostics import Diagnostics
from .glossary import check_glossaries
from .loader import LoadedItem, LoadedUnit
from .merge import MergeConflict, merge_items
from .models import Course, Exercise, Grammar, Text, UnitFile
from .privacy import OPT_OUT_TAG, find_personal_data

MEDIA_FIELDS = ("audio", "image")
TRANSLATED_TYPES = {"noun", "verb", "word", "text"}


@dataclass
class CheckResult:
    by_id: dict[str, LoadedItem]
    # level id → units in course order
    levels: dict[str, list[UnitFile]]
    # item id → files that defined it, for items combined from several definitions
    merged: dict[str, list[str]] = field(default_factory=dict)


def check(
    course: Course,
    units: list[LoadedUnit],
    loaded: list[LoadedItem],
    content_dir: Path,
    diag: Diagnostics,
) -> CheckResult:
    by_id, merged = _index_items(loaded, diag)
    levels = _order_units(course, units, diag)
    _check_lessons(units, by_id, diag)
    check_glossaries(units, by_id, diag)

    helper = course.helper_locales[0] if course.helper_locales else "en"
    for entry in by_id.values():
        item = entry.item
        for ref in _references(item):
            if ref not in by_id:
                diag.error(entry.file, f"{item.id}: unknown item {ref!r}")
        for media_field in MEDIA_FIELDS:
            path = getattr(item, media_field, None)
            if path and not (content_dir / path).is_file():
                diag.error(entry.file, f"{item.id}: {media_field} file not found: {path}")
        for finding in find_personal_data(item.model_dump(mode="json")):
            diag.error(entry.file, f"{item.id}: {finding} — the repository is public: anonymise it "
                       f"(or tag the item '{OPT_OUT_TAG}' if the value is clearly invented)")
        if item.type in TRANSLATED_TYPES and helper not in item.translations:
            diag.warning(entry.file, f"{item.id}: no '{helper}' translation")
    return CheckResult(by_id=by_id, levels=levels, merged=merged)


def _index_items(loaded: list[LoadedItem], diag: Diagnostics) -> tuple[dict[str, LoadedItem], dict[str, list[str]]]:
    groups: dict[str, list[LoadedItem]] = {}
    for entry in loaded:
        expected_prefix = f"{entry.item.type}."
        if not entry.item.id.startswith(expected_prefix):
            diag.error(entry.file, f"id {entry.item.id!r} must start with {expected_prefix!r}")
            continue
        groups.setdefault(entry.item.id, []).append(entry)

    by_id: dict[str, LoadedItem] = {}
    merged: dict[str, list[str]] = {}
    for item_id, entries in groups.items():
        if len(entries) == 1:
            by_id[item_id] = entries[0]
            continue
        files = [diag._rel(e.file) for e in entries]
        try:
            combined = merge_items(entries)
        except MergeConflict as exc:
            diag.error(entries[1].file, f"{item_id} is also defined in {', '.join(files)} and cannot be combined: {exc}")
            continue
        first = min(entries, key=lambda e: str(e.file))
        by_id[item_id] = LoadedItem(combined, first.file)
        merged[item_id] = sorted(files)
    return by_id, merged


def _order_units(course: Course, units: list[LoadedUnit], diag: Diagnostics) -> dict[str, list[UnitFile]]:
    levels: dict[str, list[UnitFile]] = {level: [] for level in course.levels}
    seen: dict[str, Path] = {}
    for entry in units:
        unit = entry.unit
        if unit.id in seen:
            diag.error(entry.file, f"duplicate unit id {unit.id!r} (also in {diag._rel(seen[unit.id])})")
            continue
        seen[unit.id] = entry.file
        if unit.level not in levels:
            diag.error(entry.file, f"{unit.id}: level {unit.level} is not listed in course.yaml 'levels'")
            continue
        levels[unit.level].append(unit)
    for level_units in levels.values():
        level_units.sort(key=lambda u: (u.order, u.id))
    return levels


def _check_lessons(units: list[LoadedUnit], by_id: dict[str, LoadedItem], diag: Diagnostics) -> None:
    seen_lessons: dict[str, str] = {}
    used: set[str] = set()
    for entry in units:
        for lesson in entry.unit.lessons:
            if lesson.id in seen_lessons:
                diag.error(entry.file, f"duplicate lesson id {lesson.id!r} (also in unit {seen_lessons[lesson.id]!r})")
            seen_lessons[lesson.id] = entry.unit.id
            for item_id in lesson.items:
                if item_id not in by_id:
                    diag.error(entry.file, f"lesson {lesson.id!r} uses unknown item {item_id!r}")
                used.add(item_id)
    referenced = {ref for e in by_id.values() for ref in _references(e.item)}
    for item_id, entry in by_id.items():
        if item_id not in used and item_id not in referenced:
            diag.warning(entry.file, f"{item_id}: not used by any lesson")


def _references(item) -> list[str]:
    if isinstance(item, Text):
        return list(item.glossary)
    if isinstance(item, Exercise):
        return list(item.items)
    if isinstance(item, Grammar):
        return list(item.related)
    return []

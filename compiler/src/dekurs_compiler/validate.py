"""Cross-file checks: unique IDs, references, media files, missing translations."""

from __future__ import annotations

from pathlib import Path

from .diagnostics import Diagnostics
from .loader import LoadedItem
from .models import Course, Exercise, Grammar, Text

MEDIA_FIELDS = ("audio", "image")
TRANSLATED_TYPES = {"noun", "verb", "word", "text"}


def check(
    course: Course,
    loaded: list[LoadedItem],
    content_dir: Path,
    diag: Diagnostics,
) -> dict[str, LoadedItem]:
    """Run all cross-file checks and return the items indexed by ID."""
    by_id: dict[str, LoadedItem] = {}
    for entry in loaded:
        prev = by_id.get(entry.item.id)
        if prev is not None:
            diag.error(entry.file, f"duplicate id {entry.item.id!r} (first defined in {diag._rel(prev.file)})")
            continue
        expected_prefix = f"{entry.item.type}."
        if not entry.item.id.startswith(expected_prefix):
            diag.error(entry.file, f"id {entry.item.id!r} must start with {expected_prefix!r}")
        by_id[entry.item.id] = entry

    course_file = content_dir / "course.yaml"
    _check_course(course, by_id, course_file, diag)

    helper = course.helper_locales[0] if course.helper_locales else "en"
    for entry in by_id.values():
        item = entry.item
        _check_refs(entry, by_id, diag)
        for field in MEDIA_FIELDS:
            path = getattr(item, field, None)
            if path and not (content_dir / path).is_file():
                diag.error(entry.file, f"{item.id}: {field} file not found: {path}")
        if item.type in TRANSLATED_TYPES and helper not in item.translations:
            diag.warning(entry.file, f"{item.id}: no '{helper}' translation")
    return by_id


def _check_course(course: Course, by_id: dict[str, LoadedItem], file: Path, diag: Diagnostics) -> None:
    seen_units: set[str] = set()
    seen_lessons: set[str] = set()
    used: set[str] = set()
    for level in course.levels:
        for unit in level.units:
            if unit.id in seen_units:
                diag.error(file, f"duplicate unit id {unit.id!r}")
            seen_units.add(unit.id)
            for lesson in unit.lessons:
                if lesson.id in seen_lessons:
                    diag.error(file, f"duplicate lesson id {lesson.id!r}")
                seen_lessons.add(lesson.id)
                for item_id in lesson.items:
                    if item_id not in by_id:
                        diag.error(file, f"lesson {lesson.id!r} uses unknown item {item_id!r}")
                    used.add(item_id)
    for item_id, entry in by_id.items():
        if item_id not in used and not _referenced_elsewhere(item_id, by_id):
            diag.warning(entry.file, f"{item_id}: not used by any lesson")


def _references(item) -> list[str]:
    if isinstance(item, Text):
        return list(item.glossary)
    if isinstance(item, Exercise):
        return list(item.items)
    if isinstance(item, Grammar):
        return list(item.related)
    return []


def _referenced_elsewhere(item_id: str, by_id: dict[str, LoadedItem]) -> bool:
    return any(item_id in _references(e.item) for e in by_id.values())


def _check_refs(entry: LoadedItem, by_id: dict[str, LoadedItem], diag: Diagnostics) -> None:
    for ref in _references(entry.item):
        if ref not in by_id:
            diag.error(entry.file, f"{entry.item.id}: unknown item {ref!r}")

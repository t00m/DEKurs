"""Combine duplicate definitions of the same vocabulary item.

Several units are written in parallel, and each defines the words it needs.
When two units define the same ID (e.g. ``verb.duerfen``) the definitions are
combined, provided they agree on the grammar. Real contradictions (another
gender, plural or verb form) remain errors.

Rules:
- Only vocabulary (noun, verb, word) is combined; grammar, texts, media and
  exercises belong to one unit, so a duplicate ID there is an error.
- Grammatical fields (``IDENTITY``) must be equal. Optional tables
  (declension, comparison) and ``governs`` must be equal when both define them.
- Translations: per locale, different wordings are joined with "; "
  (unless one already contains the other).
- Notes: distinct notes are joined with a blank line.
- Examples: union, by German sentence. Tags: union. Level: the lowest.
- audio/image: must be equal when both define them.
- The earliest definition wins the order of merged text: lowest level first,
  then file path, so the result does not depend on which branch merged first.
"""

from __future__ import annotations

from typing import Any

from .loader import LoadedItem

LEVELS = ["A1", "A2", "B1", "B2", "C1", "C2"]

IDENTITY: dict[str, tuple[str, ...]] = {
    "noun": ("lemma", "gender", "plural"),
    "verb": ("infinitive", "separable_prefix", "auxiliary", "partizip2", "praeteritum", "present", "reflexive"),
    "word": ("pos", "lemma"),
}
# Must agree when both definitions give them.
OPTIONAL_EQUAL = ("declension", "comparison", "governs", "audio", "image")
MERGEABLE_TYPES = set(IDENTITY)


class MergeConflict(Exception):
    pass


def _rank(entry: LoadedItem) -> tuple[int, str]:
    level = entry.item.level
    return (LEVELS.index(level) if level in LEVELS else len(LEVELS), str(entry.file))


def _dump(value: Any) -> Any:
    return value.model_dump() if hasattr(value, "model_dump") else value


def _join_text(values: list[str], sep: str) -> str:
    out: list[str] = []
    for v in values:
        if any(v in kept for kept in out):
            continue
        out = [kept for kept in out if kept not in v]  # a longer variant replaces a shorter one
        out.append(v)
    return sep.join(out)


def merge_items(entries: list[LoadedItem]) -> Any:
    """Combine 2+ definitions of one ID. Raises MergeConflict with a readable reason."""
    entries = sorted(entries, key=_rank)
    first = entries[0].item
    kind = first.type
    if any(e.item.type != kind for e in entries):
        raise MergeConflict("defined with different types: " + ", ".join(sorted({e.item.type for e in entries})))
    if kind not in MERGEABLE_TYPES:
        raise MergeConflict(f"a {kind} belongs to one unit; give the second one its own id")

    for field in IDENTITY[kind]:
        values = {repr(_dump(getattr(e.item, field))) for e in entries}
        if len(values) > 1:
            shown = " vs ".join(repr(_dump(getattr(e.item, field))) for e in entries)
            raise MergeConflict(f"'{field}' differs: {shown}")
    for field in OPTIONAL_EQUAL:
        given = [_dump(getattr(e.item, field, None)) for e in entries]
        given = [g for g in given if g is not None]
        if len({repr(g) for g in given}) > 1:
            raise MergeConflict(f"'{field}' differs between definitions")

    update: dict[str, Any] = {}
    update["level"] = next((e.item.level for e in entries if e.item.level), None)
    update["tags"] = sorted({t for e in entries for t in e.item.tags})

    locales: dict[str, list[str]] = {}
    for e in entries:
        for loc, text in e.item.translations.items():
            locales.setdefault(loc, []).append(text)
    update["translations"] = {loc: _join_text(texts, "; ") for loc, texts in locales.items()}

    notes = [e.item.notes for e in entries if e.item.notes]
    update["notes"] = _join_text(notes, "\n\n") if notes else None

    seen: set[str] = set()
    examples = []
    for e in entries:
        for ex in e.item.examples:
            if ex.de not in seen:
                seen.add(ex.de)
                examples.append(ex)
    update["examples"] = examples

    for field in OPTIONAL_EQUAL:
        if getattr(first, field, None) is None:
            value = next((getattr(e.item, field) for e in entries if getattr(e.item, field, None) is not None), None)
            if value is not None:
                update[field] = value
    if kind == "verb":
        update["irregular"] = any(e.item.irregular for e in entries)

    return first.model_copy(update=update)

"""Read content files (course.yaml, *.md with front matter, *.yaml item lists)."""

from __future__ import annotations

import unicodedata
from dataclasses import dataclass
from pathlib import Path
from typing import Any

import yaml
from pydantic import TypeAdapter, ValidationError

from .diagnostics import Diagnostics
from .models import Course, Item

ITEM_ADAPTER: TypeAdapter = TypeAdapter(Item)
SKIP_NAMES = {"course.yaml", "readme.md"}
BODY_FIELD = {"text": "body", "grammar": "body"}


@dataclass
class LoadedItem:
    item: Any  # one of the models in models.Item
    file: Path


def nfc(value: Any) -> Any:
    """Recursively normalise every string to Unicode NFC."""
    if isinstance(value, str):
        return unicodedata.normalize("NFC", value)
    if isinstance(value, list):
        return [nfc(v) for v in value]
    if isinstance(value, dict):
        return {nfc(k): nfc(v) for k, v in value.items()}
    return value


def _yaml_load(text: str, file: Path, diag: Diagnostics) -> Any:
    try:
        return yaml.safe_load(text)
    except yaml.YAMLError as exc:
        mark = getattr(exc, "problem_mark", None)
        where = f" (line {mark.line + 1}, column {mark.column + 1})" if mark else ""
        diag.error(file, f"invalid YAML{where}: {getattr(exc, 'problem', exc)}")
        return None


def _format_validation(exc: ValidationError) -> list[str]:
    messages = []
    for err in exc.errors():
        loc = ".".join(str(p) for p in err["loc"])
        msg = err["msg"].removeprefix("Value error, ")
        messages.append(f"{loc}: {msg}" if loc else msg)
    return messages


def split_front_matter(text: str) -> tuple[str, str] | None:
    """Return (front matter, body) of a Markdown file, or None if it has none."""
    lines = text.splitlines(keepends=True)
    if not lines or lines[0].strip() != "---":
        return None
    for i in range(1, len(lines)):
        if lines[i].strip() == "---":
            return "".join(lines[1:i]), "".join(lines[i + 1 :]).strip("\n")
    return None


def _skip(path: Path, content_dir: Path) -> bool:
    rel = path.relative_to(content_dir)
    if rel.parts[0] == "media":
        return True
    if any(part.startswith((".", "_")) for part in rel.parts):
        return True
    name = path.name.lower()
    return name in SKIP_NAMES or name.startswith("license")


def _validate_item(raw: Any, file: Path, diag: Diagnostics) -> Any | None:
    if not isinstance(raw, dict):
        diag.error(file, "an item must be a mapping (key: value pairs)")
        return None
    label = raw.get("id", "<no id>")
    if "type" not in raw:
        diag.error(file, f"{label}: missing 'type'")
        return None
    try:
        return ITEM_ADAPTER.validate_python(nfc(raw))
    except ValidationError as exc:
        for msg in _format_validation(exc):
            # drop the discriminator prefix pydantic adds (e.g. "noun.lemma")
            for prefix in (f"{raw['type']}.", f"{raw['type']}: "):
                if msg.startswith(prefix):
                    msg = msg[len(prefix):]
            diag.error(file, f"{label}: {msg}")
        return None


def load_items(content_dir: Path, diag: Diagnostics) -> list[LoadedItem]:
    loaded: list[LoadedItem] = []
    files = sorted(
        p for p in content_dir.rglob("*")
        if p.is_file() and p.suffix.lower() in {".md", ".yaml", ".yml"} and not _skip(p, content_dir)
    )
    for file in files:
        text = file.read_text(encoding="utf-8")
        if file.suffix.lower() == ".md":
            parts = split_front_matter(text)
            if parts is None:
                diag.error(file, "Markdown item needs YAML front matter between '---' lines")
                continue
            raw = _yaml_load(parts[0], file, diag)
            if raw is None:
                continue
            if isinstance(raw, dict) and parts[1]:
                field = BODY_FIELD.get(str(raw.get("type")), "notes")
                if field in raw:
                    diag.error(file, f"'{field}' is given both in front matter and as the Markdown body")
                    continue
                raw[field] = parts[1]
            raws = [raw]
        else:
            raw = _yaml_load(text, file, diag)
            if raw is None:
                continue
            raws = raw if isinstance(raw, list) else [raw]
        for entry in raws:
            item = _validate_item(entry, file, diag)
            if item is not None:
                loaded.append(LoadedItem(item, file))
    return loaded


def load_course(content_dir: Path, diag: Diagnostics) -> Course | None:
    file = content_dir / "course.yaml"
    if not file.exists():
        diag.error(file, "course.yaml not found")
        return None
    raw = _yaml_load(file.read_text(encoding="utf-8"), file, diag)
    if raw is None:
        return None
    try:
        return Course.model_validate(nfc(raw))
    except ValidationError as exc:
        for msg in _format_validation(exc):
            diag.error(file, msg)
        return None

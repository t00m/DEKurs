"""Command line:

  dekurs-compile [--content DIR] [--out DIR] [--check] [--online] [--strict]
  dekurs-compile --lookup TEXT     find existing items before adding new ones
"""

from __future__ import annotations

import argparse
import sys
import unicodedata
from pathlib import Path

from .build import OutputDirError, build
from .diagnostics import Diagnostics
from .loader import load_course, load_items, load_units
from .models import Media
from .oembed import fetch_meta
from .validate import CheckResult, check

LOOKUP_TYPES = {"noun", "verb", "word", "grammar"}


def compile_content(content_dir: Path, diag: Diagnostics, online: bool = False):
    """Load and check everything. Returns (course, CheckResult) or (None, None)."""
    course = load_course(content_dir, diag)
    units = load_units(content_dir, diag)
    loaded = load_items(content_dir, diag)
    if course is None:
        return None, None
    result = check(course, units, loaded, content_dir, diag)
    if online:
        for entry in result.by_id.values():
            item = entry.item
            if isinstance(item, Media):
                try:
                    item.meta = fetch_meta(item.provider, item.url)
                except Exception as exc:  # network problems must not break the build
                    diag.warning(entry.file, f"{item.id}: could not fetch metadata: {exc}")
    return course, result


def _fold(text: str) -> str:
    """Case- and accent-insensitive form: 'Dürfen' → 'durfen', 'Straße' → 'strasse'."""
    text = text.casefold().replace("ß", "ss")
    return "".join(c for c in unicodedata.normalize("NFD", text) if not unicodedata.combining(c))


def lookup(result: CheckResult, query: str, root: Path) -> list[str]:
    """Vocabulary and grammar items whose id, headword or translation contains the query."""
    q = _fold(query)
    q_ascii = q.replace("ae", "a").replace("oe", "o").replace("ue", "u")  # 'duerfen' finds 'dürfen'
    lines = []
    for item_id, entry in sorted(result.by_id.items()):
        item = entry.item
        if item.type not in LOOKUP_TYPES:
            continue
        hay = [item_id, item.headword, *getattr(item, "translations", {}).values()]
        folded = [_fold(h) for h in hay]
        if any(q in h or q_ascii in h.replace("ae", "a").replace("oe", "o").replace("ue", "u") for h in folded):
            en = getattr(item, "translations", {}).get("en", "")
            rel = entry.file.relative_to(root) if entry.file.is_relative_to(root) else entry.file
            lines.append(f"{item_id:40} {item.headword:30} {en:30} {item.level or '':3} {rel}")
    return lines


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(prog="dekurs-compile", description=__doc__,
                                     formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--content", type=Path, default=Path("content"), help="content directory (default: content)")
    parser.add_argument("--out", type=Path, default=Path("dist"), help="output directory (default: dist)")
    parser.add_argument("--check", action="store_true", help="only validate, write nothing")
    parser.add_argument("--online", action="store_true", help="fetch metadata for external media (oEmbed)")
    parser.add_argument("--strict", action="store_true", help="treat warnings as errors")
    parser.add_argument("--lookup", metavar="TEXT", help="list existing words and grammar topics matching TEXT (id, German or English)")
    parser.add_argument("--verbose", action="store_true", help="list items combined from several definitions")
    args = parser.parse_args(argv)

    content_dir = args.content.resolve()
    diag = Diagnostics(root=content_dir.parent)
    course, result = compile_content(content_dir, diag, online=args.online)

    if args.lookup is not None:
        if result is None:
            for d in diag.errors:
                print(d, file=sys.stderr)
            return 1
        lines = lookup(result, args.lookup, content_dir.parent)
        print("\n".join(lines) if lines else f"No item matches {args.lookup!r}.")
        return 0

    for d in diag.items:
        print(d, file=sys.stderr)
    if result is not None and result.merged:
        print(f"{len(result.merged)} item(s) combined from several definitions", file=sys.stderr)
        if args.verbose:
            for item_id, files in sorted(result.merged.items()):
                print(f"  {item_id}: {', '.join(files)}", file=sys.stderr)
    failed = bool(diag.errors) or (args.strict and bool(diag.warnings))
    print(f"{len(diag.errors)} error(s), {len(diag.warnings)} warning(s)", file=sys.stderr)
    if failed or course is None or result is None:
        return 1
    if args.check:
        print(f"OK: {len(result.by_id)} items", file=sys.stderr)
        return 0
    try:
        manifest = build(course, result, content_dir, args.out)
    except OutputDirError as exc:
        print(f"error: {exc}", file=sys.stderr)
        return 1
    print(
        f"Built {len(result.by_id)} items in {len(manifest['units'])} unit(s), "
        f"{len(manifest['media'])} media file(s) → {args.out} (version {manifest['content_version']})",
        file=sys.stderr,
    )
    return 0


if __name__ == "__main__":
    sys.exit(main())

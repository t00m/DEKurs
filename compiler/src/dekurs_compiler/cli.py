"""Command line: dekurs-compile [--content DIR] [--out DIR] [--check] [--online] [--strict]"""

from __future__ import annotations

import argparse
import sys
from pathlib import Path

from .build import OutputDirError, build
from .diagnostics import Diagnostics
from .loader import load_course, load_items
from .models import Media
from .oembed import fetch_meta
from .validate import check


def compile_content(content_dir: Path, diag: Diagnostics, online: bool = False):
    """Load and check everything. Returns (course, items by id) or (None, None)."""
    course = load_course(content_dir, diag)
    loaded = load_items(content_dir, diag)
    if course is None:
        return None, None
    by_id = check(course, loaded, content_dir, diag)
    if online:
        for entry in by_id.values():
            item = entry.item
            if isinstance(item, Media):
                try:
                    item.meta = fetch_meta(item.provider, item.url)
                except Exception as exc:  # network problems must not break the build
                    diag.warning(entry.file, f"{item.id}: could not fetch metadata: {exc}")
    return course, by_id


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(prog="dekurs-compile", description=__doc__)
    parser.add_argument("--content", type=Path, default=Path("content"), help="content directory (default: content)")
    parser.add_argument("--out", type=Path, default=Path("dist"), help="output directory (default: dist)")
    parser.add_argument("--check", action="store_true", help="only validate, write nothing")
    parser.add_argument("--online", action="store_true", help="fetch metadata for external media (oEmbed)")
    parser.add_argument("--strict", action="store_true", help="treat warnings as errors")
    args = parser.parse_args(argv)

    content_dir = args.content.resolve()
    diag = Diagnostics(root=content_dir.parent)
    course, by_id = compile_content(content_dir, diag, online=args.online)

    for d in diag.items:
        print(d, file=sys.stderr)
    failed = bool(diag.errors) or (args.strict and bool(diag.warnings))
    print(f"{len(diag.errors)} error(s), {len(diag.warnings)} warning(s)", file=sys.stderr)
    if failed or course is None:
        return 1
    if args.check:
        print(f"OK: {len(by_id)} items", file=sys.stderr)
        return 0
    try:
        manifest = build(course, by_id, content_dir, args.out)
    except OutputDirError as exc:
        print(f"error: {exc}", file=sys.stderr)
        return 1
    print(
        f"Built {len(by_id)} items in {len(manifest['units'])} unit(s), "
        f"{len(manifest['media'])} media file(s) → {args.out} (version {manifest['content_version']})",
        file=sys.stderr,
    )
    return 0


if __name__ == "__main__":
    sys.exit(main())

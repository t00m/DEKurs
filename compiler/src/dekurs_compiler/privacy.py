"""Safety net for a public repository: refuse content that looks like real
contact or bank data (email addresses, phone numbers, IBANs).

This does not replace anonymisation by the author (names, clubs, schools,
places — see AGENTS.md "Privacy"); it catches the patterns a machine can
recognise reliably. Course content that needs an obviously fictional
example (e.g. an A1 dialogue about phone numbers) can tag the item with
``fictional-contact-data``; use clearly invented values then
(e.g. ``max.mustermann@example.com``, ``0123 456789``).
"""

from __future__ import annotations

import re
from typing import Any, Iterator

OPT_OUT_TAG = "fictional-contact-data"

EMAIL = re.compile(r"[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,}")
# +49 171 1234567, 0171/1234567, 030-12345678, (030) 1234567 … at least 8 digits in total
PHONE = re.compile(r"(?<![\w.,])(?:\+\d{1,3}|\(?0\d{1,5}\)?)(?:[ /-]?\d){6,}")
# DE89 3704 0044 0532 0130 00 and similar (country code + 2 check digits + 11–30 characters)
IBAN = re.compile(r"\b[A-Z]{2}\d{2}(?:[ ]?[A-Z0-9]{4}){2,7}(?:[ ]?[A-Z0-9]{1,3})?\b")


def _strings(value: Any, path: str = "") -> Iterator[tuple[str, str]]:
    if isinstance(value, str):
        yield path, value
    elif isinstance(value, dict):
        for k, v in value.items():
            yield from _strings(v, f"{path}.{k}" if path else str(k))
    elif isinstance(value, list):
        for i, v in enumerate(value):
            yield from _strings(v, f"{path}[{i}]")


def find_personal_data(data: dict[str, Any]) -> list[str]:
    """Human-readable findings for one item (as dumped by pydantic)."""
    if OPT_OUT_TAG in (data.get("tags") or []):
        return []
    findings = []
    for path, text in _strings(data):
        if path in ("url", "id") or path.startswith("meta"):
            continue  # links of media items and ids are not personal data
        for label, pattern in (("email address", EMAIL), ("IBAN", IBAN)):
            for m in pattern.finditer(text):
                findings.append(f"{path}: looks like an {label}: {m.group(0)!r}")
        for m in PHONE.finditer(text):
            if sum(c.isdigit() for c in m.group(0)) >= 8:
                findings.append(f"{path}: looks like a phone number: {m.group(0)!r}")
    return findings

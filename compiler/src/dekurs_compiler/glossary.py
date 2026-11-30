"""Check that a text's glossary matches the text.

Two directions, both warnings:
  * a glossary word (noun, verb, word) that appears nowhere in the German text
    (title, body, questions and answers);
  * a word of the same unit that appears in the body (where words are tappable)
    but is not in its glossary.

Forms come only from the data, exactly as the app's tap-to-gloss finds them
(app/src/lib/reading/gloss.ts): noun lemma, plural and declension forms; verb
infinitive, present forms, Präteritum and Partizip II (for separable verbs the
conjugated part); word lemma, multi-word phrases as a whole. Grammar topics in
a glossary are not checked.
"""

from __future__ import annotations

import re
from pathlib import Path

from .diagnostics import Diagnostics
from .loader import LoadedItem, LoadedUnit
from .models import Noun, Text, Verb, Word

ARTICLES = {"der", "die", "das", "den", "dem", "des", "ein", "eine", "einen", "einem", "einer", "eines"}
MAX_PHRASE = 6
WORD_RE = re.compile(r"[^\W_]+(?:[-'’][^\W_]+)*")
# sentence ends, line breaks and speaker labels ("**Kind:**") start a new sentence
SENTENCE_RE = re.compile(r"[.!?;:\n]+")
VOCAB = (Noun, Verb, Word)


def words(text: str) -> list[str]:
    return WORD_RE.findall(text)


def sentences(text: str) -> list[list[str]]:
    return [toks for part in SENTENCE_RE.split(text) if (toks := words(part))]


def _strip_article(form: str) -> str:
    toks = form.split()
    return " ".join(toks[1:]) if len(toks) > 1 and toks[0].lower() in ARTICLES else form


def _gap_parts(lemma: str) -> list[str]:
    """A phrase with gaps ("Das macht … Euro.") split at the gaps."""
    return [p for p in re.split(r"…|\.\.\.", lemma) if words(p)]


def _used(item, sentences_lower: list[list[str]]) -> bool:
    """Is the item in the text: any form, or (phrases with gaps) all parts in order in one sentence?"""
    for form in forms_of(item):
        if any(_contains(s, form) for s in sentences_lower):
            return True
    if isinstance(item, Word):
        parts = [[t.lower() for t in words(p)] for p in _gap_parts(item.lemma)]
        if len(parts) > 1:
            for sent in sentences_lower:
                pos = 0
                for part in parts:
                    found = next((i for i in range(pos, len(sent) - len(part) + 1) if sent[i:i + len(part)] == part), None)
                    if found is None:
                        break
                    pos = found + len(part)
                else:
                    return True
    return False


def forms_of(item) -> list[str]:
    out: list[str] = []
    if isinstance(item, Noun):
        out.append(item.lemma)
        if item.plural:
            out.append(item.plural)
        if item.declension:
            for case in item.declension.model_dump().values():
                out += [_strip_article(f) for f in (case["sg"], case["pl"]) if f]
    elif isinstance(item, Verb):
        def first(f: str) -> str:
            return f.split()[0] if item.separable_prefix else f
        out += [item.infinitive, item.partizip2, first(item.praeteritum)]
        out += [first(f) for f in item.present.model_dump().values()]
    elif isinstance(item, Word):
        parts = _gap_parts(item.lemma)
        out.append(" ".join(parts))
        toks = words(parts[0])
        if len(parts) > 1 and len(toks) >= 2:  # "Das macht … Euro." also as "Das macht"
            out.append(parts[0])
        if len(parts) == 1 and len(toks) == 2 and toks[0].lower() in ARTICLES:  # "die Kosten" also as "Kosten"
            out.append(toks[1])
    return [" ".join(words(f)) for f in out if words(f)]


class FormIndex:
    """Form → item ids, exact case first, then lower case; `preferred` ids win ties."""

    def __init__(self, items: list, preferred: set[str]):
        rank = {"word": 0, "noun": 1, "verb": 2}
        self.exact: dict[str, list[str]] = {}
        self.lower: dict[str, list[str]] = {}
        self.longest = 1
        self.items = {i.id: i for i in items}
        ordered = sorted(items, key=lambda i: (i.id not in preferred, rank[i.type]))
        for item in ordered:
            for form in forms_of(item):
                for table, key in ((self.exact, form), (self.lower, form.lower())):
                    ids = table.setdefault(key, [])
                    if item.id not in ids:
                        ids.append(item.id)
                self.longest = max(self.longest, min(len(form.split()), MAX_PHRASE))

    def find(self, sentence: list[str]) -> list[tuple[str, str]]:
        """Longest-first matches in one sentence as (matched text, item id).

        Lower-case matches only count at the start of the sentence (a capitalised
        verb mid-sentence is a noun: "die Kosten", "Schreiben"), and the
        conjugated part of a separable verb only counts when its prefix follows
        in the same sentence ("kommt … an", not "kommt").
        """
        out, i = [], 0
        while i < len(sentence):
            for n in range(min(self.longest, len(sentence) - i), 0, -1):
                key = " ".join(sentence[i:i + n])
                ids = self.exact.get(key) or (self.lower.get(key.lower()) if i == 0 else None)
                ids = [x for x in ids or [] if self._separable_ok(x, key, sentence[i + n:])]
                if ids:
                    out.append((key, ids[0]))
                    i += n
                    break
            else:
                i += 1
        return out

    def _separable_ok(self, item_id: str, key: str, rest: list[str]) -> bool:
        item = self.items[item_id]
        prefix = getattr(item, "separable_prefix", None)
        if not prefix or key.lower().startswith(prefix.lower()):
            return True
        return prefix.lower() in (t.lower() for t in rest)


def _contains(tokens_lower: list[str], form: str) -> bool:
    toks = form.lower().split()
    n = len(toks)
    return any(tokens_lower[i:i + n] == toks for i in range(len(tokens_lower) - n + 1))


def _unit_of(file: Path, units: list[LoadedUnit]) -> LoadedUnit | None:
    for entry in units:
        if entry.file.parent in file.parents:
            return entry
    return None


def check_glossaries(units: list[LoadedUnit], by_id: dict[str, LoadedItem], diag: Diagnostics) -> None:
    for entry in by_id.values():
        text = entry.item
        if not isinstance(text, Text) or not text.body.strip():
            continue
        # the German text as shown on the page: title, body, questions and answers
        shown = "\n".join([text.title.get("de", ""), text.body]
                          + [f"{q.prompt.get('de', '')}\n{q.answer}" for q in text.questions])
        shown_lower = [[t.lower() for t in s] for s in sentences(shown)]

        unused = []
        for ref in text.glossary:
            item = by_id.get(ref)
            if item is not None and isinstance(item.item, VOCAB) and not _used(item.item, shown_lower):
                unused.append(ref)
        if unused:
            diag.warning(entry.file, f"{text.id}: glossary words not found in the text: {', '.join(unused)}")

        unit = _unit_of(entry.file, units)
        if unit is None:
            continue
        vocab = []
        for lesson in unit.unit.lessons:
            for ref in lesson.items:
                item = by_id.get(ref)
                if item is not None and isinstance(item.item, VOCAB) and item.item not in vocab:
                    vocab.append(item.item)
        glossary = set(text.glossary)
        missing: dict[str, str] = {}
        index = FormIndex(vocab, glossary)
        for sentence in sentences(text.body):
            for found, item_id in index.find(sentence):
                if item_id not in glossary:
                    missing.setdefault(item_id, found)
        if missing:
            listed = ", ".join(f"{i} ({f!r})" for i, f in missing.items())
            diag.warning(entry.file, f"{text.id}: unit words in the text but not in its glossary: {listed}")

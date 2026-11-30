"""Pydantic models describing the DEKurs content format.

See docs/CONTENT_FORMAT.md for the human-readable specification.
"""

from __future__ import annotations

import re
from typing import Annotated, Literal, Union

from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator

ID_RE = r"^[a-z]+\.[a-z0-9][a-z0-9_-]*$"
LOCALE_RE = re.compile(r"^[a-z]{2,3}(-[A-Z]{2})?$")
CLOZE_GAP_RE = re.compile(r"\{\{([^{}]+)\}\}")
TIME_RE = re.compile(r"^(\d+:)?[0-5]?\d:[0-5]\d$")

Level = Literal["A1", "A2", "B1", "B2", "C1", "C2"]
ItemId = Annotated[str, Field(pattern=ID_RE)]
SlugId = Annotated[str, Field(pattern=r"^[a-z0-9][a-z0-9_-]*$")]


class Strict(BaseModel):
    """Base model: unknown fields are errors, so typos are caught."""

    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)


def _check_locales(value: dict[str, str]) -> dict[str, str]:
    for locale, text in value.items():
        if not LOCALE_RE.match(locale):
            raise ValueError(f"invalid locale code {locale!r} (expected BCP 47, e.g. 'en' or 'de-AT')")
        if not isinstance(text, str) or not text.strip():
            raise ValueError(f"empty text for locale {locale!r}")
    return value


def _localized(value: dict[str, str]) -> dict[str, str]:
    """LocalizedText: German is canonical and therefore required."""
    _check_locales(value)
    if "de" not in value:
        raise ValueError("German text ('de') is required")
    return value


def _translations(value: dict[str, str]) -> dict[str, str]:
    """Helper-language translations only; German belongs in the item itself."""
    _check_locales(value)
    if "de" in value:
        raise ValueError("'translations' must not contain 'de' (German is the item itself)")
    return value


class Example(Strict):
    de: str
    model_config = ConfigDict(extra="allow", str_strip_whitespace=True)

    @model_validator(mode="after")
    def _check_extra(self) -> "Example":
        _check_locales({k: v for k, v in (self.model_extra or {}).items()})
        return self


# --------------------------------------------------------------------------- items


class ItemBase(Strict):
    id: ItemId
    level: Level | None = None
    tags: list[str] = []
    notes: str | None = None

    @property
    def headword(self) -> str:
        return self.id


class CaseForms(Strict):
    sg: str
    pl: str | None = None


class Declension(Strict):
    nom: CaseForms
    akk: CaseForms
    dat: CaseForms
    gen: CaseForms


class Noun(ItemBase):
    type: Literal["noun"]
    lemma: str
    gender: Literal["m", "f", "n"]
    plural: str | None
    translations: dict[str, str] = {}
    audio: str | None = None
    image: str | None = None
    examples: list[Example] = []
    declension: Declension | None = None

    _v_tr = field_validator("translations")(lambda cls, v: _translations(v))

    @field_validator("lemma")
    @classmethod
    def _capitalised(cls, v: str) -> str:
        if not v[:1].isupper():
            raise ValueError(f"German nouns are capitalised: {v!r}")
        return v

    @property
    def article(self) -> str:
        return {"m": "der", "f": "die", "n": "das"}[self.gender]

    @property
    def headword(self) -> str:
        return f"{self.article} {self.lemma}"


class Present(Strict):
    ich: str
    du: str
    er: str
    wir: str
    ihr: str
    sie: str


class Verb(ItemBase):
    type: Literal["verb"]
    infinitive: str
    separable_prefix: str | None = None
    auxiliary: Literal["haben", "sein"]
    partizip2: str
    praeteritum: str
    present: Present
    reflexive: bool = False
    irregular: bool = False
    governs: str | None = None
    translations: dict[str, str] = {}
    audio: str | None = None
    examples: list[Example] = []

    _v_tr = field_validator("translations")(lambda cls, v: _translations(v))

    @model_validator(mode="after")
    def _separable(self) -> "Verb":
        p = self.separable_prefix
        if not p:
            return self
        if not self.infinitive.startswith(p):
            raise ValueError(f"infinitive {self.infinitive!r} does not start with prefix {p!r}")
        if not self.partizip2.startswith(p):
            raise ValueError(f"Partizip II {self.partizip2!r} does not start with prefix {p!r}")
        for person, form in self.present.model_dump().items():
            if not form.endswith(f" {p}"):
                raise ValueError(f"present form for {person!r} ({form!r}) must end with ' {p}'")
        if not self.praeteritum.endswith(f" {p}"):
            raise ValueError(f"Präteritum {self.praeteritum!r} must end with ' {p}'")
        return self

    @property
    def headword(self) -> str:
        return self.infinitive


class Comparison(Strict):
    comparative: str
    superlative: str


class Word(ItemBase):
    type: Literal["word"]
    pos: Literal[
        "adjective", "adverb", "preposition", "conjunction", "pronoun",
        "particle", "numeral", "interjection", "phrase",
    ]
    lemma: str
    translations: dict[str, str] = {}
    comparison: Comparison | None = None
    governs: str | None = None
    audio: str | None = None
    examples: list[Example] = []

    _v_tr = field_validator("translations")(lambda cls, v: _translations(v))

    @property
    def headword(self) -> str:
        return self.lemma


class Table(Strict):
    title: dict[str, str] | None = None
    columns: list[str]
    rows: list[list[str]]

    _v_title = field_validator("title")(lambda cls, v: v if v is None else _localized(v))

    @model_validator(mode="after")
    def _shape(self) -> "Table":
        for i, row in enumerate(self.rows):
            if len(row) != len(self.columns):
                raise ValueError(f"row {i + 1} has {len(row)} cells, expected {len(self.columns)}")
        return self


class Grammar(ItemBase):
    type: Literal["grammar"]
    title: dict[str, str]
    body: str = ""  # explanation, written in the default helper language
    examples: list[Example] = []
    tables: list[Table] = []
    related: list[ItemId] = []

    _v_title = field_validator("title")(lambda cls, v: _localized(v))

    @property
    def headword(self) -> str:
        return self.title["de"]


class Question(Strict):
    prompt: dict[str, str]
    answer: str

    _v_prompt = field_validator("prompt")(lambda cls, v: _localized(v))


class Text(ItemBase):
    type: Literal["text"]
    title: dict[str, str]
    body: str = ""
    glossary: list[ItemId] = []
    audio: str | None = None
    translations: dict[str, str] = {}
    questions: list[Question] = []

    _v_title = field_validator("title")(lambda cls, v: _localized(v))
    _v_tr = field_validator("translations")(lambda cls, v: _translations(v))

    @property
    def headword(self) -> str:
        return self.title["de"]


class Segment(Strict):
    start: str
    end: str | None = None
    note: dict[str, str] | None = None

    _v_note = field_validator("note")(lambda cls, v: v if v is None else _localized(v))

    @field_validator("start", "end")
    @classmethod
    def _time(cls, v: str | None) -> str | None:
        if v is not None and not TIME_RE.match(v):
            raise ValueError(f"time {v!r} must look like m:ss or h:mm:ss")
        return v


class Media(ItemBase):
    type: Literal["media"]
    provider: Literal["youtube", "audio", "web", "other"]  # audio: direct link to an audio file (podcast episode)
    url: Annotated[str, Field(pattern=r"^https://")]
    title: dict[str, str]
    segments: list[Segment] = []
    meta: dict[str, str] = {}  # filled by --online (oEmbed)

    _v_title = field_validator("title")(lambda cls, v: _localized(v))

    @property
    def headword(self) -> str:
        return self.title["de"]


class Exercise(ItemBase):
    type: Literal["exercise"]
    kind: Literal["cloze", "choice", "free_text"]
    items: list[ItemId] = []
    translations: dict[str, str] = {}
    # cloze
    text: str | None = None
    # choice / free_text
    prompt: dict[str, str] | None = None
    options: list[str] = []
    answer: int | None = None
    model_answer: str | None = None

    _v_tr = field_validator("translations")(lambda cls, v: _translations(v))
    _v_prompt = field_validator("prompt")(lambda cls, v: v if v is None else _localized(v))

    @model_validator(mode="after")
    def _by_kind(self) -> "Exercise":
        if self.kind == "cloze":
            if not self.text or not CLOZE_GAP_RE.search(self.text):
                raise ValueError("cloze exercise needs 'text' with at least one {{gap}}")
        elif self.kind == "choice":
            if not self.prompt or len(self.options) < 2:
                raise ValueError("choice exercise needs 'prompt' and at least 2 'options'")
            if self.answer is None or not 0 <= self.answer < len(self.options):
                raise ValueError("choice exercise needs 'answer' = index of the correct option")
        elif self.kind == "free_text":
            if not self.prompt or not self.model_answer:
                raise ValueError("free_text exercise needs 'prompt' and 'model_answer'")
        return self

    @property
    def headword(self) -> str:
        if self.text:
            return CLOZE_GAP_RE.sub("…", self.text)
        return (self.prompt or {}).get("de", self.id)


Item = Annotated[
    Union[Noun, Verb, Word, Grammar, Text, Media, Exercise],
    Field(discriminator="type"),
]


# --------------------------------------------------------------------------- course


class Lesson(Strict):
    id: SlugId
    title: dict[str, str]
    items: list[ItemId]

    _v_title = field_validator("title")(lambda cls, v: _localized(v))


class Unit(Strict):
    """What the app receives for a unit (no level/order: those place it in the course)."""

    id: SlugId
    title: dict[str, str]
    lessons: list[Lesson]

    _v_title = field_validator("title")(lambda cls, v: _localized(v))


class UnitFile(Unit):
    """content/units/<id>/unit.yaml — one per unit, so parallel units never edit the same file."""

    level: Level
    order: Annotated[int, Field(ge=0)] = 1000

    def as_unit(self) -> Unit:
        return Unit(id=self.id, title=self.title, lessons=self.lessons)


class Course(Strict):
    """content/course.yaml — course metadata and the order of the levels only."""

    id: SlugId
    title: dict[str, str]
    source_locale: Literal["de"] = "de"
    helper_locales: list[str] = ["en"]
    levels: list[Level]

    _v_title = field_validator("title")(lambda cls, v: _localized(v))

    @field_validator("levels")
    @classmethod
    def _unique_levels(cls, v: list[str]) -> list[str]:
        if len(set(v)) != len(v):
            raise ValueError("each level may appear only once")
        return v

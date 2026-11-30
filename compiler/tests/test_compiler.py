import json
import textwrap
import unicodedata
from pathlib import Path

import pytest
from pydantic import ValidationError

from dekurs_compiler.build import OutputDirError, build
from dekurs_compiler.cli import compile_content, main
from dekurs_compiler.diagnostics import Diagnostics
from dekurs_compiler.loader import ITEM_ADAPTER, split_front_matter
from dekurs_compiler.oembed import fetch_meta

REPO_CONTENT = Path(__file__).resolve().parents[2] / "content"

COURSE_META = """\
id: test
title: {de: Test}
levels: [A1, A2]
"""

# content/units/u1/unit.yaml
COURSE = """\
id: u1
level: A1
title: {de: Eins}
lessons:
  - id: l1
    title: {de: Lektion}
    items: [noun.tisch]
"""

TISCH = """\
- id: noun.tisch
  type: noun
  lemma: Tisch
  gender: m
  plural: Tische
  translations: {en: table}
"""


def make_content(tmp_path: Path, files: dict[str, str], course: str = COURSE) -> Path:
    content = tmp_path / "content"
    content.mkdir(parents=True)
    (content / "course.yaml").write_text(COURSE_META, encoding="utf-8")
    (content / "units" / "u1").mkdir(parents=True)
    (content / "units" / "u1" / "unit.yaml").write_text(course, encoding="utf-8")
    for name, text in files.items():
        path = content / name
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(textwrap.dedent(text), encoding="utf-8")
    return content


def run(content: Path):
    diag = Diagnostics(root=content.parent)
    course, result = compile_content(content, diag)
    return diag, course, (result.by_id if result else None)


VERB = {
    "id": "verb.mitnehmen", "type": "verb", "infinitive": "mitnehmen", "separable_prefix": "mit",
    "auxiliary": "haben", "partizip2": "mitgenommen", "praeteritum": "nahm mit",
    "present": {"ich": "nehme mit", "du": "nimmst mit", "er": "nimmt mit",
                "wir": "nehmen mit", "ihr": "nehmt mit", "sie": "nehmen mit"},
}


# ------------------------------------------------------------------ sample content


def test_repository_content_is_valid():
    diag, course, by_id = run(REPO_CONTENT)
    assert diag.errors == [], [str(d) for d in diag.errors]
    assert course is not None and len(by_id) > 0


def test_build_is_deterministic(tmp_path):
    for out in ("a", "b"):
        assert main(["--content", str(REPO_CONTENT), "--out", str(tmp_path / out)]) == 0
    for rel in ("manifest.json", "index.json", "units/a1-01.json"):
        assert (tmp_path / "a" / rel).read_bytes() == (tmp_path / "b" / rel).read_bytes()


def test_manifest_hashes_match(tmp_path):
    import hashlib

    assert main(["--content", str(REPO_CONTENT), "--out", str(tmp_path / "dist")]) == 0
    manifest = json.loads((tmp_path / "dist" / "manifest.json").read_text())
    for unit in manifest["units"]:
        data = (tmp_path / "dist" / unit["file"]).read_bytes()
        assert hashlib.sha256(data).hexdigest() == unit["sha256"]


def test_index_has_dictionary_fields(tmp_path):
    assert main(["--content", str(REPO_CONTENT), "--out", str(tmp_path / "dist")]) == 0
    index = {e["id"]: e for e in json.loads((tmp_path / "dist" / "index.json").read_text())}
    noun = next(e for e in index.values() if e["type"] == "noun" and "plural" in e)
    assert noun["article"] in ("der", "die", "das") and noun["translations"]["en"]
    word = next(e for e in index.values() if e["type"] == "word")
    assert word["pos"] and word["translations"]["en"]
    grammar = next(e for e in index.values() if e["type"] == "grammar")
    assert grammar["title"]["de"] and "translations" not in grammar
    exercise = next(e for e in index.values() if e["type"] == "exercise")
    assert "translations" not in exercise and "title" not in exercise


# ------------------------------------------------------------------ models


def test_noun_article_and_headword():
    noun = ITEM_ADAPTER.validate_python(
        {"id": "noun.tasse", "type": "noun", "lemma": "Tasse", "gender": "f", "plural": "Tassen"}
    )
    assert noun.article == "die" and noun.headword == "die Tasse"


def test_noun_must_be_capitalised():
    with pytest.raises(ValidationError, match="capitalised"):
        ITEM_ADAPTER.validate_python({"id": "noun.x", "type": "noun", "lemma": "tisch", "gender": "m", "plural": None})


def test_unknown_field_is_an_error():
    with pytest.raises(ValidationError, match="plurl"):
        ITEM_ADAPTER.validate_python(
            {"id": "noun.x", "type": "noun", "lemma": "X", "gender": "m", "plural": None, "plurl": "Xe"}
        )


def test_separable_verb_ok():
    assert ITEM_ADAPTER.validate_python(VERB).headword == "mitnehmen"


@pytest.mark.parametrize(
    "change, message",
    [
        ({"partizip2": "genommen"}, "Partizip II"),
        ({"praeteritum": "nahm"}, "Präteritum"),
        ({"present": {**VERB["present"], "du": "nimmst"}}, "'du'"),
    ],
)
def test_separable_verb_checks(change, message):
    with pytest.raises(ValidationError, match=message):
        ITEM_ADAPTER.validate_python({**VERB, **change})


def test_translations_must_not_contain_german():
    with pytest.raises(ValidationError, match="must not contain 'de'"):
        ITEM_ADAPTER.validate_python(
            {"id": "word.ja", "type": "word", "pos": "particle", "lemma": "ja", "translations": {"de": "ja"}}
        )


def test_localized_text_requires_german():
    with pytest.raises(ValidationError, match="German text"):
        ITEM_ADAPTER.validate_python(
            {"id": "grammar.x", "type": "grammar", "title": {"en": "Only English"}}
        )


def test_cloze_needs_a_gap():
    with pytest.raises(ValidationError, match="gap"):
        ITEM_ADAPTER.validate_python({"id": "exercise.x", "type": "exercise", "kind": "cloze", "text": "Kein Loch."})


def test_choice_answer_in_range():
    with pytest.raises(ValidationError, match="index"):
        ITEM_ADAPTER.validate_python(
            {"id": "exercise.x", "type": "exercise", "kind": "choice",
             "prompt": {"de": "?"}, "options": ["a", "b"], "answer": 2}
        )


def test_media_segment_time_format():
    with pytest.raises(ValidationError, match="m:ss"):
        ITEM_ADAPTER.validate_python(
            {"id": "media.x", "type": "media", "provider": "youtube", "url": "https://example.org/v",
             "title": {"de": "Video"}, "segments": [{"start": "90s"}]}
        )


# ------------------------------------------------------------------ loader / cross checks


def test_front_matter_split():
    assert split_front_matter("---\na: 1\n---\nBody\n") == ("a: 1\n", "Body")
    assert split_front_matter("no front matter") is None


def test_text_body_from_markdown(tmp_path):
    course = COURSE.replace("[noun.tisch]", "[text.t1]")
    content = make_content(tmp_path, {"texts/t1.md": """\
        ---
        id: text.t1
        type: text
        title: {de: Titel}
        translations: {en: Title}
        ---
        Das ist ein Text.
        """}, course)
    diag, _, by_id = run(content)
    assert diag.errors == []
    assert by_id["text.t1"].item.body == "Das ist ein Text."


def test_text_is_normalised_to_nfc(tmp_path):
    decomposed = unicodedata.normalize("NFD", "Brötchen")
    assert decomposed != "Brötchen"
    content = make_content(tmp_path, {"v.yaml": TISCH.replace("Tische", decomposed)})
    _, _, by_id = run(content)
    assert by_id["noun.tisch"].item.plural == "Brötchen"


def test_unknown_references(tmp_path):
    course = COURSE.replace("[noun.tisch]", "[noun.tisch, noun.stuhl]")
    content = make_content(tmp_path, {"a.yaml": TISCH}, course)
    diag, _, _ = run(content)
    assert "unknown item 'noun.stuhl'" in " ".join(d.message for d in diag.errors)


def test_id_prefix_must_match_type(tmp_path):
    content = make_content(tmp_path, {"a.yaml": TISCH.replace("id: noun.tisch", "id: word.tisch")},
                           COURSE.replace("noun.tisch", "word.tisch"))
    diag, _, _ = run(content)
    assert any("must start with 'noun.'" in d.message for d in diag.errors)


def test_missing_translation_and_unused_item_are_warnings(tmp_path):
    extra = """\
    - id: noun.stuhl
      type: noun
      lemma: Stuhl
      gender: m
      plural: Stühle
    """
    content = make_content(tmp_path, {"a.yaml": TISCH, "b.yaml": extra})
    diag, _, _ = run(content)
    assert diag.errors == []
    warnings = " ".join(d.message for d in diag.warnings)
    assert "no 'en' translation" in warnings and "not used by any lesson" in warnings
    assert main(["--content", str(content), "--check", "--strict"]) == 1


def test_missing_media_file(tmp_path):
    content = make_content(tmp_path, {"a.yaml": TISCH + "  audio: media/audio/tisch.ogg\n"})
    diag, _, _ = run(content)
    assert any("audio file not found" in d.message for d in diag.errors)


def test_media_files_are_copied_and_hashed(tmp_path):
    content = make_content(tmp_path, {"a.yaml": TISCH + "  audio: media/audio/tisch.ogg\n"})
    (content / "media/audio").mkdir(parents=True)
    (content / "media/audio/tisch.ogg").write_bytes(b"OggS-fake")
    out = tmp_path / "dist"
    assert main(["--content", str(content), "--out", str(out)]) == 0
    manifest = json.loads((out / "manifest.json").read_text())
    assert manifest["media"][0]["path"] == "media/audio/tisch.ogg"
    assert (out / "media/audio/tisch.ogg").read_bytes() == b"OggS-fake"


def test_yaml_error_reports_line(tmp_path):
    content = make_content(tmp_path, {"a.yaml": "- id: noun.tisch\n  type: [unclosed\n"})
    diag, _, _ = run(content)
    assert any("invalid YAML (line" in d.message for d in diag.errors)


# ------------------------------------------------------------------ build / oembed


def test_refuses_to_overwrite_foreign_directory(tmp_path):
    content = make_content(tmp_path, {"a.yaml": TISCH})
    out = tmp_path / "precious"
    out.mkdir()
    (out / "keep.txt").write_text("x")
    diag = Diagnostics(root=content.parent)
    course, result = compile_content(content, diag)
    with pytest.raises(OutputDirError):
        build(course, result, content, out)
    assert (out / "keep.txt").exists()


def test_oembed_with_fake_fetcher():
    seen = []

    def fake(url):
        seen.append(url)
        return {"title": "Video", "thumbnail_url": "https://i.example/x.jpg", "html": "<iframe>"}

    meta = fetch_meta("youtube", "https://www.youtube.com/watch?v=abc", fetch=fake)
    assert meta == {"title": "Video", "thumbnail_url": "https://i.example/x.jpg"}
    assert seen[0].startswith("https://www.youtube.com/oembed?") and "watch%3Fv%3Dabc" in seen[0]
    assert fetch_meta("web", "https://example.org", fetch=fake) == {}


# ------------------------------------------------------------------ units (one folder per unit)


def unit_yaml(uid: str, level: str, items: str, order: int | None = None) -> str:
    o = f"order: {order}\n" if order is not None else ""
    return (f"id: {uid}\nlevel: {level}\n{o}title: {{de: {uid}}}\n"
            f"lessons:\n  - id: {uid}-l1\n    title: {{de: L}}\n    items: [{items}]\n")


def test_units_are_ordered_by_level_then_order(tmp_path):
    content = make_content(tmp_path, {
        "units/zz/unit.yaml": unit_yaml("zz", "A1", "noun.tisch", order=5),
        "units/b2-x/unit.yaml": unit_yaml("b2-x", "A2", "noun.tisch"),
        "a.yaml": TISCH,
    })
    out = tmp_path / "dist"
    assert main(["--content", str(content), "--out", str(out)]) == 0
    levels = json.loads((out / "manifest.json").read_text())["course"]["levels"]
    assert levels == [{"id": "A1", "units": ["zz", "u1"]}, {"id": "A2", "units": ["b2-x"]}]
    bundle = json.loads((out / "units/zz.json").read_text())
    assert set(bundle["unit"]) == {"id", "title", "lessons"}  # level/order are not sent to the app


def test_unit_folder_must_match_id(tmp_path):
    content = make_content(tmp_path, {"units/other/unit.yaml": unit_yaml("u2", "A1", "noun.tisch"), "a.yaml": TISCH})
    diag, _, _ = run(content)
    assert any("must match its folder name" in d.message for d in diag.errors)


def test_unit_level_must_be_listed(tmp_path):
    content = make_content(tmp_path, {"units/u2/unit.yaml": unit_yaml("u2", "B1", "noun.tisch"), "a.yaml": TISCH})
    diag, _, _ = run(content)
    assert any("level B1 is not listed" in d.message for d in diag.errors)


def test_unit_yaml_is_not_an_item(tmp_path):
    content = make_content(tmp_path, {"a.yaml": TISCH})
    diag, _, by_id = run(content)
    assert diag.errors == [] and set(by_id) == {"noun.tisch"}


# ------------------------------------------------------------------ merging duplicate definitions

DUERFEN_A1 = """\
- id: verb.duerfen
  type: verb
  level: A1
  infinitive: dürfen
  auxiliary: haben
  partizip2: gedurft
  praeteritum: durfte
  irregular: true
  present: {ich: darf, du: darfst, er: darf, wir: dürfen, ihr: dürft, sie: dürfen}
  translations: {en: may}
  notes: Modal verb.
  examples:
    - {de: Man darf das., en: You may do that.}
"""


def test_agreeing_duplicates_are_combined(tmp_path):
    a2 = (DUERFEN_A1.replace("level: A1", "level: A2")
          .replace("{en: may}", "{en: 'may, to be allowed to'}")
          .replace("notes: Modal verb.", "notes: nicht dürfen = must not.")
          .replace("Man darf das.", "Man darf hier nicht parken."))
    course = COURSE.replace("[noun.tisch]", "[noun.tisch, verb.duerfen]")
    content = make_content(tmp_path, {"a.yaml": TISCH, "units/u1/verbs.yaml": DUERFEN_A1, "x/verbs.yaml": a2}, course)
    diag, _, by_id = run(content)
    assert diag.errors == [], [str(d) for d in diag.errors]
    verb = by_id["verb.duerfen"].item
    assert verb.level == "A1"
    assert verb.translations["en"] == "may, to be allowed to"  # longer wording contains the shorter
    assert "Modal verb." in verb.notes and "must not" in verb.notes
    assert [e.de for e in verb.examples] == ["Man darf das.", "Man darf hier nicht parken."]


def test_identical_duplicates_are_combined(tmp_path):
    content = make_content(tmp_path, {"a.yaml": TISCH, "b.yaml": TISCH})
    diag, _, by_id = run(content)
    assert diag.errors == [] and by_id["noun.tisch"].item.translations == {"en": "table"}


def test_different_translations_are_joined(tmp_path):
    other = TISCH.replace("{en: table}", "{en: desk}")
    content = make_content(tmp_path, {"a.yaml": TISCH, "b.yaml": other})
    _, _, by_id = run(content)
    assert by_id["noun.tisch"].item.translations["en"] == "table; desk"


@pytest.mark.parametrize("change, field", [
    (("gender: m", "gender: f"), "gender"),
    (("plural: Tische", "plural: Tischen"), "plural"),
])
def test_contradicting_duplicates_are_errors(tmp_path, change, field):
    content = make_content(tmp_path, {"a.yaml": TISCH, "b.yaml": TISCH.replace(*change)})
    diag, _, _ = run(content)
    msg = " ".join(d.message for d in diag.errors)
    assert "cannot be combined" in msg and f"'{field}' differs" in msg


def test_verb_form_contradiction_is_an_error(tmp_path):
    wrong = DUERFEN_A1.replace("partizip2: gedurft", "partizip2: gedürft")
    course = COURSE.replace("[noun.tisch]", "[noun.tisch, verb.duerfen]")
    content = make_content(tmp_path, {"a.yaml": TISCH, "v1.yaml": DUERFEN_A1, "v2.yaml": wrong}, course)
    diag, _, _ = run(content)
    assert any("'partizip2' differs" in d.message for d in diag.errors)


def test_duplicate_texts_are_not_combined(tmp_path):
    text = "---\nid: text.t1\ntype: text\ntitle: {de: T}\ntranslations: {en: T}\n---\nText.\n"
    course = COURSE.replace("[noun.tisch]", "[noun.tisch, text.t1]")
    content = make_content(tmp_path, {"a.yaml": TISCH, "t1.md": text, "t2.md": text}, course)
    diag, _, _ = run(content)
    assert any("belongs to one unit" in d.message for d in diag.errors)


def test_merge_order_is_by_level_then_path(tmp_path):
    other = TISCH.replace("{en: table}", "{en: desk}")
    c1 = make_content(tmp_path / "one", {"a.yaml": TISCH, "b.yaml": other})
    c2 = make_content(tmp_path / "two", {"a.yaml": other, "b.yaml": TISCH})
    t1 = run(c1)[2]["noun.tisch"].item.translations["en"]
    t2 = run(c2)[2]["noun.tisch"].item.translations["en"]
    assert {t1, t2} == {"table; desk", "desk; table"}  # same level → ordered by file path


# ------------------------------------------------------------------ lookup


def test_lookup_finds_by_german_english_and_ascii_spelling(tmp_path, capsys):
    course = COURSE.replace("[noun.tisch]", "[noun.tisch, verb.duerfen]")
    content = make_content(tmp_path, {"a.yaml": TISCH, "v.yaml": DUERFEN_A1}, course)
    for query in ("dürfen", "DUERFEN", "may", "verb.duerfen"):
        assert main(["--content", str(content), "--lookup", query]) == 0
        assert "verb.duerfen" in capsys.readouterr().out
    main(["--content", str(content), "--lookup", "Kuchen"])
    assert "No item matches" in capsys.readouterr().out


# ------------------------------------------------------------------ privacy (public repository)

from dekurs_compiler.privacy import find_personal_data


@pytest.mark.parametrize("text", [
    "Schreib mir an anna.schmidt@gmx.de!",
    "Ruf mich an: 0171 1234567.",
    "Meine Nummer ist +49 30 12345678.",
    "Tel. (030) 1234-5678",
    "IBAN: DE89 3704 0044 0532 0130 00",
])
def test_personal_data_is_found(text):
    assert find_personal_data({"id": "word.x", "notes": text, "tags": []})


@pytest.mark.parametrize("text", [
    "Der Kaffee kostet 3,20 Euro.",
    "Das Turnier ist vom 12.04.2027 bis 15.04.2027.",
    "Es steht 21:19, Anpfiff um 10:30 Uhr.",
    "Wir fahren 2027 mit 18 Kindern und 4 Betreuern.",
    "Die Halle hat 1200 Plätze, das Tor ist 2 m hoch.",
])
def test_ordinary_numbers_are_not_personal_data(text):
    assert find_personal_data({"id": "word.x", "notes": text, "tags": []}) == []


def test_media_urls_are_not_checked_and_opt_out_tag_works():
    assert find_personal_data({"id": "media.x", "url": "https://example.org/a@b.cd/0171234567", "tags": []}) == []
    data = {"id": "word.x", "notes": "max.mustermann@example.com", "tags": ["fictional-contact-data"]}
    assert find_personal_data(data) == []


def test_personal_data_fails_the_check(tmp_path):
    content = make_content(tmp_path, {"a.yaml": TISCH + "  notes: 'Fragen an trainer.mueller@example.de'\n"})
    diag, _, _ = run(content)
    assert any("email address" in d.message and "public" in d.message for d in diag.errors)


def test_audio_media_provider():
    item = ITEM_ADAPTER.validate_python(
        {"id": "media.podcast", "type": "media", "provider": "audio", "url": "https://example.org/folge-1.mp3",
         "title": {"de": "Folge 1"}, "segments": [{"start": "0:30", "note": {"de": "Begrüßung"}}]}
    )
    assert item.provider == "audio" and item.segments[0].start == "0:30"


# --------------------------------------------------------------------------- glossary check

GLOSS_VOCAB = TISCH + """\
- id: verb.ankommen
  type: verb
  infinitive: ankommen
  separable_prefix: an
  auxiliary: sein
  partizip2: angekommen
  praeteritum: kam an
  present: {ich: komme an, du: kommst an, er: kommt an, wir: kommen an, ihr: kommt an, sie: kommen an}
  translations: {en: to arrive}
- id: word.das-macht
  type: word
  pos: phrase
  lemma: Das macht … Euro.
  translations: {en: "That's … euros."}
- id: word.die-kosten
  type: word
  pos: phrase
  lemma: die Kosten
  translations: {en: costs}
"""
GLOSS_COURSE = COURSE.replace("[noun.tisch]", "[noun.tisch, verb.ankommen, word.das-macht, word.die-kosten, text.t1]")


def gloss_run(tmp_path, glossary: list[str], body: str):
    text = ("---\nid: text.t1\ntype: text\ntitle: {de: Titel}\ntranslations: {en: Title}\n"
            f"glossary: [{', '.join(glossary)}]\n---\n{body}\n")
    content = make_content(tmp_path, {"units/u1/v.yaml": GLOSS_VOCAB, "units/u1/texts/t1.md": text}, GLOSS_COURSE)
    diag, _, _ = run(content)
    return [d.message for d in diag.warnings if "glossary" in d.message]


def test_glossary_matches_text(tmp_path):
    body = "Der Zug kommt um acht an. Das macht zusammen zehn Euro. Kosten: zwei Tische."
    assert gloss_run(tmp_path, ["noun.tisch", "verb.ankommen", "word.das-macht", "word.die-kosten"], body) == []


def test_glossary_word_not_in_text(tmp_path):
    msgs = gloss_run(tmp_path, ["noun.tisch", "verb.ankommen"], "Der Tisch ist neu.")
    assert msgs == ["text.t1: glossary words not found in the text: verb.ankommen"]


def test_unit_word_missing_from_glossary(tmp_path):
    msgs = gloss_run(tmp_path, [], "Wir kommen morgen an. Die Tische sind neu.")
    assert len(msgs) == 1
    assert "not in its glossary" in msgs[0] and "verb.ankommen ('kommen')" in msgs[0] and "noun.tisch ('Tische')" in msgs[0]


def test_glossary_check_avoids_false_matches(tmp_path):
    # "kommen" without "an" is not ankommen; lower-case "tische" mid-sentence is not the noun
    assert gloss_run(tmp_path, [], "Wir kommen morgen. Sie tische auf.") == []

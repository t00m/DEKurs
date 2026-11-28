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

COURSE = """\
id: test
title: {de: Test}
levels:
  - id: A1
    units:
      - id: u1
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
    content.mkdir()
    (content / "course.yaml").write_text(course, encoding="utf-8")
    for name, text in files.items():
        path = content / name
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(textwrap.dedent(text), encoding="utf-8")
    return content


def run(content: Path):
    diag = Diagnostics(root=content.parent)
    course, by_id = compile_content(content, diag)
    return diag, course, by_id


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


def test_duplicate_ids_and_unknown_references(tmp_path):
    course = COURSE.replace("[noun.tisch]", "[noun.tisch, noun.stuhl]")
    content = make_content(tmp_path, {"a.yaml": TISCH, "b.yaml": TISCH}, course)
    diag, _, _ = run(content)
    messages = " ".join(d.message for d in diag.errors)
    assert "duplicate id 'noun.tisch'" in messages
    assert "unknown item 'noun.stuhl'" in messages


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
    diag, course, by_id = run(content)
    with pytest.raises(OutputDirError):
        build(course, by_id, content, out)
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

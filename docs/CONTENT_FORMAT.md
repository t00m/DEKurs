# DEKurs — Content format

All course material lives in `content/`. It is written by hand and turned into
JSON bundles by the compiler (`compiler/`, command `dekurs-compile`).

## 1. General rules

- **Encoding**: UTF-8. The compiler normalises all text to Unicode NFC.
- **German is canonical.** Every item has German fields; translations are
  added per helper language and never replace the German text.
- **Locale codes**: BCP 47 (`de`, `en`, `es`, …). Default helper language:
  `en`.
- **IDs** are permanent and unique across the whole course:
  `<type>.<slug>`, lowercase ASCII, digits, `-` and `_`
  (e.g. `noun.kaffee`, `verb.mitnehmen`, `text.a1-01-im-cafe`).
  Progress is stored by ID, so **never change an ID** once used; rename files
  freely instead.
- **Unknown fields are errors** (catches typos such as `plurl:`).
- **Licence**: course content is CC BY-SA 4.0 (`content/LICENSE`); only
  original material or sources with a compatible licence, with attribution.
- **Privacy**: the repository is public. Content must be anonymised
  (`AGENTS.md` §6); the compiler rejects email addresses, phone numbers and
  IBANs unless the item is tagged `fictional-contact-data` (for clearly
  invented example values).
- **Paths** to media are relative to `content/` (e.g. `media/audio/kaffee.ogg`).
- **Folders**: one folder per unit, `content/units/<unit-id>/`, holding its
  `unit.yaml` and all its item files (`nouns.yaml`, `verbs.yaml`,
  `words.yaml`, `exercises.yaml`, `grammar/`, `texts/`, `links/`).
  `content/media/` holds binary files only (audio, images, PDF).
  Items are global: a unit may use any item defined in another unit.

### YAML pitfall: quote text with `,` `?` `:` or quotes

Inside `{ … }` (flow style) an unquoted comma starts a new key and an unquoted
`?` is a syntax error. Quote such values, or use block style:

```yaml
translations: {en: "bill, check"}          # OK
translations: {en: bill, check}            # WRONG: creates a key "check"
prompt: {de: "Was trinkt Anna?", en: "What does Anna drink?"}
```

The compiler reports these as YAML errors with line and column.

## 2. File types

| File | Contains |
|---|---|
| `course.yaml` | Course metadata and the order of the levels. |
| `units/<id>/unit.yaml` | One unit: level, position, lessons → item IDs. |
| `*.md` | **One** item: YAML front matter between `---` lines, then a Markdown body. |
| `*.yaml` / `*.yml` | **One or more** items: a single mapping, or a list of mappings. Handy for vocabulary lists. |

Files whose name starts with `_` or `.`, and everything under `content/media/`,
are not parsed as items. `README.md` and `LICENSE*` files are ignored.

## 3. Localised text

Fields shown as *LocalizedText* are mappings from locale to string:

```yaml
title:
  de: Im Café        # required (German is canonical)
  en: At the café    # helper language
  es: En la cafetería
```

Fields called `translations` hold the helper-language meaning only (no `de`):

```yaml
translations:
  en: coffee
  es: café
```

A missing `en` translation is a **warning**, not an error.

**Spanish (`es`)** is the second helper language (Spain Spanish; *tú* where
the German says *du*, *usted/ustedes* where it says *Sie*). It is optional:
wherever `es` is missing the app shows English instead, and the compiler does
not warn. Every existing unit has it — please add `es` next to every `en`
(titles, translations, examples, question prompts, text translations with the
same number of lines). Grammar explanations (the Markdown body) stay in
English.

## 4. `course.yaml` and `unit.yaml`

`content/course.yaml` — rarely changes; it lists all CEFR levels, and the app
hides levels that have no units yet:

```yaml
id: dekurs
title: {de: Deutschkurs, en: German course}
source_locale: de
helper_locales: [en, es]
levels: [A1, A2, B1, B2, C1, C2]
```

`content/units/a1-01/unit.yaml` — one per unit; the folder name must equal `id`:

```yaml
id: a1-01
level: A1        # must be listed in course.yaml
order: 10        # position within the level (10, 20, 30 …); ties sorted by id
title: {de: Im Café, en: At the café}
lessons:
  - id: a1-01-l1
    title: {de: Wörter im Café, en: Words in the café}
    items: [noun.kaffee, noun.tee, verb.trinken]
```

Level IDs are CEFR levels: `A1`, `A2`, `B1`, `B2`, `C1`, `C2`.
Every ID listed in `items` must exist (in any unit). Items that no lesson
uses produce a warning. Lesson IDs must be unique across the course —
prefix them with the unit id.

Because every unit lives in its own folder and nothing lists all units,
units written in parallel never edit the same file.

## 5. Item types

Fields common to every item:

| Field | Required | Meaning |
|---|---|---|
| `id` | yes | Permanent ID (see §1). |
| `type` | yes | One of the types below. |
| `level` | no | CEFR level. |
| `tags` | no | Free list of strings. |
| `notes` | no | Markdown notes (in `.md` files the body is used). |

### 5.1 `noun`

```yaml
id: noun.glas
type: noun
lemma: Glas
gender: n            # m | f | n  → article der | die | das
plural: Gläser       # null = no plural in normal use
translations: {en: glass}
audio: media/audio/glas.ogg     # optional
image: media/img/glas.jpg       # optional
examples:
  - de: Ein Glas Wasser, bitte.
    en: A glass of water, please.
declension:          # optional; if given, all 4 cases × sg/pl
  nom: {sg: das Glas,   pl: die Gläser}
  akk: {sg: das Glas,   pl: die Gläser}
  dat: {sg: dem Glas,   pl: den Gläsern}
  gen: {sg: des Glases, pl: der Gläser}
```

Checks: the lemma starts with a capital letter.

### 5.2 `verb`

```yaml
id: verb.mitnehmen
type: verb
infinitive: mitnehmen
separable_prefix: mit     # optional
auxiliary: haben          # haben | sein
partizip2: mitgenommen
praeteritum: nahm mit     # 1st/3rd person singular
present:
  ich: nehme mit
  du: nimmst mit
  er: nimmt mit           # er / sie / es
  wir: nehmen mit
  ihr: nehmt mit
  sie: nehmen mit         # sie / Sie
reflexive: false
irregular: true
governs: akk              # optional: akk | dat | gen | a preposition, e.g. "auf + akk"
translations: {en: to take away}
examples: []
```

Checks: with `separable_prefix`, the infinitive starts with it, the
Partizip II starts with it, and every present form ends with ` <prefix>`.

### 5.3 `word`

Every other part of speech.

```yaml
id: word.bitte
type: word
pos: particle   # adjective | adverb | preposition | conjunction | pronoun
                # | particle | numeral | interjection | phrase
lemma: bitte
translations: {en: please}
comparison: {comparative: …, superlative: …}   # adjectives only, optional
governs: dat                                   # prepositions, optional
```

### 5.4 `grammar` (`.md`)

Front matter + body. The **body is the explanation, written in the default
helper language (`en`)**; German examples go in `examples`, so they stay
machine-readable for drills.

```markdown
---
id: grammar.akkusativ-unbestimmter-artikel
type: grammar
level: A1
title: {de: Akkusativ mit unbestimmtem Artikel, en: Accusative with the indefinite article}
examples:
  - de: Ich nehme einen Kaffee.
    en: I'll have a coffee.
tables:
  - title: {de: Unbestimmter Artikel, en: Indefinite article}
    columns: [Kasus, maskulin, feminin, neutral]
    rows:
      - [Nominativ, ein, eine, ein]
      - [Akkusativ, einen, eine, ein]
---
Explanation in English …
```

Translations of the explanation into other helper languages will go into
sibling files (`<name>.<locale>.md`) — not implemented yet.

### 5.5 `text` (`.md`)

The **body is German**. Dialogue lines may start with `**Speaker:**`.

```yaml
id: text.a1-01-im-cafe
type: text
level: A1
title: {de: Im Café, en: At the café}
glossary: [noun.kaffee, verb.bestellen]   # IDs of items used in the text
audio: media/audio/im-cafe.ogg            # optional
translations:
  en: |
    Full English translation …   # same number of lines as the German
                                   # text → the app offers "line by line"
questions:
  - prompt: {de: Was trinkt Anna?, en: What does Anna drink?}
    answer: Einen Kaffee mit Milch.
```

**The glossary must match the text** (checked by the compiler, warnings):

- every noun, verb or word in `glossary` must appear in the German text
  (title, body, questions or answers) in one of its declared forms — a word
  that only appears inside a compound (*Vierbettzimmer* for *Zimmer*) does not
  count;
- every noun, verb or word **of the same unit** that appears in the body must
  be listed in `glossary`.

Forms are the ones tap-to-gloss uses: noun lemma, plural and declension;
verb infinitive, present, Präteritum and Partizip II (a separable verb only
when its prefix follows in the same sentence: *kommt … an*); word lemma —
phrases with a gap (`Das macht … Euro.`) also by their start (*Das macht*),
article phrases (`die Kosten`) also without the article. A lower-case form
matches a capitalised word only at the start of a sentence or after a
speaker label, so *reisen* is not *die Reise*. Grammar topics in the glossary
are not checked.

### 5.6 `media`

External resource (video, social network post, web page). Nothing is
downloaded; at build time the compiler can fetch public metadata
(`--online`).

```yaml
id: media.dw-learn-german
type: media
provider: web          # youtube | audio | web | other  (audio = direct link
                       # to an audio file, e.g. a podcast episode; streamed)
url: https://learngerman.dw.com/
title: {de: Deutsch lernen mit der DW, en: Learn German with DW}
segments:              # optional, for audio/video
  - start: "1:05"
    end: "2:30"
    note: {de: Bestellen im Café, en: Ordering in a café}
```

### 5.7 `exercise`

All exercises are interactive in the app (Practice → Grammar drills). For
cloze gaps, every alternative in `{{answer|alternative}}` is accepted.
Besides these, the app generates drills from the data: article and plural
(nouns), present tense and Perfekt (verbs), declension (nouns with a
`declension` table) and word order from the **first example sentence with
3–10 words** of a noun, verb or word — so good, natural examples matter.

Hand-written exercises. (Many drills — article choice, conjugation,
declension — are generated by the app from `noun`/`verb` data and need no
file.)

```yaml
- id: exercise.a1-01-cloze-1
  type: exercise
  kind: cloze
  text: Ich nehme {{einen}} Kaffee.          # {{answer}} or {{answer|alternative}}
  translations: {en: I'll have a coffee.}
  items: [noun.kaffee]                      # optional: related items

- id: exercise.a1-01-choice-1
  type: exercise
  kind: choice
  prompt: {de: "Wie sagt man „the bill“?", en: How do you say "the bill"?}
  options: [die Rechnung, der Tisch, die Tasse]
  answer: 0                                 # index into options

- id: exercise.a1-01-write-1
  type: exercise
  kind: free_text
  prompt: {de: Bestellen Sie ein Getränk und ein Stück Kuchen., en: Order a drink and a piece of cake.}
  model_answer: Ich hätte gern einen Tee und ein Stück Kuchen, bitte.
```

## 6. Compiler output

```
dist/
├── manifest.json        schema_version, content_version, course, units, media
├── index.json           one line per item: id, type, headword, level, units;
│                        nouns/verbs/words also article, plural, pos, translations;
│                        grammar/texts/media their title (the app's Words dictionary)
├── units/<unit>.json    unit + lessons + every item it uses
└── media/…              copied media files
```

`content_version` is a hash of all generated files, so the app can detect
changes; every unit and media file is listed with its SHA-256 and size.
The output is deterministic: the same content always gives the same files.

## 7. Same word in several units

Item IDs are global, and each unit defines the words it needs. When two
files define the same ID, the compiler **combines** them if the grammar
agrees:

| Field | Rule |
|---|---|
| noun: `lemma`, `gender`, `plural`; verb: `infinitive`, `separable_prefix`, `auxiliary`, `partizip2`, `praeteritum`, `present`, `reflexive`; word: `pos`, `lemma` | must be equal |
| `declension`, `comparison`, `governs`, `audio`, `image` | must be equal when both give them |
| `translations` | per language, different wordings joined with "; " (a wording contained in another is dropped) |
| `notes` | distinct notes joined |
| `examples`, `tags` | union |
| `level` | the lowest |

A contradiction (e.g. `gender: m` vs `gender: f`) is an error that names both
files. Grammar topics, texts, media and exercises belong to one unit: a
duplicate ID there is always an error.

Look up existing words before adding new ones:

```bash
PYTHONPATH=compiler/src python3 -m dekurs_compiler.cli --lookup dürfen
```

(searches IDs, German headwords and translations; `duerfen` finds `dürfen`).
`--verbose` lists the items that were combined.

## 8. Publishing new content

Every push to `main` deploys app + content to GitHub Pages (`pages.yml`).
Content written on a separate `ccr-*` branch (e.g. by a cloud session) is
merged into `main` automatically by `automerge-content.yml`, and then
deployed, when:

1. the branch changes **only** files under `content/`,
2. it merges without conflicts (a new unit in its own folder never
   conflicts),
3. the merged course passes `dekurs-compile --check --strict`.

If any of these fails, nothing is pushed and GitHub notifies you
(Actions → *automerge-content*). The rules for content sessions are in
`CLAUDE.md` at the repository root.

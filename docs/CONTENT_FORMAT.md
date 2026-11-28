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
- **Paths** to media are relative to `content/` (e.g. `media/audio/kaffee.ogg`).
- **Folders**: `content/media/` holds binary files only (audio, images, PDF).
  Item files can live in any other folder; the sample unit uses `vocab/`,
  `grammar/`, `texts/`, `links/` (external media) and `exercises/`.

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
| `course.yaml` | Course structure: levels → units → lessons → item IDs. |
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
```

Fields called `translations` hold the helper-language meaning only (no `de`):

```yaml
translations:
  en: coffee
```

A missing `en` translation is a **warning**, not an error.

## 4. `course.yaml`

```yaml
id: dekurs
title: {de: Deutschkurs, en: German course}
source_locale: de
helper_locales: [en]
levels:
  - id: A1
    units:
      - id: a1-01
        title: {de: Im Café, en: At the café}
        lessons:
          - id: a1-01-l1
            title: {de: Wörter im Café, en: Words in the café}
            items: [noun.kaffee, noun.tee, verb.trinken]
```

Level IDs are CEFR levels: `A1`, `A2`, `B1`, `B2`, `C1`, `C2`.
Every ID listed in `items` must exist. Items that no lesson uses produce a
warning.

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
    Full English translation …
questions:
  - prompt: {de: Was trinkt Anna?, en: What does Anna drink?}
    answer: Einen Kaffee mit Milch.
```

### 5.6 `media`

External resource (video, social network post, web page). Nothing is
downloaded; at build time the compiler can fetch public metadata
(`--online`).

```yaml
id: media.dw-learn-german
type: media
provider: web          # youtube | web | other
url: https://learngerman.dw.com/
title: {de: Deutsch lernen mit der DW, en: Learn German with DW}
segments:              # optional, for audio/video
  - start: "1:05"
    end: "2:30"
    note: {de: Bestellen im Café, en: Ordering in a café}
```

### 5.7 `exercise`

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
├── index.json           one line per item: id, type, headword, level, units
├── units/<unit>.json    unit + lessons + every item it uses
└── media/…              copied media files
```

`content_version` is a hash of all generated files, so the app can detect
changes; every unit and media file is listed with its SHA-256 and size.
The output is deterministic: the same content always gives the same files.

## 7. Publishing new content

Every push to `main` deploys app + content to GitHub Pages (`pages.yml`).
Content written on a separate `ccr-*` branch (e.g. by a cloud session) is
merged into `main` automatically by `automerge-content.yml`, and then
deployed, when:

1. the branch changes **only** files under `content/`,
2. it merges without conflicts — `content/course.yaml` uses git's *union*
   merge (`.gitattributes`), so units appended in parallel by different
   branches are all kept,
3. the merged course passes `dekurs-compile --check --strict`.

If any of these fails, nothing is pushed and GitHub notifies you
(Actions → *automerge-content*). Typical cause: two branches defined the same
item ID (e.g. `verb.duerfen`). Fix: keep one definition — normally the one
at the lower level — and let the other unit reference it by ID.

Tip for content sessions: before adding a word, check whether its ID already
exists (`grep -rn "id: verb.duerfen" content/`) and reuse it.

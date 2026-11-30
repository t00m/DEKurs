# AGENTS.md — DEKurs

Guide for any agent or person working on this repository (Claude Code,
Codex, Cursor, chat assistants, humans). `CLAUDE.md` imports this file.

## 1. What DEKurs is

A personal German course, built by and for one learner:

- **German is always the language being learned.** English is the UI
  language; English and Spanish are the translation ("helper") languages
  (chosen in Settings; Spanish falls back to English where it is missing).
- **Content** is hand-written (often by AI assistants) as Markdown/YAML in
  `content/`, validated and compiled by a Python **compiler** into JSON
  bundles, and shown by a SvelteKit **app** (PWA) with lessons, vocabulary
  flashcards and grammar drills (FSRS spaced repetition).
- **Live site:** https://t00m.github.io/DEKurs/ — GitHub Pages, deployed from
  `main` on every push. App and compiled content are served together
  (`/DEKurs/content/…`). The app works offline after a unit is downloaded.
- **The repository is public.** Everything committed is visible to
  everyone — see §6 *Privacy*.

## 2. Repository map

```
content/                  course source (the only thing content authors touch)
  course.yaml             course metadata + list of levels (rarely changes)
  units/<unit-id>/        one folder per unit
    unit.yaml             level, order, title, lessons → item IDs
    nouns.yaml verbs.yaml words.yaml exercises.yaml
    grammar/*.md texts/*.md links/*.yaml
  media/                  audio/images/PDF (binary files only)
compiler/                 Python 3.11+ package `dekurs_compiler` (pydantic)
  src/dekurs_compiler/    models.py (schemas), loader, validate, merge (duplicate
                          words), privacy (personal-data check), build, cli
  tests/                  pytest
app/                      SvelteKit 3 + Svelte 5 + Vite 8 + TypeScript PWA
  src/lib/content/        sync (download/verify units), IndexedDB (Dexie)
  src/lib/review/         flashcards + FSRS scheduler, review log
  src/lib/drills/         grammar drills + German-aware answer checking
  src/lib/reading/        tap-to-gloss, text lines, speech (Web Speech API)
  src/lib/sync/           progress sync via a private GitHub repo, backup file
  src/lib/dictionary/     Words: dictionary from index.json, part of speech + level
  src/lib/search/         Search: texts and grammar (full text of downloaded units)
  e2e/                    Playwright end-to-end tests (offline flow)
  src/lib/writing/        word-by-word comparison of free-text answers
  src/lib/speaking/       microphone recording, optional speech recognition
  messages/en.json de.json  UI strings (Paraglide)
docs/                     ARCHITECTURE.md, CONTENT_FORMAT.md, ROADMAP.md,
                          CONTENT_PROMPT.md (prompt for external content)
.github/workflows/        content.yml (validate), app.yml (check/test/build),
                          pages.yml (deploy), automerge-content.yml
```

Key documents: [`docs/CONTENT_FORMAT.md`](docs/CONTENT_FORMAT.md) (the
content format, complete), [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md),
[`docs/ROADMAP.md`](docs/ROADMAP.md),
[`docs/CONTENT_PROMPT.md`](docs/CONTENT_PROMPT.md).

## 3. How it fits together

```
content/ ──dekurs-compile──► dist/ (manifest.json, index.json, units/*.json)
                                   │ pages.yml (on push to main)
app/ ──vite build──────────────────┴─► GitHub Pages ──► PWA on phone/Linux
```

- Content branches (`ccr-*`, `claude/*`, `content/*`) that change **only**
  `content/` and pass the strict check are merged into `main` automatically
  (`automerge-content.yml`), which redeploys the site. Branches that also
  change code are left alone — code is reviewed and merged by hand.
- Learning progress lives on the device (IndexedDB), keyed by item ID and
  card kind, and is optionally synced through the learner's own **private**
  progress repository (`logs/<device>/<YYYY-MM>.jsonl`, see
  `docs/ARCHITECTURE.md` §6). That repository is not this one — never commit
  progress or tokens here. **Never rename an item ID** — progress would be lost.

## 4. Commands

```bash
# content (from the repository root)
PYTHONPATH=compiler/src python3 -m dekurs_compiler.cli --check --strict    # validate
PYTHONPATH=compiler/src python3 -m dekurs_compiler.cli --lookup dürfen     # existing word?
PYTHONPATH=compiler/src python3 -m dekurs_compiler.cli --out dist          # build bundles
# (or `pip install -e ./compiler` once, then `dekurs-compile …`)

# compiler tests
cd compiler && PYTHONPATH=src python3 -m pytest -q

# app
cd app && npm ci && npm run check && npm test && npm run build
npm run content && npm run dev      # dev server on :5173, content from ../dist
npm run e2e                         # Playwright: production build + offline flow
```

## 5. Writing content — rules

Read [`docs/CONTENT_FORMAT.md`](docs/CONTENT_FORMAT.md) first. In short:

1. **Start from the latest `main`**: `git fetch origin main && git merge origin/main`.
2. **One unit = one folder**: `content/units/<unit-id>/`. Do not edit
   `content/course.yaml` (it already lists every level, A1–C2) or other
   units' folders.
3. **Unit IDs for new units**: `<level>-<topic>` in lowercase ASCII, e.g.
   `a1-arztbesuch`, `a2-wohnungssuche`, `b1-elternabend`. Descriptive IDs avoid
   collisions when several agents write units in parallel (numbered IDs like
   `a1-05` collide easily). The folder name must equal the ID.
4. **`order`** places the unit within its level: the next free multiple of
   10 — look at the existing `content/units/*/unit.yaml` files
   (`grep -h -A1 '^level:' content/units/*/unit.yaml`). Ties are sorted by
   ID, so a collision is harmless.
5. **Item IDs are global** — `<type>.<slug>`, lowercase ASCII
   (`ä→ae ö→oe ü→ue ß→ss`): `noun.kaffee`, `verb.duerfen`. Before defining
   a word or grammar topic, look it up (`--lookup`, or the published index
   https://t00m.github.io/DEKurs/content/index.json) and **reuse the existing
   ID**. If you define a word that exists elsewhere, the compiler combines
   both definitions when the grammar agrees (gender, plural, verb forms);
   a contradiction is an error. Texts, exercises and lessons are prefixed
   with the unit ID: `text.a1-arztbesuch-termin`,
   `exercise.a1-arztbesuch-cloze-1`, `a1-arztbesuch-l1`. Grammar topics get a
   generic name (`grammar.dativ-praepositionen`) — look them up and reuse
   them: unlike words, two grammar topics with the same ID cannot be combined.
6. **German must be correct.** Check gender, plural and verb forms
   (Duden, DWDS). Declare paradigms explicitly; never guess.
7. **Translations**: every noun/verb/word/text needs an `en` translation.
   Add `es` (Spanish) next to every `en` as well — optional, the app falls
   back to English, but all existing units have it. Grammar explanations
   (Markdown body) are written in English only.
8. **Examples feed drills**: the first example with 3–10 words of each noun,
   verb or word becomes a word-order drill (and a dictation drill on devices
   with German speech); every cloze alternative (`{{einen|nen}}`) is
   accepted. Write natural, unambiguous sentences.
9. **Texts**: give the translation the **same number of lines** as the German
   text (one translated line per line, same speaker labels) — the app then
   offers a line-by-line view. List the text's words in `glossary` — exactly
   the unit's words that appear in the text (the compiler warns about glossary
   words missing from the text and unit words missing from the glossary); every
   word of the unit is tappable in the text, also in inflected forms that
   the data declares (plural, declension, conjugation).
10. **YAML**: quote values containing `,` `?` `:` or quotes inside `{ … }`
   (`{en: "bill, check"}`), or use block style.
11. **Check before pushing** — must print `0 error(s), 0 warning(s)`:
    `PYTHONPATH=compiler/src python3 -m dekurs_compiler.cli --check --strict`
12. **Licence**: content is CC BY-SA 4.0 (`content/LICENSE`). Write your
    own material, or use sources whose licence allows it (CC BY, CC BY-SA,
    public domain) with attribution in the item's `notes`. Names and places
    stay fictional (§6).
13. **Commit only files under `content/`** and push the branch
    (`content/<unit-id>`, or the branch your environment assigns).

A good unit: 3–6 lessons; 20–45 new words (plus reused ones); 1–4 grammar
topics; 1–5 texts (dialogues with questions); 10–30 exercises (cloze,
choice, free text); a final "cheat sheet" lesson with the key phrases.
Look at an existing unit, e.g. `content/units/a1-02/`, before writing.

## 6. Privacy — anonymise everything

The repository and the site are public. Content is often based on real life
(letters from school, club messages, emails, chats). **Before anything is
committed, remove or replace every piece of personal information:**

| Replace | With |
|---|---|
| names of real people (adults, children, teachers, coaches, neighbours) | common invented German names (*Anna, Tom, Frau Becker, Herr Klein*) — consistently within a unit |
| clubs, teams, schools, companies, doctors' practices | generic terms (*der Verein, die Grundschule, die Firma, die Praxis*) or obviously invented names (*TSV Musterstadt*) |
| streets, house numbers, small towns, venues | invented or generic (*Hauptstraße 1, in der Sporthalle*); big cities and countries may stay |
| email addresses, phone numbers, IBANs, licence plates, member or customer numbers | invented placeholders (`max.mustermann@example.com`, `0123 456789`) — tag the item `fictional-contact-data` |
| exact birthdays, ages of identifiable children, health details | leave out, or make generic |
| exact dates of real events | shift them or keep only month/season |

Keep the *language situation* (a parents' evening, a tournament trip, an
appointment) — only the identifying details change. Never quote personal
source text verbatim; rewrite it as course material. The compiler blocks
email addresses, phone numbers and IBANs (`compiler/src/dekurs_compiler/privacy.py`);
names and places cannot be checked automatically — that is the author's job.

## 7. Creating content from other places or agents

### A. Agents with access to this repository (Claude Code, Codex, …)

Follow §5 and §6, create `content/units/<unit-id>/`, run the strict check,
commit only `content/` and push a branch named `content/<unit-id>` (or the
branch your environment assigns — `ccr-*`/`claude/*` in Claude Code cloud
sessions). The branch is merged and deployed automatically if it passes;
otherwise the run fails in *Actions → automerge-content* and nothing changes.

### B. Chat assistants without repository access (Claude Projects, ChatGPT, …)

Use the prompt in [`docs/CONTENT_PROMPT.md`](docs/CONTENT_PROMPT.md). The
assistant reads the format from the links in it and answers with a **unit
package**: every file of the unit, each introduced by a `### FILE:` line.

```
### FILE: content/units/a1-arztbesuch/unit.yaml
```yaml
id: a1-arztbesuch
…
```
### FILE: content/units/a1-arztbesuch/nouns.yaml
…
```

**Importing a unit package** (any agent with repository access — e.g. paste
the package into a Claude Code session and say "Import this DEKurs unit
package"):

1. Update from `main`; check that `content/units/<unit-id>/` does not exist
   yet (if it does, choose another ID and rename all prefixed IDs).
2. Write every `### FILE:` block to its path; refuse paths outside
   `content/units/<unit-id>/`.
3. Re-check §6 yourself — anonymisation is not trusted blindly.
4. Run `--lookup` for the new words; replace duplicates of existing words by
   references to the existing IDs where that is simpler.
5. Run the strict check and fix every error/warning (YAML quoting, unknown
   IDs, missing translations, contradictions with existing words).
6. Commit only `content/` with a message like
   `Add unit a1-arztbesuch "Beim Arzt"` and push (§7A).

### Useful links (public, for agents that can fetch URLs)

- Format: https://raw.githubusercontent.com/t00m/DEKurs/main/docs/CONTENT_FORMAT.md
- This guide: https://raw.githubusercontent.com/t00m/DEKurs/main/AGENTS.md
- Existing items (IDs, headwords, levels): https://t00m.github.io/DEKurs/content/index.json
- Example unit: https://github.com/t00m/DEKurs/tree/main/content/units/a1-02
  (raw files: `https://raw.githubusercontent.com/t00m/DEKurs/main/content/units/a1-02/unit.yaml`,
  `…/nouns.yaml`, `…/verbs.yaml`, `…/words.yaml`, `…/exercises.yaml`,
  `…/grammar/preise-sagen.md`, `…/texts/kaffee-und-kuchen.md`)

## 8. Changing code

- Code branches are reviewed and merged by hand (never pushed to `main`
  without the owner's go-ahead).
- **UI strings**: `app/messages/en.json` **and** `de.json` (Paraglide); no
  hard-coded UI text. German text in the UI gets `lang="de"`.
- **Stored data must stay compatible**: IndexedDB schema changes need a new
  Dexie version; card IDs are `<item id>::<kind>` and the stored card field
  is called `direction` for historical reasons — do not rename either.
- **Base path**: the site lives under `/DEKurs/`; use `resolve()` from
  `$app/paths` for links, never hard-coded `/…` paths (`base` no longer
  exists in SvelteKit 3; derive it from `resolve('/')` if needed).
- **SvelteKit 3**: configuration in `app/vite.config.ts` (`sveltekit({...})`,
  no `svelte.config.js`); imports from `src/lib` use `#lib/…` (not `$lib`);
  `$app/env` (not `$app/environment`); the service worker is
  `src/service-worker/index.ts` and uses `$app/manifest`.
- **Platform calls** (fetch, storage persistence, service worker, secrets)
  go through `app/src/lib/platform`. The sync token is a secret: it is sent
  only to `api.github.com` and never logged, exported or committed.
  Microphone recordings stay in memory only (never stored, synced or
  uploaded); speech recognition is opt-in because the browser may send audio
  to its vendor.
- **Tests**: compiler `pytest`; app `vitest` (`npm test`),
  `svelte-check` (`npm run check`, also compiles the Paraglide messages) and
  Playwright (`npm run e2e`, needs Python with the compiler's dependencies).
- Keep `docs/` and this file up to date when behaviour changes.

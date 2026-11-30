# DEKurs

A German course: hand-written content (`content/`), a Python compiler that
validates it and builds JSON bundles (`compiler/`), and a SvelteKit PWA
(`app/`) deployed with the content to GitHub Pages
(https://t00m.github.io/DEKurs/). German is always the language being
learned; English is the UI and translation language.

Docs: `docs/ARCHITECTURE.md`, `docs/CONTENT_FORMAT.md` (the content format —
read it before writing content), `docs/ROADMAP.md`.

## Adding or changing course content

Several sessions write units in parallel. Follow these rules so that your
branch merges into `main` automatically (`.github/workflows/automerge-content.yml`
merges content-only branches that pass the strict check, then redeploys Pages).

1. **Start from the latest `main`.** Before writing anything:
   `git fetch origin main && git merge origin/main`
   (units added since your session started are then visible to you).

2. **One unit = one folder.** Create everything in
   `content/units/<unit-id>/`:
   - `unit.yaml` — `id` (= folder name), `level` (A1…C2, must be listed in
     `content/course.yaml`), `order` (position within the level: 10, 20, 30 …;
     use the next free multiple of 10 — see the existing `unit.yaml` files),
     `title`, `lessons`.
   - `nouns.yaml`, `verbs.yaml`, `words.yaml`, `exercises.yaml`,
     `grammar/*.md`, `texts/*.md`, `links/*.yaml` as needed.
   - Do **not** edit `content/course.yaml` or other units' folders. A new
     level (e.g. B1) is the only reason to touch `course.yaml`.

3. **Reuse existing words — look them up first.** Item IDs are global
   (`noun.kaffee` is the same word in every unit, and learning progress is
   stored per ID). Before defining a word or grammar topic:
   ```bash
   PYTHONPATH=compiler/src python3 -m dekurs_compiler.cli --lookup dürfen
   ```
   If it exists, just list its ID in your lessons. If you define a word that
   another branch also defines, the compiler combines both definitions as
   long as the grammar agrees (gender, plural, verb forms); notes, examples
   and translations are merged. A contradiction is an error — check
   Duden/DWDS and fix the wrong one.

4. **IDs**: `<type>.<slug>`, lowercase ASCII (`ä→ae, ö→oe, ü→ue, ß→ss`):
   `verb.duerfen`, `noun.strasse`. Texts, grammar, exercises and lessons are
   prefixed with the unit id: `text.a1-05-am-bahnhof`, `exercise.a1-05-cloze-1`,
   `a1-05-l1`. Never rename an existing ID.

5. **Examples feed drills.** The first example with 3–10 words of each noun,
   verb or word becomes a word-order drill, and every cloze alternative
   (`{{einen|nen}}`) is accepted as correct — write natural, unambiguous
   sentences, and give alternatives where German allows several answers.

6. **YAML**: quote values that contain `,` `?` `:` or quotes inside `{ … }`
   (`{en: "bill, check"}`), or use block style.

7. **Check before you push** (must print `0 error(s), 0 warning(s)`):
   ```bash
   PYTHONPATH=compiler/src python3 -m dekurs_compiler.cli --check --strict
   ```

8. **Commit only files under `content/`** and push your branch. Branches that
   change anything else are not merged automatically.

## Changing code (compiler, app, workflows)

- Compiler: `cd compiler && PYTHONPATH=src python3 -m pytest -q`
- App: `cd app && npm ci && npm run check && npm test && npm run build`
- UI strings go in `app/messages/en.json` **and** `de.json` (Paraglide);
  no hard-coded UI text. German text in the UI gets `lang="de"`.
- Code branches are reviewed and merged by hand.

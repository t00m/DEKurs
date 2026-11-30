# DEKurs — Architecture

Status: **phases 0–1 implemented** (content model, compiler, app shell); deployed with **GitHub Pages** once merged to `main`

## 1. Goals and constraints

| Topic | Decision |
|---|---|
| Users | Single user (the author). No accounts, no backend server. |
| Purpose | **Learning only.** Content is authored by hand (editor + git); the app displays lessons and runs exercises. |
| Platforms | Linux desktop, web browser, phone/tablet, **offline** use. |
| Target language | **German** (always the source/canonical text). |
| UI language | English by default; every UI string translatable from day one. |
| Helper (translation) language | English by default; independent of the UI language. |
| Content | New format, stored in `content/` inside this repository (public). |
| Progress | Stored locally per device; synced through a **private** GitHub repo. |
| Hosting | **GitHub Pages**: the PWA and the compiled content at `https://t00m.github.io/DEKurs/`, installed from the browser on Linux and Android. Tauri 2 kept as an optional packaging. See §7. |

## 2. Overview

```
 DEKurs repo (public)
 ├── content/        ← hand-written course (Markdown + YAML)
 ├── compiler/       ← Python: validate + build content bundle
 └── app/            ← SvelteKit + TypeScript PWA
        │
        │ push to main → GitHub Actions (pages.yml):
        │   compile content, check/test/build app, deploy both
        ▼
 GitHub Pages  https://t00m.github.io/DEKurs/
   ├── index.html, _app/…   the app (PWA)
   ├── 404.html             SPA fallback for deep links
   └── content/
       ├── manifest.json    (version, units, hashes)
       ├── units/<id>.json  (one bundle per unit)
       └── media/…          (images, audio, PDF)
        │
        │ same origin — no CORS, one HTTPS site
        ▼
 DEKurs PWA (installed on Linux and Android)
   ├── Service Worker   → offline app shell
   └── IndexedDB        → content, media, settings (+ progress, phase 2)
        │
        │ progress sync (fine-grained token, one repo only)
        ▼
 private repo "dekurs-progress"
```

Key idea: **the content is a build artefact**. The app never parses raw
Markdown/YAML; it downloads validated JSON bundles produced by the compiler.

## 3. Content model (`content/`)

### 3.1 Layout

```
content/
├── course.yaml                 # course metadata + order of levels
├── units/
│   ├── a1-01/
│   │   ├── unit.yaml           # level, order, lessons → item IDs
│   │   ├── nouns.yaml  verbs.yaml  words.yaml  exercises.yaml
│   │   ├── grammar/*.md  texts/*.md  links/*.yaml
│   └── a2-01/ …
└── media/                      # audio, images, PDF (binary only)
```

One folder per unit, so units written in parallel (several sessions/branches)
never edit the same file. Item IDs are global; when two units define the same
word, the compiler combines the definitions if the grammar agrees
(see CONTENT_FORMAT.md §7).

### 3.2 Principles

- **German is canonical.** Every item has a German field; translations are
  attached per locale (`en`, later `es`, …) and never replace it.
- **Paradigms are declared, not computed.** Conjugation tables, plurals and
  declensions are written in the content (German has too many irregularities
  to generate safely). The compiler only checks completeness.
- **Stable IDs.** Every item has a permanent `id` (e.g. `noun.tisch`).
  Progress refers to IDs, so renaming files never loses progress.
- **CEFR level** (`A1`–`C2`) and free **tags** on every item.
- **Unicode NFC** everywhere; correct handling of umlauts and `ß`/`ẞ`;
  German collation (ICU) for sorting.
- **Locale tags** follow BCP 47 (`de`, `de-AT`, `de-CH`, `en`, …).

### 3.3 Item types (first set)

| Type | Key fields (German side) |
|---|---|
| `noun` | lemma, article/gender, plural, declension (optional), audio |
| `verb` | infinitive, separable prefix, auxiliary (haben/sein), Partizip II, Präteritum, present-tense table, irregular forms, reflexive, governed case/preposition |
| `adjective`, `adverb`, `phrase`, … | lemma, comparison forms where relevant |
| `grammar` | explanation (Markdown), examples, linked drills |
| `text` | body (Markdown), glossary links to vocab IDs, audio, questions |
| `media` | external resource (YouTube, social network, web page) + timestamps |
| `exercise` | type, prompt, answer(s), linked item IDs |

Exact schemas: `compiler/src/dekurs_compiler/models.py` (pydantic); human-readable spec: [CONTENT_FORMAT.md](CONTENT_FORMAT.md).

### 3.4 Licensing

- Code: GPL (existing `LICENSE`).
- Content: **CC BY-SA 4.0** (`content/LICENSE`). Only commit material whose
  licence allows it (CC BY, CC BY-SA, public domain), with attribution.

## 4. Content compiler (Python)

Runs locally (`dekurs-compile`) and in GitHub Actions on every push.

1. **Validate** every file against the pydantic schemas; fail with clear
   file/line errors.
2. **Normalise** text (NFC, whitespace), resolve cross-references
   (text → vocab IDs, drills → items).
3. **Enrich external resources at build time** — fetch oEmbed / metadata
   (title, thumbnail, duration) for YouTube and social networks. Browsers
   usually cannot do this themselves because of CORS.
4. **Audio (optional)** — pre-generate pronunciation with **Piper TTS**
   (open source, German voices, runs on Linux). Hand-recorded audio always
   wins over generated audio.
5. **Emit** `manifest.json` (content version + per-file SHA-256) and one JSON
   bundle per unit, plus a search index.
6. **Publish**: the Pages workflow copies the output to `content/` of the site.

## 5. App (SvelteKit + TypeScript PWA)

- **Stack**: SvelteKit 3, Svelte 5, Vite 8, TypeScript 6, Paraglide 2.
  SvelteKit is configured in `app/vite.config.ts` (`sveltekit({...})`; there is
  no `svelte.config.js` any more); app modules are imported as `#lib/…`
  (Node subpath imports, `package.json` → `imports`); the service worker
  lives in `app/src/service-worker/` with its own `tsconfig.json`.

- **Static build** (`adapter-static`, SPA fallback, absolute asset paths), no server-side code.
- **Styling**: plain CSS with design tokens (`app/src/app.css`), light/dark from the system; noun articles coloured by gender (der/die/das) but always shown as text.
- **Offline**: Service Worker caches the app shell; a *Download unit* action
  stores its bundle and media in IndexedDB. Updates are detected by comparing
  `manifest.json` hashes (download only what changed).
- **Base path**: on GitHub Pages the app lives under `/DEKurs/`
  (`BASE_PATH`, set by the workflow). All links use SvelteKit's `resolve()`;
  content is always at `<base>/content/` (also in `vite dev`/`vite preview`).
- **Persistent storage**: after the first download the app calls
  `navigator.storage.persist()` so the browser does not evict downloaded
  content under storage pressure; Settings shows the result.
- **Storage**: IndexedDB (via Dexie) — content (units, media blobs, last
  manifest) and settings; progress tables follow in phase 2. Media is kept in
  IndexedDB too (not Cache Storage), so web and Tauri use the same code.
  Progress is never touched by "delete downloaded content".
- **External media**: `youtube-nocookie.com` embeds / oEmbed HTML; offline
  shows a placeholder with cached title + thumbnail. **No downloading** of
  third-party videos (terms of service).
- **Accessibility**: all German text rendered with `lang="de"` (correct
  hyphenation, screen readers, speech synthesis).

### 5.1 Internationalisation — two separate layers

| Layer | What | How |
|---|---|---|
| UI | menus, buttons, messages | **Paraglide 2** (inlang message format, plurals via `Intl.PluralRules`). Source locale `en`, `de` included. Messages in `app/messages/*.json`; a missing key is a build error. No hard-coded strings. |
| Content | translations of German items | Per-locale fields in content; chosen by the *helper language* setting, independent of the UI language. Missing translation → fall back to `en`, then show German only. |

### 5.2 Exercises

| Type | Approach |
|---|---|
| Vocabulary flashcards | **FSRS** scheduling (`ts-fsrs` 5). Two cards per noun/verb/word: *recognize* (German → meaning) and, once that has graduated, *produce* (meaning → German, with article). Due cards first, then new cards in course order (daily limit, default 10; the learning day starts at 04:00). Self-graded Again/Hard/Good/Easy with the next interval shown on each button. Code: `app/src/lib/review/`. |
| Grammar drills | Generated from the data — article, plural, present tense, Perfekt, declension, word order (from example sentences) — plus the unit exercises (cloze, choice, free text). Each drill is an FSRS card `<item id>::<kind>` in the same review log; kinds are interleaved within a lesson; own daily limit (default 10). Code: `app/src/lib/drills/`. |
| Reading / listening | Tap-to-gloss in texts (forms from the data, longest phrase first; `app/src/lib/reading/gloss.ts`); translation hidden / below / line by line; listening via the device's speech engine (`speech.svelte.ts`, Web Speech API, hidden without a German voice), dictation drill; external audio and YouTube with segments; comprehension questions. |
| Writing / speaking | Free text compared word by word with the model answer (`app/src/lib/writing/compare.ts`, LCS) plus a suggested grade; "Say it" drill and role play with microphone recording (`app/src/lib/speaking/recorder.svelte.ts`, MediaRecorder, recordings in memory only); optional pronunciation check via the Web Speech API recognition (off by default, online). Self-assessment decides the FSRS grade. |

Answer checking (`app/src/lib/drills/check.ts`) is German-aware and strict
about grammar: wrong capitalisation and the standard transcriptions
(ae/oe/ue for ä/ö/ü, ss for ß) are "almost correct" (graded Hard, the right
spelling is shown); a *missing* umlaut is wrong because it is often the
grammar itself (Mutter/Mütter, hatte/hätte); there is no typo tolerance,
because one letter is often the mistake (einen/eine, nimmst/nimmt). The
learner can override with "I was right (typo)".

## 6. Progress and sync

- Every review/answer is an **event** appended to a local log
  (IndexedDB table `reviews`): `{cardId, ts, rating, deviceId}`, where
  `cardId` is `<item id>::recognize|produce`. Table `cards` caches the
  resulting FSRS state; it can always be rebuilt from the log (also done
  when the target retention changes).
- FSRS state is **recomputed from the event log**, so merging devices is
  deterministic.
- Sync target: a private repository of the learner (e.g. `dekurs-progress`),
  file layout `logs/<device_id>/<YYYY-MM>.jsonl` (UTC months, one JSON event
  per line). Each device writes only its own files → **no merge conflicts**.
  Other devices' files are downloaded only when their blob sha changed;
  events are merged by `(deviceId, ts, cardId)` and the cards are rebuilt by
  replaying the whole log (`app/src/lib/sync/progress.ts`).
- Access: GitHub **fine-grained personal access token**, restricted to that
  single repo, permission *Contents: read/write* only. Stored in IndexedDB
  on each device (Tauri: secure storage); revocable at any time.
- Sync works through the GitHub REST API (CORS-enabled) — no server needed:
  `GET /repos/{o}/{r}` (checks: private, push permission), `git/trees`
  (list), `git/blobs` (read), `PUT contents` (write). Public repositories are
  refused. Runs on start, when coming online, 30 s after the last answer and
  on demand (`app/src/lib/sync/`).
- Fallback and backup: export/import of the log as a `.jsonl` file
  (first line is a header `{"format":"dekurs-progress","version":1}`).

## 7. Distribution

Decision (revised): **GitHub Pages is the main distribution**; the Tauri 2
project stays in `app/src-tauri` as an optional native packaging.

| Target | How | Notes |
|---|---|---|
| Android | Open `https://t00m.github.io/DEKurs/` in Chrome → *Install app*. | HTTPS from Pages, so the Service Worker and installation work. No SDK or APK needed. |
| Linux desktop | Same URL in Chromium/Chrome/Firefox → install. | For development: `npm run dev` / `npm run preview` on `localhost`. |
| Android (optional) | **Tauri 2** APK (`npm run tauri android build`). | Built on a machine with the Android SDK/NDK. Its build points `VITE_CONTENT_URL` at the Pages content (`tauri.conf.json` → `beforeBuildCommand`); GitHub Pages allows cross-origin requests. |

Why Pages first: automatic updates on every push to `main`, no toolchain on
the phone side, one origin for app + content. Trade-offs: the site is public
(as is the repository), and browser storage can in principle be evicted —
mitigated by persistent storage and by installing the app.

One-time setup: repository **Settings → Pages → Source: GitHub Actions**.

Consequences for the app code:

- **Platform layer** (`app/src/lib/platform`): `fetch`, Service Worker
  support and persistent storage, with *web* and *Tauri* behaviour. Course
  and exercise code never call browser or Tauri APIs directly.
- **Secrets** (phase 5): IndexedDB on the web, Tauri secure storage
  (e.g. Stronghold) in the APK.
- **Microphone** (phase 6): `getUserMedia` in the browser; the APK needs the
  `RECORD_AUDIO` permission.

## 8. Repository layout (proposal)

```
DEKurs/
├── app/            SvelteKit PWA (+ src-tauri/, optional Tauri packaging)
├── compiler/       Python package (pyproject.toml, pydantic)
├── content/        course source
├── docs/           this documentation
└── .github/workflows/
```

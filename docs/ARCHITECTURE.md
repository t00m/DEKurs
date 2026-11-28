# DEKurs — Architecture

Status: **phases 0–1 implemented** (content model, compiler, app shell); Android APK not yet built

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
| Hosting | No GitHub Pages. Linux desktop: local PWA on `localhost`. Android: **Tauri 2** app. See §7. |

## 2. Overview

```
 DEKurs repo (public)
 ├── content/        ← hand-written course (Markdown + YAML)
 ├── compiler/       ← Python: validate + build content bundle
 └── app/            ← SvelteKit + TypeScript PWA
        │
        │ git push → GitHub Actions runs the compiler
        ▼
 branch "content-dist" (generated, never edited by hand)
   ├── manifest.json        (version, units, hashes)
   ├── units/<id>.json      (one bundle per unit)
   └── media/…              (images, audio, PDF)
        │
        │ fetched over HTTPS (raw.githubusercontent.com, CORS-enabled)
        ▼
 DEKurs PWA (on each device)
   ├── Service Worker   → offline app shell
   ├── IndexedDB        → content + progress
   └── Cache Storage    → media files
        │
        │ progress sync (fine-grained token, one repo only)
        ▼
 private repo "dekurs-progress"
```

Key idea: **the content is a build artefact**. The app never parses raw
Markdown/YAML; it downloads validated JSON bundles produced by the compiler.

## 3. Content model (`content/`)

### 3.1 Layout (proposal)

```
content/
├── course.yaml                 # levels → units → lessons (order, titles)
├── i18n/                       # helper-language translations (optional split)
├── vocab/                      # one file per item (.md) or lists (.yaml)
│   ├── a1-01-nouns.yaml
│   ├── a1-01-verbs.yaml
│   └── a1-01-words.yaml
├── grammar/dativ.md
├── texts/a1-01-im-cafe.md
├── links/dw-learn-german.yaml  # external media (YouTube, web, …)
├── exercises/a1-01.yaml
└── media/
    ├── img/…
    ├── audio/…
    └── pdf/…
```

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
- Content: a separate content licence, e.g. **CC BY-SA 4.0**, in
  `content/LICENSE`. Only commit media that may be published.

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
6. **Publish** to the `content-dist` branch.

## 5. App (SvelteKit + TypeScript PWA)

- **Static build** (`adapter-static`, SPA fallback, absolute asset paths), no server-side code.
- **Styling**: plain CSS with design tokens (`app/src/app.css`), light/dark from the system; noun articles coloured by gender (der/die/das) but always shown as text.
- **Offline**: Service Worker caches the app shell; a *Download unit* action
  stores its bundle in IndexedDB and its media in Cache Storage. Updates are
  detected by comparing `manifest.json` hashes (download only what changed).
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
| Vocabulary flashcards | **FSRS** scheduling (`ts-fsrs`); cards show article, plural, audio; both directions (de→helper, helper→de). |
| Grammar drills | Generated from structured data: choose the article, conjugate, decline by case, fill the gap (cloze), word order. |
| Reading / listening | Tap a word to see its glossary entry; translation on demand; video/audio timestamps; comprehension questions. |
| Writing / speaking | Free text or microphone recording (MediaRecorder); compare with a model answer; **self-assessment** first. Automatic speech recognition / AI feedback is a later, online-only option. |

Answer checking must be German-aware: tolerate optional case-insensitivity
where sensible, accept `ss` for `ß` only when configured, never accept a
wrong umlaut silently (mark as "almost correct").

## 6. Progress and sync

- Every review/answer is an **event** appended to a local log:
  `{item_id, exercise_type, timestamp, rating, device_id}`.
- FSRS state is **recomputed from the event log**, so merging devices is
  deterministic.
- Sync target: private repo `dekurs-progress`, file layout
  `logs/<device_id>/<YYYY-MM>.jsonl`. Each device writes only its own files
  → **no merge conflicts**.
- Access: GitHub **fine-grained personal access token**, restricted to that
  single repo, permission *Contents: read/write* only. Stored in the
  browser's IndexedDB on each device; revocable at any time.
- Sync works through the GitHub REST API (CORS-enabled) — no server needed.
- Fallback: manual export/import of the log as a file.

## 7. Distribution

Decision: **no GitHub Pages; Android via Tauri 2.** The same Svelte build is
used everywhere; only packaging differs.

| Target | How | Notes |
|---|---|---|
| Linux desktop | Built app served on `http://localhost` (static server or systemd user service), installed as a PWA from the browser. | Service Workers are allowed on `localhost`, so offline mode works. A Tauri Linux build (AppImage/deb/rpm) is possible later with no app changes. |
| Android | **Tauri 2** APK wrapping the static build. | The app shell is inside the APK, so no HTTPS hosting and no Service Worker are needed. Content and media are still downloaded and kept in IndexedDB / app storage for offline use. |

Consequences for the app code:

- **Platform layer**: a small TypeScript interface (`storage`, `secrets`,
  `http`, `audio recording`) with a *web* implementation and a *Tauri*
  implementation. Exercise and course logic never call Tauri or browser APIs
  directly.
- **Secrets**: the sync token goes into IndexedDB on the web build and into
  Tauri's secure storage (e.g. Stronghold plugin) on Android.
- **Network**: `raw.githubusercontent.com` and the GitHub REST API both allow
  cross-origin requests, so the same `fetch` code works from `localhost` and
  from the Tauri WebView. Tauri's HTTP plugin is the fallback if needed.
- **Microphone**: Android needs the `RECORD_AUDIO` permission declared in the
  Tauri Android project (phase 6).
- **Building**: the APK needs Rust, the Android SDK and NDK. It is built on
  the developer machine first; a CI job can come later.

## 8. Repository layout (proposal)

```
DEKurs/
├── app/            SvelteKit PWA (+ src-tauri/ for the Android build)
├── compiler/       Python package (pyproject.toml, pydantic)
├── content/        course source
├── docs/           this documentation
└── .github/workflows/
```

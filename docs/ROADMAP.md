# DEKurs — Roadmap

Status: **phase 0 done** (except the content licence); **phase 1 done**; distribution switched to **GitHub Pages**. Each phase ends with something usable.
See [ARCHITECTURE.md](ARCHITECTURE.md) for the design.

## Phase 0 — Content model

- [x] Define item schemas (noun, verb, other words, grammar, text, media, exercise) with pydantic.
- [x] Define `course.yaml` (levels → units → lessons).
- [x] Write one sample **A1 unit** by hand (20 nouns, 7 verbs, 10 words/phrases, 1 grammar topic, 1 text, 1 external link, 6 exercises). A real YouTube video still to be added.
- [x] Compiler: validate, normalise (NFC), resolve references, emit JSON bundles + `manifest.json`.
- [x] GitHub Actions: run the compiler on push; content is deployed with the app to GitHub Pages.
- [ ] Add `content/LICENSE` (content licence) — **to decide**.

**Done when:** a broken content file fails CI with a clear message, and a valid one produces bundles.

## Phase 1 — App shell

- [x] SvelteKit + TypeScript project, static adapter.
- [x] UI internationalisation set up (source locale `en`), no hard-coded strings.
- [x] Settings: UI language, helper language, content source URL.
- [x] Browse course → unit → lesson; render grammar and texts.
- [x] Download a unit for offline use; update by manifest hashes.
- [x] Run locally on Linux (`localhost`), installable as a PWA.
- [x] Platform layer (web implementation) for storage, secrets and HTTP.
- [x] GitHub Pages deployment (`pages.yml`): app + content at `https://t00m.github.io/DEKurs/`, SPA deep links, persistent storage.
- [x] Enable Pages (Settings → Pages → Source: GitHub Actions), merge to `main`.
- [x] Automatic merge + deploy of content-only `ccr-*` branches (`automerge-content.yml`, union merge for `course.yaml`, strict validation).
- [ ] Optional: Tauri 2 APK (project ready in `app/src-tauri`; needs the Android SDK — see `app/README.md`).

**Done when:** a unit can be studied with the network disconnected.

## Phase 2 — Vocabulary flashcards

- [x] Card model from vocab items (both directions, article + plural).
- [x] FSRS scheduling with `ts-fsrs`; daily review queue.
- [x] Local event log in IndexedDB; progress screen.
- [x] Audio playback of recorded files on the card (Piper-generated audio: open decision #3).
- [x] Daily new-card limit and target retention in Settings; per-unit practice and progress; 7-day forecast.

## Phase 3 — Grammar drills

- [x] Article choice, plural, present tense (changing person), Perfekt, declension (nouns with a table), word order (example sentences of 3–10 words).
- [x] Hand-written exercises interactive: cloze (typed gaps, `{{a|b}}` alternatives), choice, free text (compare with the model answer, self-graded).
- [x] German-aware answer checking: capitalisation and ae/oe/ue/ss transcriptions are "almost" (graded Hard); a missing umlaut and every other difference are wrong (no typo tolerance); "I was right" override.
- [x] Drill results feed the same review log and FSRS scheduling (own daily limit of new drills).
- [x] On-screen ä ö ü ß keys.

## Phase 4 — Reading and listening

- [ ] Tap-to-gloss words linked to vocab IDs; translation on demand.
- [ ] External media (YouTube / social networks) with cached metadata and offline placeholder.
- [ ] Timestamped segments; comprehension questions.

## Phase 5 — Sync

- [ ] Private repo `dekurs-progress`; fine-grained token setup screen.
- [ ] Push own device logs / pull others; recompute FSRS state.
- [ ] Manual export/import fallback.

## Phase 6 — Writing and speaking

- [ ] Free-text answers compared with a model answer; self-assessment.
- [ ] Microphone recording, playback next to the model audio.
- [ ] (Later, optional, online-only) speech recognition / AI feedback.

## Open decisions

| # | Topic | Options | Status |
|---|---|---|---|
| 1 | Phone distribution | GitHub Pages / self-hosted HTTPS / Tauri 2 | **Decided: GitHub Pages (PWA)** on Android and Linux; Tauri 2 optional |
| 2 | UI i18n library | Paraglide vs svelte-i18n | **Decided: Paraglide 2** (compile-time, typed messages) |
| 3 | Generated audio | Piper TTS yes/no, which voice | Decide in phase 2 |
| 4 | Additional helper languages | e.g. `es` | Any time; model already supports it |
| 6 | Framework upgrade | SvelteKit 3 / Vite 8 / Paraglide 3 | Built on SvelteKit 2 / Vite 7 / Paraglide 2; upgrade as a separate step |
| 5 | Content licence | CC BY-SA 4.0 / CC BY 4.0 / other | Open |

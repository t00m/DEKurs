# DEKurs — Roadmap

Status: **phase 0 done** except the content licence. Each phase ends with something usable.
See [ARCHITECTURE.md](ARCHITECTURE.md) for the design.

## Phase 0 — Content model

- [x] Define item schemas (noun, verb, other words, grammar, text, media, exercise) with pydantic.
- [x] Define `course.yaml` (levels → units → lessons).
- [x] Write one sample **A1 unit** by hand (20 nouns, 7 verbs, 10 words/phrases, 1 grammar topic, 1 text, 1 external link, 6 exercises). A real YouTube video still to be added.
- [x] Compiler: validate, normalise (NFC), resolve references, emit JSON bundles + `manifest.json`.
- [x] GitHub Actions: run the compiler on push, publish to the `content-dist` branch.
- [ ] Add `content/LICENSE` (content licence) — **to decide**.

**Done when:** a broken content file fails CI with a clear message, and a valid one produces bundles.

## Phase 1 — App shell

- [ ] SvelteKit + TypeScript project, static adapter.
- [ ] UI internationalisation set up (source locale `en`), no hard-coded strings.
- [ ] Settings: UI language, helper language, content source URL.
- [ ] Browse course → unit → lesson; render grammar and texts.
- [ ] Download a unit for offline use; update by manifest hashes.
- [ ] Run locally on Linux (`localhost`), installable as a PWA.
- [ ] Platform layer (web implementation) for storage, secrets and HTTP.
- [ ] Tauri 2 Android project; first APK running the same build.

**Done when:** a unit can be studied with the network disconnected.

## Phase 2 — Vocabulary flashcards

- [ ] Card model from vocab items (both directions, article + plural).
- [ ] FSRS scheduling with `ts-fsrs`; daily review queue.
- [ ] Local event log in IndexedDB; progress screen.
- [ ] Audio playback (recorded or Piper-generated).

## Phase 3 — Grammar drills

- [ ] Article choice, conjugation, declension by case, cloze, word order.
- [ ] German-aware answer checking ("almost correct" for umlaut/ß mistakes).
- [ ] Drill results feed the same event log.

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
| 1 | Phone distribution | GitHub Pages / self-hosted HTTPS / Tauri 2 | **Decided: Tauri 2 for Android**, local PWA on Linux |
| 2 | UI i18n library | Paraglide vs svelte-i18n | Decide in phase 1 |
| 3 | Generated audio | Piper TTS yes/no, which voice | Decide in phase 2 |
| 4 | Additional helper languages | e.g. `es` | Any time; model already supports it |
| 5 | Content licence | CC BY-SA 4.0 / CC BY 4.0 / other | Open |

# DEKurs — Roadmap

Status: **phases 0–8 done**; distribution via **GitHub Pages**. Each phase ends with something usable.
See [ARCHITECTURE.md](ARCHITECTURE.md) for the design.

## Phase 0 — Content model

- [x] Define item schemas (noun, verb, other words, grammar, text, media, exercise) with pydantic.
- [x] Define `course.yaml` (levels → units → lessons).
- [x] Write one sample **A1 unit** by hand (20 nouns, 7 verbs, 10 words/phrases, 1 grammar topic, 1 text, 1 external link, 6 exercises). A real YouTube video still to be added.
- [x] Compiler: validate, normalise (NFC), resolve references, emit JSON bundles + `manifest.json`.
- [x] GitHub Actions: run the compiler on push; content is deployed with the app to GitHub Pages.
- [x] Add `content/LICENSE` — **CC BY-SA 4.0**.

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
- [x] Tauri 2 project removed (the installed PWA covers Android; its Linux dependencies pinned a vulnerable `glib`).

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

- [x] Tap-to-gloss: words and phrases of the unit are recognised in texts, also inflected (forms from the data: plurals, declension, conjugation, Präteritum, Partizip II); a bottom sheet shows meaning, forms, listen and a link to the word.
- [x] Translation on demand: hidden / below / line by line (when the translation has the same number of lines).
- [x] Listening with the device's speech engine (Web Speech API): read a text aloud line by line with the current line highlighted (different voices per speaker), speaker buttons on words, examples, flashcards and questions; voice and speed in Settings; hidden when the device has no German voice. Recorded audio still wins when a unit has it.
- [x] Dictation drill (hear an example sentence, type it), only offered on devices with German speech.
- [x] External audio (`provider: audio`, e.g. a podcast episode) streamed with jump-to-segment buttons; YouTube segments as before; offline placeholder.
- [x] Comprehension questions with show-answer and listen.

## Phase 5 — Sync

- [x] Private progress repository + fine-grained token (one repository, Contents: read & write); setup steps and links in Settings; public repositories are refused.
- [x] Each device writes only `logs/<device>/<YYYY-MM>.jsonl` (no conflicts); other devices' logs are downloaded by blob sha, merged without duplicates, and the schedule is rebuilt from the merged log (identical on all devices).
- [x] Automatic sync on start, when coming online and 30 s after practising; "Sync now"; status (last sync, answers received, files sent, devices).
- [x] Backup: save / load a progress file (`.jsonl`), merged idempotently.
- [x] Token stored only on the device (platform `secrets`), sent only to api.github.com; "Disconnect" deletes it.

## Phase 6 — Writing and speaking

- [x] Free-text answers compared word by word with the model answer (missing / extra words; case and ae/oe/ue/ss transcriptions ignored, missing umlauts count), with a suggested grade; the learner grades.
- [x] "Say it" drill: say an example sentence, record it, play it next to the model voice ("me, then the model"), self-graded; offered only on devices that can record; grading never depends on a working microphone.
- [x] Role play for dialogues: pick a role, the app speaks the other roles and records yours, then plays the whole conversation; option to hide your own lines.
- [x] Optional pronunciation check with the browser's speech recognition (Settings, off by default; online; in Chrome the audio goes to Google): what was understood, compared word by word, with a suggested grade.
- [x] Recordings stay in memory only — never stored, synced or uploaded.

## Phase 7 — Browsing the course

- [x] **Words** (menu): dictionary of every noun, verb and word of the course (from `index.json`, kept offline), A–Z by headword without the article; search in German (umlauts, ae/oe/ue and ß/ss ignored; plurals found) and in the helper language.
- [x] Browse by **part of speech** (nouns, verbs, adjectives, adverbs, …) and **level** with combinable filter chips (`/words?pos=adjective&level=A1`).
- [x] **Levels**: tabs on the Course page (last one remembered) and a page per level (`/level/A1`): units, vocabulary by part of speech, grammar topics, texts.
- [x] An entry of a unit that is not downloaded offers the download.

## Phase 8 — Search and quality

- [x] **Search** (magnifier in the header, `/search?q=`): words, texts and grammar topics in one list; full text (German body, translations, questions, grammar explanations, examples, tables) for units on the device, titles for the others; matches highlighted.
- [x] Compiler check: a text's glossary must match the text (glossary words found in the text; the unit's words in the text listed in the glossary). Existing units fixed.
- [x] End-to-end test (Playwright, `npm run e2e`, CI job `e2e`): download a unit, go offline, read a text with tap-to-gloss, search, practise flashcards; progress survives a reload. Found and fixed: the service worker missed its cache for module scripts when the server sends `Vary: Origin`.
- [x] Spanish (`es`) as a helper language: every existing unit translated (titles, words, examples, texts, questions, exercises); grammar explanations stay in English. Choose it in Settings → helper language.

## Open decisions

| # | Topic | Options | Status |
|---|---|---|---|
| 1 | Phone distribution | GitHub Pages / self-hosted HTTPS / Tauri 2 | **Decided: GitHub Pages (PWA)** on Android and Linux; the Tauri project was removed |
| 2 | UI i18n library | Paraglide vs svelte-i18n | **Decided: Paraglide 2** (compile-time, typed messages) |
| 3 | Generated audio | Piper TTS yes/no, which voice | **Pending a manual listening check** by the owner (see below). Phase 4 uses the device's speech engine; recorded files already take precedence when a unit has them |
| 4 | Additional helper languages | e.g. `es` | **Done: `es`** (all units); grammar explanations stay in English; a Spanish UI is not planned yet |
| 5 | Content licence | CC BY-SA 4.0 / CC BY 4.0 / other | **Decided: CC BY-SA 4.0** (`content/LICENSE`); names and places are fictional |
| 6 | Framework upgrade | SvelteKit 3 / Vite 8 / Paraglide 3 | **Done: SvelteKit 3, Vite 8, TypeScript 6, vitest 5** (Paraglide stays on 2.x) |

### Piper — how to do the manual check (decision 3)

On a Linux machine (not needed for the app itself):

```bash
python3 -m venv ~/piper && . ~/piper/bin/activate
pip install piper-tts
# German voices: https://huggingface.co/rhasspy/piper-voices/tree/main/de/de_DE
# download e.g. de_DE-thorsten-medium.onnx and .onnx.json, then:
echo "Ich hätte gern einen Kaffee, bitte." | piper --model de_DE-thorsten-medium.onnx --output_file test.wav
```

Compare a few sentences with the phone's voice. Check each voice's licence
before publishing audio generated with it. If the quality is good, the
compiler can generate `media/audio/*.ogg` for words and example sentences
(recorded audio already takes precedence over the device voice in the app).

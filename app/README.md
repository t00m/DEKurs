# DEKurs app

SvelteKit + TypeScript single-page app (PWA), deployed together with the
compiled course to **GitHub Pages**: `https://t00m.github.io/DEKurs/`.
Design: [`docs/ARCHITECTURE.md`](../docs/ARCHITECTURE.md).

## Use it (phone and Linux)

1. Once: repository **Settings → Pages → Source: GitHub Actions**.
2. Merge to `main` → the `pages` workflow compiles the content, checks and
   builds the app, and deploys both.
3. Open `https://t00m.github.io/DEKurs/`:
   - **Android (Chrome)**: menu ⋮ → *Install app* / *Add to home screen*.
   - **Linux (Chromium/Chrome)**: install icon in the address bar.
     Firefox works as a normal tab.
4. Download the units you want. After that the app works offline.
   Settings shows whether the browser has granted persistent storage
   (it then will not delete downloaded content when space runs low).

Every push to `main` updates the site; the app shows *Update available* for
changed units.

## Sync between phone and computer (optional)

Settings → *Sync between devices*:

1. Create a **private** repository on GitHub, e.g. `dekurs-progress`
   (empty is fine).
2. Create a **fine-grained token** (GitHub → Settings → Developer settings →
   Personal access tokens → Fine-grained): *Only select repositories* → the
   progress repository; *Repository permissions* → *Contents: Read and write*.
3. Enter `owner/name` and the token on each device.

Each device writes its own log (`logs/<device>/<month>.jsonl`); the app merges
the logs of all devices, so progress is the same everywhere. *Backup* saves or
loads the same log as a file, without GitHub.

## Develop locally

Requirements: Node.js 22+, Python 3.11+ with the content compiler
(`../compiler`, see its README).

```bash
cd app
npm install
npm run content     # compile ../content into ../dist (needs dekurs-compile)
npm run dev         # http://localhost:5173
```

The dev server serves `../dist` under `/content/` — the same place it has on
GitHub Pages. Edit content, run `npm run content` again and press **Update**
in the app.

Production build locally:

```bash
npm run build && npm run preview          # http://localhost:4173 (offline mode works on localhost)
npm run build:pages                       # same build as GitHub Pages, under /DEKurs/
```

## Checks

```bash
npm run check   # Paraglide compile + svelte-check (TypeScript + Svelte)
npm test        # unit tests (vitest)
```

## UI translations

UI strings live in `messages/<locale>.json` (Paraglide, inlang message
format). English (`en`) is the source; German (`de`) is included.
To add a language: add it to `project.inlang/settings.json` → `locales` and
create `messages/<locale>.json` with the same keys. A key used in code but
missing from the messages is a build error.

Course content translations (the language shown next to German) are separate:
they come from the content (`translations:` fields) and are chosen in
**Settings → Translation language**.

## Optional: native Android app (Tauri 2)

Not needed when you use the installed PWA. The Tauri project is kept in
`src-tauri/` in case a native APK is wanted later (e.g. secure storage for
the sync token). Its build reads content from GitHub Pages
(`tauri.conf.json` → `beforeBuildCommand`).

One-time setup on your machine:

1. Rust: `curl --proto '=https' --tlsv1.2 -sSf https://sh.rustup.rs | sh`
2. Android Studio → SDK Manager: SDK Platform, Platform-Tools,
   **NDK (Side by side)**, Command-line Tools.
3. Environment (adjust paths/version):
   ```bash
   export JAVA_HOME=/opt/android-studio/jbr
   export ANDROID_HOME=$HOME/Android/Sdk
   export NDK_HOME=$ANDROID_HOME/ndk/<version>
   rustup target add aarch64-linux-android armv7-linux-androideabi i686-linux-android x86_64-linux-android
   ```
4. `npm run tauri android init`

Then `npm run tauri android dev` (phone/emulator, live reload) or
`npm run tauri android build -- --apk`.

A Tauri Linux build (`npm run tauri build`) needs the WebKitGTK development
packages (e.g. `webkit2gtk4.1-devel` on Fedora/RHEL).

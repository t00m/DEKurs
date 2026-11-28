# DEKurs app

SvelteKit + TypeScript single-page app. The same build runs as a PWA on
Linux (`localhost`) and inside **Tauri 2** on Android.
Design: [`docs/ARCHITECTURE.md`](../docs/ARCHITECTURE.md).

## Requirements

- Node.js 22+ and npm
- Python 3.11+ with the content compiler (`../compiler`, see its README)
- Android only: Rust, Android Studio (SDK + NDK), Java 17 — see below

```bash
cd app
npm install
```

## Run on Linux (development)

```bash
npm run content     # compile ../content into ../dist (needs dekurs-compile)
npm run dev         # http://localhost:5173 — content is read from ../dist
```

`npm run dev` serves `../dist` under `/content-dev/`, so you can edit content,
run `npm run content` again and press **Update** in the app.

## Use it every day on Linux (offline-capable PWA)

```bash
npm run content
npm run build:local    # production build, reads content from ../dist
npm run preview        # http://localhost:4173
```

Open `http://localhost:4173` in Chromium/Chrome/Firefox → **Install app**.
Download the units you want; after that the app works without network
(Service Worker for the app shell, IndexedDB for content).

`npm run build` (without `:local`) uses the published content on GitHub
(`content-dist` branch, see `.env.production`). That branch only exists after
the content workflow has run on `main`. The source can also be changed at
runtime in **Settings → Content source**.

## Android (Tauri 2)

One-time setup on your machine (not possible in CI yet):

1. Install Rust: `curl --proto '=https' --tlsv1.2 -sSf https://sh.rustup.rs | sh`
2. Install Android Studio → SDK Manager: Android SDK Platform, Platform-Tools,
   **NDK (Side by side)**, Command-line Tools.
3. Environment (adjust paths/version):
   ```bash
   export JAVA_HOME=/opt/android-studio/jbr
   export ANDROID_HOME=$HOME/Android/Sdk
   export NDK_HOME=$ANDROID_HOME/ndk/<version>
   rustup target add aarch64-linux-android armv7-linux-androideabi i686-linux-android x86_64-linux-android
   ```
4. Generate the Android project (creates `src-tauri/gen/android`):
   ```bash
   npm run tauri android init
   ```

Then:

```bash
npm run tauri android dev      # run on a connected phone / emulator, live reload
npm run tauri android build -- --apk   # release APK in src-tauri/gen/android/app/build/outputs/apk
```

During `android dev` the app reads content from the dev server (`../dist`).
A release APK reads from `VITE_CONTENT_URL` in `.env.production`; for a
phone without published content, set **Settings → Content source** to a URL
the phone can reach.

Linux desktop builds with Tauri (`npm run tauri build`) need the WebKitGTK
development packages (e.g. `webkit2gtk4.1-devel` on Fedora/RHEL). Optional:
the PWA above is enough on Linux.

## Checks

```bash
npm run check   # svelte-check (TypeScript + Svelte)
npm test        # unit tests (vitest)
```

## UI translations

UI strings live in `messages/<locale>.json` (Paraglide, inlang message
format). English (`en`) is the source; German (`de`) is included.
To add a language: add it to `project.inlang/settings.json` → `locales`,
create `messages/<locale>.json` with the same keys, done — a missing key in
code is a build error.

Course content translations (the language shown next to German) are separate:
they come from the content (`translations:` fields) and are chosen in
**Settings → Translation language**.

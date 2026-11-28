// See https://svelte.dev/docs/kit/types#app.d.ts
declare global {
  namespace App {}
}

interface ImportMetaEnv {
  readonly VITE_CONTENT_URL?: string;
}

export {};

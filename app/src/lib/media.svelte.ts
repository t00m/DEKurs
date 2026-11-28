import { db } from '$lib/content/db';

/** Object URL for a downloaded media file (audio, image), revoked when no longer used. */
export function useMediaUrl(getPath: () => string | undefined) {
  let url = $state<string | undefined>(undefined);

  $effect(() => {
    const path = getPath();
    url = undefined;
    if (!path) return;
    let objectUrl: string | undefined;
    let cancelled = false;
    db()
      .media.get(path)
      .then((m) => {
        if (cancelled || !m) return;
        objectUrl = URL.createObjectURL(m.blob);
        url = objectUrl;
      });
    return () => {
      cancelled = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  });

  return {
    get url() {
      return url;
    }
  };
}

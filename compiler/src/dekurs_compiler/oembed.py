"""Optional build-time metadata for external media (oEmbed).

Browsers usually cannot call oEmbed endpoints themselves (CORS), so the
compiler fetches title/thumbnail once and stores them in the bundle.
"""

from __future__ import annotations

import json
import urllib.parse
import urllib.request
from typing import Callable

ENDPOINTS = {
    "youtube": "https://www.youtube.com/oembed?format=json&url={url}",
}
KEEP = ("title", "author_name", "thumbnail_url", "provider_name")
USER_AGENT = "dekurs-compiler/0.1"

Fetcher = Callable[[str], dict]


def http_fetch(url: str, timeout: float = 10.0) -> dict:
    req = urllib.request.Request(url, headers={"User-Agent": USER_AGENT})
    with urllib.request.urlopen(req, timeout=timeout) as resp:  # noqa: S310 (https only)
        return json.load(resp)


def fetch_meta(provider: str, url: str, fetch: Fetcher = http_fetch) -> dict[str, str]:
    """Return selected oEmbed fields, or {} if the provider has no endpoint."""
    template = ENDPOINTS.get(provider)
    if template is None:
        return {}
    data = fetch(template.format(url=urllib.parse.quote(url, safe="")))
    return {k: str(data[k]) for k in KEEP if data.get(k)}

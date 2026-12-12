"""Finds the built UI's files on disk and decides how long browsers may keep them."""
import re
from pathlib import Path, PurePosixPath

INDEX_FILE = "index.html"
# Backslashes and colons let Windows read a URL as a network share or another drive. Just resolving \\host\share
# makes Windows log in to that host, so such paths are refused before any file call.
NOT_A_WEB_PATH = re.compile(r"[\\:\x00-\x1f]")
API_PREFIX = "/api/"
HASHED_ASSETS_PREFIX = "/assets/"
# Vite puts a content hash in every file name under /assets/, so a new build always means a new URL.
CACHE_FOREVER = "public, max-age=31536000, immutable"
# Everything else is either the page shell (must pick up new builds) or private network data.
NO_STORE = "no-store"

# Windows sometimes maps .js to text/plain in the registry, which breaks ES modules, so we don't ask it.
CONTENT_TYPES = {
    ".html": "text/html; charset=utf-8",
    ".css": "text/css; charset=utf-8",
    ".js": "text/javascript; charset=utf-8",
    ".json": "application/json",
    ".txt": "text/plain; charset=utf-8",
    ".svg": "image/svg+xml",
    ".png": "image/png",
    ".ico": "image/x-icon",
    ".woff2": "font/woff2",
}


def cache_control_for(url_path: str) -> str:
    return CACHE_FOREVER if url_path.startswith(HASHED_ASSETS_PREFIX) else NO_STORE


class StaticFiles:
    """Resolves URL paths to files inside the web root, refusing anything outside it."""

    def __init__(self, root: Path):
        self._root = root.resolve()

    def find(self, url_path: str) -> Path | None:
        if NOT_A_WEB_PATH.search(url_path):
            return None
        relative = url_path.lstrip("/") or INDEX_FILE
        candidate = (self._root / relative).resolve()
        inside_root = candidate.is_relative_to(self._root)
        return candidate if inside_root and candidate.is_file() and candidate.suffix in CONTENT_TYPES else None

    def page(self, url_path: str) -> Path | None:
        """The app shell for a client-side route like /devices, so reloading or bookmarking a page works."""
        if url_path.startswith(API_PREFIX) or PurePosixPath(url_path).suffix:
            return None
        return self.find(INDEX_FILE)

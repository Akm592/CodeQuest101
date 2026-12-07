"""The site's own visualizers and articles, so chat answers can link to them.

A hand-built page is checked, interactive and free to show, so when an answer
is about something the site already teaches, linking to it beats generating a
trace. The list is a copy of the frontend catalogue (app/data/site_pages.json),
kept in sync by frontend/src/lib/sitePages.test.ts.
"""

import json
from pathlib import Path
from typing import Dict, List, Optional

_PATH = Path(__file__).resolve().parents[1] / "data" / "site_pages.json"

# A page may be linked under an answer at most this many times.
MAX_PAGE_LINKS = 2


def _load() -> Dict[str, Dict[str, str]]:
    pages = json.loads(_PATH.read_text(encoding="utf-8"))
    return {page["key"]: page for page in pages}


PAGES: Dict[str, Dict[str, str]] = _load()


def find_page(key: str) -> Optional[Dict[str, str]]:
    """Return the page with this key, or None for a key the model made up."""
    return PAGES.get(key)


def _first_sentence(text: str, limit: int = 110) -> str:
    sentence = text.split(". ")[0].rstrip(".")
    return sentence if len(sentence) <= limit else sentence[: limit - 1].rstrip() + "…"


def page_list_text() -> str:
    """One line per page, for the tutor prompt: key, title and what it covers."""
    return "\n".join(
        f"- {key}: {page.get('seoTitle') or page['title']} ({_first_sentence(page['description'])})"
        for key, page in PAGES.items()
    )


def page_suggestion_title(page: Dict[str, str]) -> str:
    """Return the button text: "Open the interactive page: …" or "Read the article: …"."""
    if page["key"].startswith("article:"):
        return f"Read the article: {page['title']}"
    return f"Open the interactive page: {page['title']}"


def valid_keys(keys: List[str]) -> List[str]:
    """Keep known keys in order, without repeats, capped."""
    out: List[str] = []
    for key in keys:
        if key in PAGES and key not in out:
            out.append(key)
    return out[:MAX_PAGE_LINKS]

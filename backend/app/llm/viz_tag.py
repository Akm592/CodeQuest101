"""Strip the tutor's invisible markers from a streamed answer.

The tutor ends an answer with markers the user never sees (see
VIZ_MARKER_RULE and PAGE_MARKER_RULE in app/llm/prompts.py):

* ``<viz/>`` when a step-by-step trace would help;
* ``<page key="pVsNp"/>`` when one of the site's own pages teaches the topic.

A marker arrives inside the stream like any other text, possibly split across
chunks ("<pa" + "ge key=" + ...), and must never reach the user or the
database. So text is passed through as it arrives, except for a tail that could
still turn into a marker, which is held until the next chunk settles it. An
ordinary "<" in code (``a < b``, ``vector<int>``, ``<pre>``) is released as soon
as the next characters rule a marker out.
"""

import re
from typing import List

# Tolerate the obvious variants a model might write.
_VIZ = re.compile(r"<viz\s*/?>", re.IGNORECASE)
_PAGE = re.compile(r"""<page\s+key\s*=\s*["']([\w:.\-]+)["']\s*/?>""", re.IGNORECASE)
# Tails that could still become a marker once more text arrives.
_VIZ_PARTIAL = re.compile(r"<(?:v(?:i(?:z\s*/?)?)?)?", re.IGNORECASE)
_PAGE_PARTIAL = re.compile(
    r"""<(?:p(?:a(?:g(?:e(?:\s+(?:k(?:e(?:y(?:\s*(?:=\s*(?:["'][\w:.\-]*(?:["']\s*/?)?)?)?)?)?)?)?)?)?)?)?)?""",
    re.IGNORECASE,
)


class VizTagFilter:
    """Feed streamed chunks; get back displayable text, and the markers seen."""

    def __init__(self) -> None:
        """Start with nothing held and no marker seen."""
        self._held = ""
        self.found = False
        self.pages: List[str] = []

    def feed(self, chunk: str) -> str:
        """Return the part of this chunk that is safe to show now."""
        text = self._held + chunk
        self._held = ""

        if _VIZ.search(text):
            self.found = True
            text = _VIZ.sub("", text)
        for key in _PAGE.findall(text):
            if key not in self.pages:
                self.pages.append(key)
        text = _PAGE.sub("", text)

        cut = text.rfind("<")
        if cut != -1:
            tail = text[cut:]
            if _VIZ_PARTIAL.fullmatch(tail) or _PAGE_PARTIAL.fullmatch(tail):
                self._held = tail
                text = text[:cut]
        return text

    def finish(self) -> str:
        """Release whatever is held: the stream ended, so it was never a marker."""
        rest, self._held = self._held, ""
        return rest

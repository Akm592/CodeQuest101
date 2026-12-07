"""The list of the site's own pages the tutor may link to."""

from app.llm import site_pages
from app.llm.prompts import CS_TUTOR_PROMPT


def test_the_list_loads_with_visualizers_and_articles():
    assert site_pages.find_page("pVsNp")["path"] == "/visualize/pVsNp"
    assert any(key.startswith("article:") for key in site_pages.PAGES)


def test_made_up_and_repeated_keys_are_dropped_and_capped():
    assert site_pages.valid_keys(["nope", "pVsNp", "pVsNp", "graph", "heap"]) == ["pVsNp", "graph"]


def test_the_tutor_sees_every_page_key():
    for key in site_pages.PAGES:
        assert f"- {key}: " in CS_TUTOR_PROMPT
    assert '<page key="KEY"/>' in CS_TUTOR_PROMPT


def test_suggestion_titles_name_the_kind_of_page():
    assert site_pages.page_suggestion_title(site_pages.find_page("pVsNp")) == "Open the interactive page: P vs NP"
    article = next(p for k, p in site_pages.PAGES.items() if k.startswith("article:"))
    assert site_pages.page_suggestion_title(article).startswith("Read the article: ")

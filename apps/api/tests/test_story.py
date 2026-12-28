import asyncio
import json

import httpx
import pytest

from providers.sarvam import SarvamProvider
from schemas.comic import GenerateComicRequest
from schemas.document import ContentBlock
from services.comic import ProviderComicScriptPlanner
from services.story import Outline, story_context


def chapter(n):
    return [ContentBlock(
        block_id=f"ch01_p{i:03d}", chapter_index=0, page_number=i,
        type="paragraph", text=f"Event {i} changes the route.",
    ) for i in range(1, n + 1)]


class Embeddings:
    def __init__(self):
        self.batches = []

    async def embed_texts(self, texts):
        self.batches.append(texts)
        return [[0, 1] if "ending" in text else [1, 0] for text in texts]


@pytest.mark.parametrize("count", [2, 9])
def test_story_decides_count_and_uses_late_passages(count):
    assert GenerateComicRequest().max_panels is None
    blocks = chapter(33)
    blocks[-1].text = "x" * 600 + " ending"
    embeddings = Embeddings()

    class Writer:
        provider_name = "sarvam"

        async def generate_json(self, prompt, schema, system_prompt):
            rows = json.loads(prompt.split("SOURCE BLOCKS:\n")[1])
            assert len(rows) == 33
            assert rows[-1]["text"].endswith("ending")
            assert rows[-1]["shift"] == 1
            return schema.model_validate({
                "continuity_bible": {"setting_style": "ink", "summary": "A search"},
                "panels": [
                    {"panel_id": "duplicate", "caption": "The path changes",
                     "significance": "The guide has a new route.",
                     "source_block_ids": [b.block_id], "scene_prompt": "A path"}
                    for b in reversed(blocks[-count:])
                ],
            })

    result = ProviderComicScriptPlanner(Writer(), is_live=True, embedding_provider=embeddings).plan_chapter(
        document_title="Story", chapter_index=0, blocks=blocks, style="editorial_ink",
        target_language="en", max_panels=None,
    )
    assert [len(batch) for batch in embeddings.batches] == [16, 16, 1]
    assert len({p.panel_id for p in result.panels}) == count
    assert result.panels[-1].source_block_ids == ["ch01_p033"]
    assert all(p.significance for p in result.panels)


def test_long_chapter_includes_all_windows_and_rejects_invented_evidence():
    seen = set()
    blocks = chapter(70)
    for block in blocks:
        block.text *= 15

    class Editor:
        invalid = False

        async def generate_json(self, prompt, schema, system_prompt):
            assert schema is Outline
            rows = json.loads(prompt.split("PASSAGE\n")[1].split("\nRetry")[0].split("\nReturn valid")[0])
            seen.update(row["block_id"] for row in rows)
            return schema.model_validate({"beats": [{
                "event": "A change", "significance": "New direction",
                "source_block_ids": ["fake" if self.invalid else rows[-1]["block_id"]],
            }]})

    editor = Editor()
    result, degraded = asyncio.run(story_context(blocks, editor, Embeddings()))
    assert not degraded
    assert seen == {b.block_id for b in blocks}
    assert result[-1]["block_id"] == blocks[-1].block_id
    editor.invalid = True
    with pytest.raises(ValueError, match="unknown passage"):
        asyncio.run(story_context(blocks, editor, Embeddings()))


def test_doc_ai_nested_results_and_embedding_order():
    def handler(request):
        if request.url.path.endswith("/parse"):
            return httpx.Response(200, json={"job_id": "abc"})
        if request.url.path.endswith("/status"):
            return httpx.Response(200, json={"status": "completed"})
        if request.url.path.endswith("/results"):
            return httpx.Response(200, json={"documents": [{"pages": [{
                "page_num": 1, "blocks": [
                    {"reading_order": 2, "text": "They returned."},
                    {"reading_order": 1, "text": "Home", "layout_tag": "section-title",
                     "bbox_norm": [0, 0, 1, 0.1]},
                ],
            }]}]})
        assert request.url.path.endswith("/embeddings")
        return httpx.Response(200, json={"data": [
            {"index": 1, "embedding": [0, 1]}, {"index": 0, "embedding": [1, 0]},
        ]})

    provider = SarvamProvider("test", transport=httpx.MockTransport(handler))
    blocks = asyncio.run(provider.extract_page_blocks(b"png"))
    assert [b.text for b in blocks] == ["Home", "They returned."]
    assert blocks[0].type == "heading"
    assert asyncio.run(provider.embed_texts(["a", "b"])) == [[1, 0], [0, 1]]


def test_missing_turning_point_restored_from_outline(monkeypatch):
    blocks = chapter(40)

    async def outline(*args):
        return [
            {"block_id": "ch01_p001", "text": "The lamp fails — The boat is at risk.", "essential": True},
            {"block_id": "ch01_p040", "text": "The boat lands — The rescue succeeds.", "essential": True},
        ], False

    class IncompleteWriter:
        provider_name = "sarvam"

        async def generate_json(self, prompt, schema, system_prompt):
            return schema.model_validate({
                "continuity_bible": {"setting_style": "ink", "summary": "A rescue"},
                "panels": [{
                    "caption": "Darkness", "significance": "Ships cannot see the coast.",
                    "source_block_ids": ["ch01_p001"], "scene_prompt": "An unlit lamp",
                }],
            })

    monkeypatch.setattr("services.comic.story_context", outline)
    planner = ProviderComicScriptPlanner(IncompleteWriter(), is_live=True, embedding_provider=Embeddings())
    story = planner.plan_chapter(
        document_title="Light", chapter_index=0, blocks=blocks, style="editorial_ink",
        target_language="en", max_panels=None,
    )
    assert story.panels[-1].caption == "The boat lands"
    assert story.panels[-1].significance == "The rescue succeeds."
    assert story.panels[-1].source_block_ids == ["ch01_p040"]


def test_pdf_alignment_preserves_chapter_boundaries(tmp_path):
    import pymupdf
    from providers.base import OCRPageBlock
    from services.story import parse_chapter_pdf

    pdf = tmp_path / "book.pdf"
    with pymupdf.open() as doc:
        doc.new_page()
        doc.new_page()
        doc.save(pdf)

    class DocAI:
        async def parse_document(self, data, filename, mime, language):
            with pymupdf.open(stream=data, filetype="pdf") as selection:
                assert len(selection) == 1
            return {1: [OCRPageBlock(text="Outside this chapter. A ship"),
                        OCRPageBlock(text="arrives. Another chapter.")]}

    block = chapter(2)[1]
    block.text = "A ship arrives."
    result = asyncio.run(parse_chapter_pdf(DocAI(), pdf, [block], "en"))
    assert result[0] is not block
    assert result[0].text == block.text
    assert result[0].block_id == block.block_id


def test_hindi_translation_only_for_untranslated_text():
    from services.story import localize_text

    class Translator:
        async def translate_text(self, text, source_language, target_language):
            assert (text, source_language, target_language) == ("Home", "en", "hi")
            return "घर"

    assert asyncio.run(localize_text(Translator(), "Home", "hi")) == "घर"
    assert asyncio.run(localize_text(Translator(), "घर", "hi")) == "घर"


def test_pdf_alignment_preserves_indic_combining_marks(tmp_path):
    import pymupdf
    from providers.base import OCRPageBlock
    from services.story import parse_chapter_pdf

    pdf = tmp_path / "indic.pdf"
    with pymupdf.open() as doc:
        doc.new_page()
        doc.save(pdf)

    phrase = "हिंदी पठनम् अक्षरः।"

    class DocAI:
        async def parse_document(self, data, filename, mime, language):
            return {1: [OCRPageBlock(text=f"भूमिका। {phrase} समाप्ति।")]}

    block = ContentBlock(
        block_id="ch01_p001", chapter_index=0, page_number=1,
        type="paragraph", text=phrase,
    )
    result = asyncio.run(parse_chapter_pdf(DocAI(), pdf, [block], "hi"))
    assert result[0].text == phrase


def test_localize_text_covers_all_supported_indic_languages():
    from services.story import localize_text

    seen = []

    class Translator:
        async def translate_text(self, text, source_language, target_language):
            seen.append(target_language)
            return f"translated-{target_language}"

    for code in ("mr", "gu", "kn", "pa", "ml", "or"):
        assert asyncio.run(localize_text(Translator(), "Hello", code)) == f"translated-{code}"
    assert seen == ["mr", "gu", "kn", "pa", "ml", "or"]

import asyncio

import pymupdf
import pytest

from schemas.document import ContentBlock
from services.diagrams import Plan, explain
from services.evidence import grounded_citations, incomplete_equation
from services.ingest import clean_and_reflow_text
from services.ocr import RawLayoutBlock
from services.podcast import _ground_paper_turns
from services.research import expand_rows, structure, vector_figures
from services.voice import PodcastTurn


def block(i, text, kind="paragraph", **kwargs):
    return ContentBlock(
        block_id=f"ch01_p{i:03d}",
        chapter_index=0,
        page_number=1,
        text=text,
        type=kind,
        **kwargs,
    )


def test_paper_columns_metadata_and_split_fraction():
    def raw(text, y, x=0.05, size=10):
        return RawLayoutBlock(
            1, 0, "paragraph", text, (x, y, x + 0.4, y + 0.02), font_size=size
        )

    page = [
        raw("A long", 0.02, size=18),
        raw("title", 0.05, size=18),
        raw("Alice Roy\nDepartment of Maths", 0.1),
        raw("Some related work.", 0.19, 0.52),
        raw("Abstract—Question. Result.", 0.2),
        raw("I. INTRODUCTION", 0.3),
        raw("S = w + 2", 0.4),
        raw("α [(x)+] Notes", 0.41),
        raw("II. METHODS", 0.32, 0.52),
    ]
    title, author, items = structure(
        [page], None, None, clean_and_reflow_text, lambda _: False
    )
    assert (title, author) == ("A long title", "Alice Roy")
    assert [b.text for b in items[:3]] == ["Abstract", "Question.", "Result."]
    assert items[4].text == "S = w + (2/α) [(x)₊]"
    assert items[4].type == "equation"
    assert items[-1].chapter_index == 2
    assert items[-2].text == "Some related work."
    assert incomplete_equation("S = w +")
    assert not incomplete_equation(items[4].text)


def test_only_aligned_multiline_rows_expand():
    assert list(expand_rows([["A\nB", "4\n5"], ["single", "two\nlines"]])) == [
        ("A", "4"),
        ("B", "5"),
        ["single", "two\nlines"],
    ]


def test_diagram_crop_needs_a_numbered_caption(tmp_path):
    with pymupdf.open() as document:
        page = document.new_page()
        page.draw_rect((40, 40, 300, 180))
        assert not vector_figures(page, tmp_path, "test")
        page.insert_text((45, 200), "Fig. 1. A process.")
        crops = vector_figures(page, tmp_path, "test")
        assert len(crops) == 1
        assert (tmp_path / crops[0][2].split("/")[-1]).exists()


def test_answer_and_audio_numeric_evidence():
    title = block(1, "Abstract", "heading")
    result = block(2, "Error fell from 10 to 8 (20%).")
    other = block(3, "Testing was simulated.")
    assert grounded_citations(
        "Error fell to 8", [title.block_id, result.block_id], [title, result]
    ) == [result.block_id]
    assert not grounded_citations("Error fell to 4", [result.block_id], [result])
    sample = [(b.block_id, b.type, 1, b.text) for b in (result, other)]
    turns = [
        PodcastTurn(block_id=other.block_id, speaker="Host", text="What changed?"),
        PodcastTurn(
            block_id=other.block_id,
            speaker="Explainer",
            text="Error fell from 10 to 8 (20%).",
        ),
    ]
    assert _ground_paper_turns(turns, sample, result)[1].block_id == result.block_id


def test_research_plan_uses_real_figure_and_rejects_unverified_data():
    class Model:
        value = "8"

        async def generate_json(self, prompt, schema, system_prompt):
            assert schema is Plan and "ch01_p002" in prompt
            return schema.model_validate(
                {
                    "panels": [
                        {
                            "title": "Error",
                            "steps": ["Apply filter", "Measure error"],
                            "caption": f"Error fell from 10 to {self.value} (20%).",
                            "sources": ["ch01_p003", "ch01_p002"],
                            "figure": "ch01_p003",
                        }
                    ]
                }
            )

    model = Model()
    blocks = [
        block(1, "Abstract", "heading"),
        block(2, "Error fell from 10 to 8 (20%)."),
    ]
    figure = block(3, "Fig. 1. Error", "figure", figure_url="/figures/chart.webp")

    def run():
        return asyncio.run(
            explain(model, "test", 0, blocks, [figure], "editorial_ink", "en", 1)
        )

    panel = run().panels[0]
    assert panel.image_url == figure.figure_url
    assert panel.source_block_ids == ["ch01_p002", "ch01_p003"]
    model.value = "999"
    with pytest.raises(ValueError, match="verify diagram"):
        run()

"""Recover the hierarchy of digital research articles before assigning reader IDs."""

import io
import re
import unicodedata
from dataclasses import replace

import pymupdf
from PIL import Image

ABSTRACT = re.compile(r"^abstract\b[\s:—.–-]*", re.IGNORECASE)
SECTION = re.compile(
    r"^(?:[IVX]{1,6}\.\s+|\d{1,2}\.?\s+[A-Z]|APPENDIX\b|REFERENCES$|BIBLIOGRAPHY$)"
)
CAPTION = re.compile(r"^Fig(?:ure)?\.?\s*\d+[.:]", re.IGNORECASE)


def is_article(doc):
    if not len(doc):
        return False
    first = doc[0].get_text()
    return bool(
        re.search(r"(?im)^\s*abstract\b", first)
        and re.search(
            r"(?im)^\s*(?:[IVX]+\.|\d+\.?)?\s*(?:introduction|references|conclusions?)\b",
            first + "\n" + doc[-1].get_text(),
        )
    )


def vector_figures(page, directory, document_id):
    """Crop only diagrams with an adjacent numbered caption, excluding table rules."""
    boxes = []
    captions = [b for b in page.get_text("blocks") if CAPTION.match(b[4].strip())]
    if not captions or not hasattr(page, "cluster_drawings"):
        return boxes
    for i, rect in enumerate(page.cluster_drawings()):
        if rect.width < 90 or rect.height < 42:
            continue
        match = next(
            (
                c
                for c in captions
                if -2 <= c[1] - rect.y1 < 28 and c[0] < rect.x1 and c[2] > rect.x0
            ),
            None,
        )
        if not match:
            continue
        clip = (rect + (-4, -4, 4, 4)) & page.rect
        name = f"diagram_{page.number + 1}_{i}.webp"
        scale = min(2, 2048 / max(clip.width, clip.height))
        pix = page.get_pixmap(
            matrix=pymupdf.Matrix(scale, scale), clip=clip, alpha=False
        )
        with Image.open(io.BytesIO(pix.tobytes("png"))) as im:
            im.save(directory / name, "WEBP", quality=94)
        boxes.append(
            (clip, match[4].strip(), f"/v1/documents/{document_id}/figures/{name}")
        )
    return boxes


def expand_rows(rows):
    """Split collapsed rows only when parallel cell lines agree on row count."""
    for row in rows:
        lines = [(cell or "").splitlines() for cell in row]
        sizes = [len(x) for x in lines if x]
        if len(sizes) >= 2 and min(sizes) == max(sizes) and min(sizes) > 1:
            yield from zip(*(x or [""] * sizes[0] for x in lines))
        else:
            yield row


def page_order(items):
    # Separate column runs at spanning figures, tables and other full-width blocks.
    def flush(group):
        left = [b for b in group if b.bbox[2] <= 0.51]
        right = [b for b in group if b.bbox[0] >= 0.49]
        if any(b.bbox[2] - b.bbox[0] > 0.28 for b in left) and any(
            b.bbox[2] - b.bbox[0] > 0.28 for b in right
        ):
            return sorted(
                group, key=lambda b: ((b.bbox[0] + b.bbox[2]) >= 1, b.bbox[1])
            )
        return group

    group = []
    for item in sorted(items, key=lambda b: b.bbox[1]):
        x, _, r, _ = item.bbox
        if x < 0.46 and r > 0.54:
            yield from flush(group)
            group = []
            yield item
        else:
            group.append(item)
    yield from flush(group)


def structure(pages, title, author, clean, looks_math):
    if not pages or any(b.bbox is None for page in pages for b in page):
        return None
    first = pages[0]
    abstract = next((b for b in first if ABSTRACT.match(b.text.strip())), None)
    if not abstract:
        return None
    before = [
        b
        for b in first
        if b.bbox[3] < abstract.bbox[1] and b.type not in {"figure", "table"}
    ]
    if before:
        largest = max(b.font_size for b in before)
        titles = [b for b in before if b.font_size >= largest * 0.93]
        if largest >= 12:
            title = clean(" ".join(b.text for b in titles))[:512]
            names = []
            for b in before:
                if b in titles:
                    continue
                name = re.split(r"Department|\n", b.text)[0].strip()
                if (
                    (not b.is_italic or "Department" in b.text)
                    and 1 < len(name.split()) <= 6
                    and not re.search(
                        r"@|department|university|institute|college|school|IIIT|laboratory|email|\d",
                        name,
                        re.IGNORECASE,
                    )
                ):
                    names.append(name)
            if names:
                author = ", ".join(dict.fromkeys(names))[:256]
    # Preserve hyphenated compounds observed elsewhere in the same article.
    corpus = " ".join(b.text for page in pages for b in page)
    compounds = {word.lower() for word in re.findall(r"\b\w+-\w+\b", corpus)}

    def compound(match):
        word = "-".join(match.groups())
        return word if word.lower() in compounds else match[0]

    result = []
    chapter = 0
    for number, items in enumerate(pages, 1):
        ordered = list(page_order([b for b in items if b not in before]))
        for b in ordered:
            text = re.sub(
                "[ﬀ-ﬆ]", lambda m: unicodedata.normalize("NFKC", m[0]), b.text
            )
            text = re.sub(r"(\w+)-\n(\w+)", compound, text)
            if b.type in ("figure", "table"):
                result.append(replace(b, text=text, chapter_index=chapter))
                continue
            text = clean(text)
            if not text:
                continue
            if b is abstract:
                result.append(
                    replace(b, type="heading", text="Abstract", chapter_index=0)
                )
                text = ABSTRACT.sub("", text)
                # Keeping sentences separate preserves direct evidence for spoken claims.
                for sentence in re.split(r"(?<=[.!?])\s+(?=[A-Z])", text):
                    if sentence:
                        result.append(
                            replace(b, text=sentence, type="paragraph", chapter_index=0)
                        )
                continue
            kind = "paragraph"
            if (
                len(text) < 128
                and (
                    SECTION.match(text)
                    or text.lower()
                    in {
                        "references",
                        "bibliography",
                        "introduction",
                        "conclusion",
                        "methods",
                        "results",
                        "discussion",
                    }
                )
                and not text.endswith((",", ";"))
                and (
                    text.isupper()
                    or b.is_bold
                    or text.istitle()
                    or re.match(r"^[IVX]+\. ", text)
                )
            ):
                chapter += 1
                kind = "heading"
            elif len(text) < 115 and re.match(
                r"^(?:[A-Z][.)]|\d+\.\d+\.?)\s+[A-Z]", text
            ):
                kind = "heading"
            elif looks_math(text) or (
                len(text) < 240 and "=" in text and re.search(r"\(\d+\)$", text)
            ):
                kind = "equation"
            # Some typeset fractions put the denominator and remaining terms in
            # the following PDF block, directly below the numerator.
            if result and result[-1].page_number == number:
                prev = result[-1]
                frac = re.match(r"^([α-ωA-Za-z])\s*(\[.+?\])(?:\s+|$)(.*)", text)
                if (
                    frac
                    and re.search(r"=.+[+−-]\s*\d+$", prev.text)
                    and abs(prev.bbox[1] - b.bbox[1]) < 0.012
                ):
                    tail = re.sub(r"\)\+", ")₊", frac[2])
                    prev.text = (
                        re.sub(r"(\d+)$", lambda m, denom=frac[1]: f"({m[1]}/{denom})", prev.text)
                        + " "
                        + tail
                    )
                    prev.type = "equation"
                    text = frac[3]
                    kind = "paragraph"
                    if not text:
                        continue
            if (
                result
                and result[-1].type == kind == "paragraph"
                and result[-1].text.endswith("-")
                and text[:1].islower()
            ):
                prev = result[-1]
                prefix, _, stem = prev.text[:-1].rpartition(" ")
                word, _, rest = text.partition(" ")
                joined = stem + "-" + word
                prev.text = (
                    prefix
                    + " "
                    + (joined if joined.lower() in compounds else stem + word)
                ).strip()
                text = rest
                if not text:
                    continue
            result.append(replace(b, text=text, type=kind, chapter_index=chapter))
    return title, author, result


def overview(blocks):
    return bool(
        blocks
        and blocks[0].type == "heading"
        and blocks[0].text.strip().lower() == "abstract"
    )


def comparison(blocks):
    return next(
        (
            b
            for b in blocks
            if b.type == "paragraph"
            and "%" in b.text
            and re.search(
                r"\bfrom .{1,45}? to |\bvs\.|\bcompared (?:to|with)", b.text, re.IGNORECASE
            )
        ),
        None,
    )

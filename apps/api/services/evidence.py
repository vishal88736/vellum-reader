"""Conservative evidence checks shared across generated reading modes."""

import re
import unicodedata


def numbers(text: str) -> set[str]:
    normalized = "".join(
        str(unicodedata.decimal(c)) if c.isdecimal() else c for c in text
    )
    return set(
        re.findall(r"(?<![\w.])\d+(?:[.]\d+)?(?!\w)", normalized.replace("％", "%"))
    )


def grounded_citations(answer: str, cited: list[str], evidence: list) -> list[str]:
    valid = {
        ev.block_id: ev.text
        for ev in evidence
        if ev.type not in ("heading", "header", "footer")
        and not re.match(r"^\s*\[\d+\].*(?:doi:|pp\.|vol\.)", ev.text, re.IGNORECASE)
    }
    nums = {bid: numbers(txt) for bid, txt in valid.items()}
    selected = list(dict.fromkeys(cid for cid in cited if cid in valid))
    claims = numbers(answer)
    missing = claims - set().union(*(nums[cid] for cid in selected))
    # Repair missing numeric citations only within the retrieved evidence.
    while missing:
        pool = [bid for bid in valid if bid not in selected and nums[bid] & missing]
        if not pool:
            return []
        best = max(pool, key=lambda bid: len(nums[bid] & missing))
        selected.append(best)
        missing -= nums[best]
    return selected


def incomplete_equation(text: str) -> bool:
    expr = re.sub(r"\s+\(\d+\)\s*$", "", text.strip()).strip("$ ")
    if re.search(r"[+−*/=×÷^_]$|\\frac\{[^{}]*\}$", expr):
        return True
    # Half-open intervals are valid.
    expr = re.sub(r"[\(\[][^()\[\],]+,[^()\[\],]+[\)\]]", "", expr)
    return any(expr.count(x) != expr.count(y) for x, y in ("()", "[]", "{}"))

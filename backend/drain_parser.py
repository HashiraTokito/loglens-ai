import re
from collections import Counter

# Drain-inspired masking rules: strip noisy runtime variables into <*> wildcards
MASK_PATTERNS = [
    (re.compile(r"\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:?\d{2})?"), "<TIMESTAMP>"),
    (re.compile(r"\b[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}\b"), "<UUID>"),
    (re.compile(r"\b\d{1,3}(?:\.\d{1,3}){3}(?::\d+)?\b"), "<IP>"),
    (re.compile(r"\b0x[0-9a-fA-F]+\b"), "<HEX>"),
    (re.compile(r"\b(?:req|txn|trace|order|user|session|pod|node)[_-]?[a-zA-Z0-9]{4,}\b", re.IGNORECASE), "<ID>"),
    (re.compile(r"\b\d+(?:\.\d+)?\s?(?:ms|s|MB|GB|KB|%)\b"), "<METRIC>"),
    (re.compile(r"\b\d{2,}\b"), "<NUM>"),
]

ERROR_RE = re.compile(r"\b(ERROR|FATAL|CRITICAL|EXCEPTION|OOM|OUTOFMEMORY|TIMEOUT|502|503|504|PANIC|CRASH)\b", re.IGNORECASE)
WARN_RE = re.compile(r"\b(WARN|WARNING|RETRY|SLOW|DEGRADED|THROTTLED)\b", re.IGNORECASE)


def mask_line(line: str) -> str:
    masked = line.strip()
    for pattern, token in MASK_PATTERNS:
        masked = pattern.sub(token, masked)
    return re.sub(r"\s+", " ", masked)


def compress_logs(raw_log: str) -> dict:
    lines = [ln.strip() for ln in raw_log.splitlines() if ln.strip()]
    if not lines:
        return {
            "raw_lines": 0,
            "unique_templates": 0,
            "raw_tokens_est": 0,
            "compressed_tokens_est": 0,
            "token_savings_percent": 0.0,
            "error_count": 0,
            "warn_count": 0,
            "is_healthy": True,
            "compressed_text": "",
            "top_templates": [],
        }

    template_counts = Counter()
    error_count = 0
    warn_count = 0

    for ln in lines:
        if ERROR_RE.search(ln):
            error_count += 1
        elif WARN_RE.search(ln):
            warn_count += 1
        template_counts[mask_line(ln)] += 1

    # Prioritize error/warning templates first, then highest frequency
    sorted_templates = sorted(
        template_counts.items(),
        key=lambda item: (0 if ERROR_RE.search(item[0]) else (1 if WARN_RE.search(item[0]) else 2), -item[1]),
    )

    compressed_lines = [f"[x{count}] {tpl}" for tpl, count in sorted_templates[:40]]
    compressed_text = "\n".join(compressed_lines)

    raw_tokens = max(1, len(raw_log) // 4)
    comp_tokens = max(1, len(compressed_text) // 4)
    savings = round(max(0.0, (1.0 - (comp_tokens / raw_tokens)) * 100.0), 1)

    return {
        "raw_lines": len(lines),
        "unique_templates": len(template_counts),
        "raw_tokens_est": raw_tokens,
        "compressed_tokens_est": comp_tokens,
        "token_savings_percent": savings,
        "error_count": error_count,
        "warn_count": warn_count,
        "is_healthy": (error_count == 0 and warn_count == 0),
        "compressed_text": compressed_text,
        "top_templates": [{"template": t, "count": c} for t, c in sorted_templates[:10]],
    }
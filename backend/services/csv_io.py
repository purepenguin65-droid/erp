from __future__ import annotations

import io
import re

import pandas as pd

_MALFORMED_NEWLINE = re.compile(rb"\r\r\n|\r\n|\r")


def normalize_csv_bytes(content: bytes) -> tuple[bytes, bool]:
    """Normalize broken CSV line endings (e.g. \\r\\r\\n) to Unix newlines."""
    if content.startswith(b"\xef\xbb\xbf"):
        body = content[3:]
        bom = b"\xef\xbb\xbf"
    else:
        body = content
        bom = b""

    had_malformed = b"\r\r\n" in body
    normalized = _MALFORMED_NEWLINE.sub(b"\n", body)
    return bom + normalized, had_malformed


def read_csv_bytes(content: bytes) -> tuple[pd.DataFrame, bool]:
    normalized, had_malformed = normalize_csv_bytes(content)
    df = pd.read_csv(io.BytesIO(normalized), encoding="utf-8-sig")
    df = df.dropna(how="all")
    if not df.empty:
        df = df[~df.apply(lambda row: row.astype(str).str.strip().eq("").all(), axis=1)]
    return df, had_malformed

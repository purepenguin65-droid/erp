from __future__ import annotations

import os
from pathlib import Path

from dotenv import load_dotenv

ROOT_DIR = Path(__file__).resolve().parent.parent
ENV_PATH = ROOT_DIR / ".env"


def load_env() -> None:
    """Always reload .env so key changes apply without a manual server restart."""
    load_dotenv(ENV_PATH, override=True)


def get_gemini_api_key() -> str | None:
    load_env()
    key = os.getenv("GEMINI_API_KEY", "").strip()
    if not key or key == "your_gemini_api_key_here":
        return None
    return key


def gemini_configured() -> bool:
    return get_gemini_api_key() is not None

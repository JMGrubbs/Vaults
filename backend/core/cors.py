from __future__ import annotations

import json
from urllib.parse import urlparse


def normalize_origins(values: list[str]) -> list[str]:
    origins: list[str] = []
    for value in values:
        if not isinstance(value, str) or not value.strip():
            raise ValueError("Each CORS origin must be a non-empty string")
        origin = value.strip().rstrip("/")
        if origin == "*":
            raise ValueError("Wildcard CORS origins are not allowed for credentialed requests")
        parsed = urlparse(origin)
        if (
            parsed.scheme not in {"http", "https"}
            or not parsed.netloc
            or parsed.username
            or parsed.password
            or parsed.path
            or parsed.params
            or parsed.query
            or parsed.fragment
        ):
            raise ValueError(f"Invalid CORS origin: {origin}")
        origins.append(origin)
    if not origins:
        raise ValueError("CORS_ORIGINS must contain at least one origin")
    return list(dict.fromkeys(origins))


def parse_origins(raw_origins: str) -> list[str]:
    raw = raw_origins.strip()
    if not raw:
        raise ValueError("CORS_ORIGINS must contain at least one origin")
    try:
        configured = json.loads(raw)
    except json.JSONDecodeError:
        configured = raw.split(",")
    if isinstance(configured, str):
        configured = configured.split(",")
    if not isinstance(configured, list):
        raise ValueError("CORS_ORIGINS must be comma-separated or a JSON array")
    return normalize_origins(configured)

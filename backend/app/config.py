"""Runtime settings read from environment variables."""

import os
import secrets
from dataclasses import dataclass, field
from pathlib import Path


@dataclass(frozen=True)
class Settings:
    """Settings for one app instance.

    The JWT secret defaults to a random value per process: the database is
    recreated on every start, so sessions never need to outlive the process.
    """

    database_path: Path = Path(os.environ.get("DATABASE_PATH", "prelegal.db"))
    static_dir: Path = Path(os.environ.get("STATIC_DIR", "../frontend/out"))
    jwt_secret: str = field(default_factory=lambda: os.environ.get("JWT_SECRET") or secrets.token_urlsafe(32))
    token_ttl_minutes: int = int(os.environ.get("TOKEN_TTL_MINUTES", "1440"))
    secure_cookies: bool = os.environ.get("SECURE_COOKIES", "false").lower() == "true"

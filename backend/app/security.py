"""Password hashing and session tokens."""

from datetime import UTC, datetime, timedelta

import bcrypt
import jwt

ALGORITHM = "HS256"


def hash_password(password: str) -> str:
    """Return a bcrypt hash of the password."""
    return bcrypt.hashpw(password.encode(), bcrypt.gensalt()).decode()


def verify_password(password: str, password_hash: str) -> bool:
    """Check a password against its bcrypt hash."""
    return bcrypt.checkpw(password.encode(), password_hash.encode())


def create_token(user_id: int, secret: str, ttl_minutes: int) -> str:
    """Create a signed JWT identifying the user."""
    expires = datetime.now(UTC) + timedelta(minutes=ttl_minutes)
    return jwt.encode({"sub": str(user_id), "exp": expires}, secret, algorithm=ALGORITHM)


def read_token(token: str, secret: str) -> int | None:
    """Return the user id from a valid token, or None if it is invalid or expired."""
    try:
        return int(jwt.decode(token, secret, algorithms=[ALGORITHM])["sub"])
    except jwt.InvalidTokenError:
        return None

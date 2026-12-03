"""Sign up, sign in, sign out and current-user endpoints."""

import sqlite3
from typing import Annotated

from fastapi import APIRouter, Cookie, Depends, HTTPException, Request, Response, status
from pydantic import BaseModel, EmailStr, Field, field_validator

from app.config import Settings
from app.db import get_db
from app.security import create_token, hash_password, read_token, verify_password

COOKIE_NAME = "prelegal_session"

# Checked when the email is unknown, so sign-in takes the same time either way.
DUMMY_HASH = hash_password("dummy-password")

router = APIRouter(prefix="/api/auth", tags=["auth"])

Db = Annotated[sqlite3.Connection, Depends(get_db)]


class Credentials(BaseModel):
    """Email and password sent to sign up or sign in."""

    email: EmailStr
    password: str = Field(min_length=8)

    @field_validator("email")
    @classmethod
    def normalize_email(cls, value: str) -> str:
        """Emails are matched case-insensitively."""
        return value.lower()

    @field_validator("password")
    @classmethod
    def fits_bcrypt(cls, value: str) -> str:
        """bcrypt only accepts passwords up to 72 bytes."""
        if len(value.encode()) > 72:
            raise ValueError("password must be at most 72 bytes")
        return value


class User(BaseModel):
    """Public view of a user."""

    id: int
    email: str


def settings_of(request: Request) -> Settings:
    """The settings of the app handling the request."""
    return request.app.state.settings


def cookie_flags(settings: Settings) -> dict:
    """Flags shared by setting and deleting the session cookie."""
    return {"httponly": True, "secure": settings.secure_cookies, "samesite": "lax"}


def start_session(response: Response, settings: Settings, user: User) -> User:
    """Attach a signed session token to the response and return the user."""
    token = create_token(user.id, settings.jwt_secret, settings.token_ttl_minutes)
    response.set_cookie(COOKIE_NAME, token, max_age=settings.token_ttl_minutes * 60, **cookie_flags(settings))
    return user


def current_user(
    request: Request, db: Db, token: Annotated[str | None, Cookie(alias=COOKIE_NAME)] = None
) -> User:
    """FastAPI dependency: the signed-in user, or 401."""
    not_signed_in = HTTPException(status.HTTP_401_UNAUTHORIZED, "Not signed in")
    if token is None:
        raise not_signed_in
    user_id = read_token(token, settings_of(request).jwt_secret)
    if user_id is None:
        raise not_signed_in
    row = db.execute("SELECT id, email FROM users WHERE id = ?", (user_id,)).fetchone()
    if row is None:
        raise not_signed_in
    return User(**row)


@router.post("/signup", status_code=status.HTTP_201_CREATED)
def signup(body: Credentials, request: Request, response: Response, db: Db) -> User:
    """Create an account and sign the new user in."""
    try:
        with db:
            cursor = db.execute(
                "INSERT INTO users (email, password_hash) VALUES (?, ?)",
                (body.email, hash_password(body.password)),
            )
    except sqlite3.IntegrityError:
        raise HTTPException(status.HTTP_409_CONFLICT, "Email already registered")
    return start_session(response, settings_of(request), User(id=cursor.lastrowid, email=body.email))


@router.post("/signin")
def signin(body: Credentials, request: Request, response: Response, db: Db) -> User:
    """Sign in with email and password."""
    row = db.execute("SELECT id, email, password_hash FROM users WHERE email = ?", (body.email,)).fetchone()
    password_ok = verify_password(body.password, row["password_hash"] if row else DUMMY_HASH)
    if row is None or not password_ok:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Invalid email or password")
    return start_session(response, settings_of(request), User(id=row["id"], email=row["email"]))


@router.post("/signout", status_code=status.HTTP_204_NO_CONTENT)
def signout(request: Request, response: Response) -> None:
    """Clear the session cookie."""
    response.delete_cookie(COOKIE_NAME, **cookie_flags(settings_of(request)))


@router.get("/me")
def me(user: Annotated[User, Depends(current_user)]) -> User:
    """Return the signed-in user."""
    return user

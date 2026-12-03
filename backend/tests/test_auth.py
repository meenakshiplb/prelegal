from app.auth import COOKIE_NAME
from app.security import create_token

OTHER_SECRET = "o" * 32
CREDS = {"email": "Ada@Example.com", "password": "correct-horse"}


def signup(client, creds=CREDS):
    return client.post("/api/auth/signup", json=creds)


def test_signup_signs_user_in(client):
    response = signup(client)
    assert response.status_code == 201
    assert response.json()["email"] == "ada@example.com"
    assert "httponly" in response.headers["set-cookie"].lower()
    assert client.get("/api/auth/me").json()["email"] == "ada@example.com"


def test_signup_duplicate_email_conflicts(client):
    signup(client)
    assert signup(client, {**CREDS, "email": "ada@example.com"}).status_code == 409


def test_signup_rejects_invalid_input(client):
    assert signup(client, {"email": "not-an-email", "password": "correct-horse"}).status_code == 422
    assert signup(client, {**CREDS, "password": "short"}).status_code == 422
    assert signup(client, {**CREDS, "password": "x" * 73}).status_code == 422


def test_signin_with_correct_password(client):
    signup(client)
    client.cookies.clear()
    response = client.post("/api/auth/signin", json=CREDS)
    assert response.status_code == 200
    assert client.get("/api/auth/me").status_code == 200


def test_signin_wrong_password_or_unknown_email(client):
    signup(client)
    client.cookies.clear()
    assert client.post("/api/auth/signin", json={**CREDS, "password": "wrong-password"}).status_code == 401
    assert client.post("/api/auth/signin", json={**CREDS, "email": "nobody@example.com"}).status_code == 401


def test_signout_clears_session(client):
    signup(client)
    assert client.post("/api/auth/signout").status_code == 204
    assert client.get("/api/auth/me").status_code == 401


def test_me_requires_valid_token(client):
    assert client.get("/api/auth/me").status_code == 401
    client.cookies.set(COOKIE_NAME, "garbage")
    assert client.get("/api/auth/me").status_code == 401
    client.cookies.set(COOKIE_NAME, create_token(1, OTHER_SECRET, 60))
    assert client.get("/api/auth/me").status_code == 401


def test_me_rejects_expired_token(client, settings):
    user_id = signup(client).json()["id"]
    client.cookies.clear()
    client.cookies.set(COOKIE_NAME, create_token(user_id, settings.jwt_secret, -1))
    assert client.get("/api/auth/me").status_code == 401

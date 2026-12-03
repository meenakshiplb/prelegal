import sqlite3
from contextlib import closing

from fastapi.testclient import TestClient

from app.main import create_app


def test_health(client):
    assert client.get("/api/health").json() == {"status": "ok"}


def test_serves_frontend(client):
    response = client.get("/")
    assert response.status_code == 200
    assert "Prelegal" in response.text


def test_database_recreated_on_startup(settings):
    with TestClient(create_app(settings)) as client:
        client.post("/api/auth/signup", json={"email": "a@example.com", "password": "password1"})
    with TestClient(create_app(settings)):
        with closing(sqlite3.connect(settings.database_path)) as conn:
            count = conn.execute("SELECT COUNT(*) FROM users").fetchone()[0]
    assert count == 0

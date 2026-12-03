import pytest
from fastapi.testclient import TestClient

from app.config import Settings
from app.main import create_app


@pytest.fixture
def settings(tmp_path):
    static = tmp_path / "static"
    static.mkdir()
    (static / "index.html").write_text("<h1>Prelegal</h1>")
    return Settings(database_path=tmp_path / "data" / "test.db", static_dir=static, jwt_secret="s" * 32)


@pytest.fixture
def client(settings):
    with TestClient(create_app(settings)) as client:
        yield client

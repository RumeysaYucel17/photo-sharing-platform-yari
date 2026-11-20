import os
import sys

import numpy as np
import pytest

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

FIXTURES = os.path.join(os.path.dirname(__file__), "fixtures")


def fixture_bytes(name: str) -> bytes:
    with open(os.path.join(FIXTURES, name), "rb") as f:
        return f.read()


class FakeBackend:
    """Model indirmeden API davranışını test etmek için sahte arka uç."""

    name = "fake"

    def __init__(self, faces):
        self.faces = faces
        self.last_shape = None

    def detect(self, img):
        self.last_shape = img.shape
        return self.faces


def unit_vec(seed: int) -> np.ndarray:
    v = np.random.default_rng(seed).normal(size=512).astype(np.float32)
    return v / np.linalg.norm(v)


@pytest.fixture
def fake_client(monkeypatch):
    """Sahte arka uçla çalışan TestClient döndüren fabrika."""
    from fastapi.testclient import TestClient

    import app as face_app

    def make(faces):
        fb = FakeBackend(faces)
        monkeypatch.setattr(face_app, "load_backend", lambda: fb)
        client = TestClient(face_app.app)
        client.__enter__()  # startup olayını çalıştır
        return client, fb

    return make

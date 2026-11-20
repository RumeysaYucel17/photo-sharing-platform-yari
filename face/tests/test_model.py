"""Gerçek model testleri. Model dosyaları yoksa (CI'da indirilmediyse) atlanır."""

import cv2
import numpy as np
import pytest

from conftest import fixture_bytes

pytestmark = pytest.mark.model


@pytest.fixture(scope="module")
def client():
    try:
        from fastapi.testclient import TestClient

        import app as face_app

        c = TestClient(face_app.app)
        c.__enter__()
    except Exception as e:  # model indirilemediyse
        pytest.skip(f"model yüklenemedi: {e}")
    return c


def embed(client, name, mode="photo"):
    r = client.post(f"/embed?mode={mode}", files={"file": (name, fixture_bytes(name), "image/jpeg")})
    assert r.status_code == 200
    return r.json()["faces"]


def test_grup_fotografinda_birden_fazla_yuz(client):
    faces = embed(client, "group.jpg")
    assert len(faces) >= 2
    for f in faces:
        assert abs(np.linalg.norm(f["embedding"]) - 1) < 1e-3


def test_selfie_grup_icindeki_kisiyle_eslesir(client):
    s = np.array(embed(client, "selfie.jpg", "selfie")[0]["embedding"])
    group = [np.array(f["embedding"]) for f in embed(client, "group.jpg")]
    best = max(float(s @ g) for g in group)
    assert 1 - best < 0.58  # API'deki FACE_MATCH_MAX_DISTANCE


def test_farkli_kisi_eslesmez(client):
    # 112x112 sıkı kırpılmış yüz: dedektörün bulabilmesi için kenar boşluğu eklenir
    img = cv2.imdecode(np.frombuffer(fixture_bytes("other.png"), np.uint8), cv2.IMREAD_COLOR)
    img = cv2.copyMakeBorder(cv2.resize(img, (224, 224)), 120, 120, 120, 120, cv2.BORDER_CONSTANT, value=(235, 235, 235))
    buf = cv2.imencode(".jpg", img)[1].tobytes()
    r = client.post("/embed?mode=selfie", files={"file": ("other.jpg", buf, "image/jpeg")})
    faces = r.json()["faces"]
    assert len(faces) == 1
    s = np.array(faces[0]["embedding"])
    group = [np.array(f["embedding"]) for f in embed(client, "group.jpg")]
    best = max(float(s @ g) for g in group)
    assert 1 - best >= 0.58

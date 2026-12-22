"""Yüz servisi HTTP sözleşmesi: sahte arka uçla, model gerekmeden."""

import cv2
import numpy as np
import pytest

from conftest import fixture_bytes, unit_vec


def jpeg(w: int, h: int) -> bytes:
    img = np.full((h, w, 3), 128, dtype=np.uint8)
    ok, buf = cv2.imencode(".jpg", img)
    assert ok
    return buf.tobytes()


def test_health(fake_client):
    client, _ = fake_client([])
    r = client.get("/health")
    assert r.status_code == 200
    assert r.json() == {"ok": True, "backend": "fake", "dim": 512}


def test_bos_dosya_reddedilir(fake_client):
    client, _ = fake_client([])
    r = client.post("/embed", files={"file": ("a.jpg", b"", "image/jpeg")})
    assert r.status_code == 400


def test_bozuk_goruntu_reddedilir(fake_client):
    client, _ = fake_client([])
    r = client.post("/embed", files={"file": ("a.jpg", b"bu bir resim degil", "image/jpeg")})
    assert r.status_code == 400


def test_gecersiz_mod_reddedilir(fake_client):
    client, _ = fake_client([])
    r = client.post("/embed?mode=hepsi", files={"file": ("a.jpg", jpeg(100, 100), "image/jpeg")})
    assert r.status_code == 422


def test_dusuk_skorlu_ve_kucuk_yuzler_elenir(fake_client):
    faces = [
        ([10, 10, 110, 110], 0.95, unit_vec(1)),  # iyi
        ([10, 10, 110, 110], 0.30, unit_vec(2)),  # düşük skor
        ([10, 10, 20, 20], 0.99, unit_vec(3)),  # çok küçük (10 px)
    ]
    client, _ = fake_client(faces)
    r = client.post("/embed", files={"file": ("a.jpg", jpeg(400, 300), "image/jpeg")})
    body = r.json()
    assert r.status_code == 200
    assert len(body["faces"]) == 1
    f = body["faces"][0]
    assert len(f["embedding"]) == 512
    assert abs(np.linalg.norm(f["embedding"]) - 1) < 1e-3
    assert "area" not in f


def test_selfie_modunda_en_buyuk_yuz_secilir(fake_client):
    faces = [
        ([0, 0, 60, 60], 0.9, unit_vec(1)),
        ([100, 100, 300, 300], 0.9, unit_vec(2)),
        ([50, 50, 150, 150], 0.9, unit_vec(3)),
    ]
    client, _ = fake_client(faces)
    r = client.post("/embed?mode=selfie", files={"file": ("a.jpg", jpeg(400, 400), "image/jpeg")})
    body = r.json()
    assert len(body["faces"]) == 1
    assert body["faces"][0]["bbox"] == [100, 100, 300, 300]


def test_buyuk_goruntu_kucultulur_ve_kutular_orijinal_olcege_doner(fake_client):
    # 3200x2400 görüntü MAX_SIDE=1600'e küçültülür (ölçek 0.5); arka ucun verdiği kutu 2 ile çarpılmalı
    client, fb = fake_client([([100, 100, 200, 200], 0.9, unit_vec(1))])
    r = client.post("/embed", files={"file": ("a.jpg", jpeg(3200, 2400), "image/jpeg")})
    body = r.json()
    assert max(fb.last_shape[:2]) == 1600
    assert body["width"] == 3200 and body["height"] == 2400
    assert body["faces"][0]["bbox"] == [200, 200, 400, 400]


def test_gercek_fotograf_cozulur(fake_client):
    client, fb = fake_client([])
    r = client.post("/embed", files={"file": ("g.jpg", fixture_bytes("group.jpg"), "image/jpeg")})
    assert r.status_code == 200
    assert r.json()["faces"] == []
    assert fb.last_shape[2] == 3


def test_model_hatasi_servisi_dusurmez(fake_client, monkeypatch):
    client, fb = fake_client([])

    def patla(img):
        raise RuntimeError("model ici ayrinti")

    monkeypatch.setattr(fb, "detect", patla)
    r = client.post("/embed", files={"file": ("a.jpg", jpeg(100, 100), "image/jpeg")})
    assert r.status_code == 500
    assert r.json() == {"detail": "Yüz tespiti başarısız"}
    assert client.get("/health").status_code == 200


def test_opencv_hatasi_400_doner(fake_client, monkeypatch):
    client, _ = fake_client([])

    def patla(*_):
        raise cv2.error("bozuk veri")

    monkeypatch.setattr(cv2, "imdecode", patla)
    r = client.post("/embed", files={"file": ("a.jpg", b"xx", "image/jpeg")})
    assert r.status_code == 400


def test_soyut_sinif_dogrudan_olusturulamaz():
    import app as face_app

    with pytest.raises(TypeError):
        face_app.FaceBackend()
    assert issubclass(face_app.InsightFaceBackend, face_app.FaceBackend)
    assert issubclass(face_app.SFaceBackend, face_app.FaceBackend)

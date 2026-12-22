"""
Fotoğraf Paylaşım Platformu - Yüz tanıma servisi

Tek görevi: gelen bir fotoğraftaki yüzleri bulup her biri için
L2-normalize edilmiş 512 boyutlu bir vektör (yüz izi) döndürmek.
Arama/eşleştirme PostgreSQL + pgvector tarafında yapılır.

İki arka uç desteklenir (FACE_BACKEND ortam değişkeni):
  - insightface : InsightFace buffalo_l (ArcFace). Çok iyi doğruluk.
                  DİKKAT: hazır modeller yalnızca ticari olmayan kullanım içindir.
  - sface       : OpenCV YuNet (tespit) + SFace (tanıma). Apache-2.0 lisanslı,
                  ticari kullanıma uygun. 128 boyutlu vektör sıfırla 512'ye
                  tamamlanır (kosinüs benzerliği değişmez).
"""

import logging
import os
import time
from abc import ABC, abstractmethod

import cv2
import numpy as np
from fastapi import FastAPI, File, HTTPException, Query, UploadFile

logging.basicConfig(level=logging.INFO)
log = logging.getLogger("face")

BACKEND = os.getenv("FACE_BACKEND", "insightface").lower()
MAX_SIDE = int(os.getenv("FACE_MAX_SIDE", "1600"))  # işlemeden önce küçült
MIN_FACE_PX = int(os.getenv("FACE_MIN_PX", "36"))  # bundan küçük yüzler güvenilmez
MIN_DET_SCORE = float(os.getenv("FACE_MIN_SCORE", "0.6"))
DIM = 512
MODELS_DIR = os.getenv("MODELS_DIR", "/models")


# region OOP - soyutlama (abstraction): soyut üst sınıf
class FaceBackend(ABC):
    """Yüz tanıma modellerinin ortak soyut sınıfı.

    Servisin geri kalanı yalnızca bu arayüzü bilir; hangi modelin çalıştığını bilmez (çok biçimlilik).
    Yeni bir model eklemek için bu sınıftan türetip detect() yazmak yeterlidir.
    """

    name: str

    @abstractmethod
    def detect(self, img: np.ndarray) -> list[tuple[list[float], float, np.ndarray]]:
        """Her yüz için (kutu [x1, y1, x2, y2], güven skoru, 512 boyutlu vektör) döndürür."""


# endregion


# region OOP - kalıtım (inheritance): InsightFace modeli
class InsightFaceBackend(FaceBackend):
    name = "insightface"

    def __init__(self):
        from insightface.app import FaceAnalysis

        model = os.getenv("INSIGHTFACE_MODEL", "buffalo_l")
        self.app = FaceAnalysis(
            name=model,
            root=os.getenv("INSIGHTFACE_HOME", os.path.expanduser("~/.insightface")),
            providers=["CPUExecutionProvider"],
            allowed_modules=["detection", "recognition"],
        )
        self.app.prepare(ctx_id=-1, det_size=(640, 640))

    def detect(self, img: np.ndarray):
        out = []
        for f in self.app.get(img):
            out.append((f.bbox.astype(float).tolist(), float(f.det_score), f.normed_embedding.astype(np.float32)))
        return out


# endregion


# region OOP - kalıtım ve çok biçimlilik (polymorphism): aynı detect(), farklı model
class SFaceBackend(FaceBackend):
    name = "sface"

    def __init__(self):
        det_path = os.path.join(MODELS_DIR, "face_detection_yunet_2023mar.onnx")
        rec_path = os.path.join(MODELS_DIR, "face_recognition_sface_2021dec.onnx")
        for p in (det_path, rec_path):
            if not os.path.exists(p):
                raise RuntimeError(f"Model dosyası bulunamadı: {p} (bkz. face/download_models.sh)")
        self.det = cv2.FaceDetectorYN.create(det_path, "", (320, 320), MIN_DET_SCORE, 0.3, 5000)
        self.rec = cv2.FaceRecognizerSF.create(rec_path, "")

    def detect(self, img: np.ndarray):
        h, w = img.shape[:2]
        self.det.setInputSize((w, h))
        _, faces = self.det.detect(img)
        out = []
        if faces is None:
            return out
        for f in faces:
            x, y, fw, fh = f[:4]
            aligned = self.rec.alignCrop(img, f)
            feat = self.rec.feature(aligned).flatten().astype(np.float32)
            feat /= np.linalg.norm(feat) + 1e-9
            padded = np.zeros(DIM, dtype=np.float32)
            padded[: feat.shape[0]] = feat
            out.append(([float(x), float(y), float(x + fw), float(y + fh)], float(f[-1]), padded))
        return out


# endregion


# region SAFETY - TRY CATCH (Python try except): model yüklenemezse nedeni loglanır
def load_backend() -> FaceBackend:
    t = time.time()
    try:
        b = SFaceBackend() if BACKEND == "sface" else InsightFaceBackend()
    except Exception:
        # Modelsiz servis işe yaramaz: nedeni logla ve çık, Docker yeniden başlatır
        log.exception("Yüz tanıma modeli yüklenemedi: %s", BACKEND)
        raise
    log.info("Yüz tanıma arka ucu hazır: %s (%.1f sn)", b.name, time.time() - t)
    return b


# endregion


app = FastAPI(title="Fotoğraf Paylaşım Platformu yüz servisi")
backend = None


@app.on_event("startup")
def _startup():
    global backend
    backend = load_backend()


# region SAFETY - TRY CATCH (Python try except): bozuk görüntü 400 döner
def decode(data: bytes):
    arr = np.frombuffer(data, dtype=np.uint8)
    # IMREAD_COLOR, EXIF yönünü otomatik uygular (telefon selfie'leri için önemli)
    try:
        img = cv2.imdecode(arr, cv2.IMREAD_COLOR)
    except cv2.error as e:
        log.warning("Görüntü çözülemedi: %s", e)
        img = None
    if img is None:
        raise HTTPException(status_code=400, detail="Görüntü okunamadı")
    h, w = img.shape[:2]
    scale = 1.0
    if max(h, w) > MAX_SIDE:
        scale = MAX_SIDE / max(h, w)
        img = cv2.resize(img, (int(w * scale), int(h * scale)), interpolation=cv2.INTER_AREA)
    return img, scale, w, h


# endregion


@app.get("/health")
def health():
    return {"ok": backend is not None, "backend": getattr(backend, "name", None), "dim": DIM}


@app.post("/embed")
async def embed(
    file: UploadFile = File(...),
    mode: str = Query("photo", pattern="^(photo|selfie)$"),
):
    """
    mode=photo  : fotoğraftaki tüm (yeterince büyük) yüzleri döndürür
    mode=selfie : yalnızca en büyük yüzü döndürür
    """
    data = await file.read()
    if not data:
        raise HTTPException(status_code=400, detail="Boş dosya")
    img, scale, w, h = decode(data)
    t = time.time()
    # region SAFETY - TRY CATCH (Python try except) ve OOP - çok biçimlilik: backend.detect()
    try:
        found = backend.detect(img)
    except Exception as e:
        # Tek bir fotoğraftaki model hatası servisi düşürmez; ayrıntı loga, sade mesaj istemciye
        log.exception("Yüz tespiti başarısız (%dx%d)", w, h)
        raise HTTPException(status_code=500, detail="Yüz tespiti başarısız") from e
    # endregion

    faces: list[dict] = []
    for bbox, score, emb in found:
        x1, y1, x2, y2 = [v / scale for v in bbox]
        size = min(x2 - x1, y2 - y1)
        if score < MIN_DET_SCORE or size < MIN_FACE_PX:
            continue
        faces.append(
            {
                "bbox": [round(x1, 1), round(y1, 1), round(x2, 1), round(y2, 1)],
                "score": round(score, 4),
                "area": (x2 - x1) * (y2 - y1),
                "embedding": [round(float(v), 6) for v in emb],
            }
        )

    if mode == "selfie" and faces:
        faces = [max(faces, key=lambda f: f["area"])]

    for f in faces:
        f.pop("area", None)

    return {
        "backend": backend.name,
        "width": w,
        "height": h,
        "ms": int((time.time() - t) * 1000),
        "faces": faces,
    }

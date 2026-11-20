#!/bin/sh
# Ticari kullanıma uygun (Apache-2.0) OpenCV YuNet + SFace modellerini indirir.
# FACE_BACKEND=sface ile kullanılır.
set -e
DIR="${MODELS_DIR:-/models}"
mkdir -p "$DIR"
BASE="https://github.com/opencv/opencv_zoo/raw/main/models"
[ -f "$DIR/face_detection_yunet_2023mar.onnx" ] || \
  curl -fsSL -o "$DIR/face_detection_yunet_2023mar.onnx" "$BASE/face_detection_yunet/face_detection_yunet_2023mar.onnx"
[ -f "$DIR/face_recognition_sface_2021dec.onnx" ] || \
  curl -fsSL -o "$DIR/face_recognition_sface_2021dec.onnx" "$BASE/face_recognition_sface/face_recognition_sface_2021dec.onnx"
echo "Modeller hazır: $DIR"

"""Face detection and aligned SFace embeddings used by the website brain."""
from pathlib import Path

import cv2
import numpy as np

BRAIN_DIR = Path(__file__).resolve().parent


class FaceEngine:
    def __init__(self):
        detector_path = BRAIN_DIR / "models" / "face_detection_yunet_2023mar.onnx"
        recognizer_path = BRAIN_DIR / "models" / "face_recognition_sface_2021dec.onnx"
        for model in (detector_path, recognizer_path):
            if not model.is_file():
                raise RuntimeError(f"Missing face model inside website/brain/models: {model.name}")
        self.detector = cv2.FaceDetectorYN.create(str(detector_path), "", (320, 320), 0.8)
        self.recognizer = cv2.FaceRecognizerSF.create(str(recognizer_path), "")

    def faces(self, frame: np.ndarray) -> list[tuple[np.ndarray, np.ndarray]]:
        """Return detected boxes and embeddings from each YuNet-aligned face crop."""
        height, width = frame.shape[:2]
        self.detector.setInputSize((width, height))
        _, found = self.detector.detect(frame)
        result = []
        for face in found if found is not None else []:
            aligned = self.recognizer.alignCrop(frame, face)
            embedding = self.recognizer.feature(aligned).flatten()
            norm = np.linalg.norm(embedding)
            if norm > 0:
                result.append((face[:4].astype(int), embedding / norm))
        return result

"""Pure pose and frame quality helpers for guided face enrollment."""
from __future__ import annotations

from dataclasses import dataclass
from typing import Any

import cv2
import numpy as np


@dataclass(frozen=True)
class FrameCheck:
    face_count: int
    pose: str | None
    yaw: float | None
    pitch: float | None
    width: int
    sharpness: float
    brightness: float
    ready: bool


def classify_pose(landmarks: Any, config: dict[str, float]) -> tuple[str, float, float]:
    """Classify YuNet's 5 landmarks; horizontal pose is mirrored for the preview."""
    points = np.asarray(landmarks, dtype=np.float32).reshape(5, 2)
    right_eye, left_eye, nose, right_mouth, left_mouth = points
    eye_mid = (right_eye + left_eye) / 2
    mouth_mid = (right_mouth + left_mouth) / 2
    eye_distance = max(float(np.linalg.norm(right_eye - left_eye)), 1.0)
    face_height = max(float(mouth_mid[1] - eye_mid[1]), 1.0)

    # YuNet sees the unmirrored camera frame. Negating yaw maps it to the student's preview.
    yaw = -float((nose[0] - eye_mid[0]) / eye_distance)
    pitch = float((nose[1] - eye_mid[1]) / face_height)
    yaw_limit = float(config["yaw_threshold"])
    if yaw < -yaw_limit:
        pose = "left"
    elif yaw > yaw_limit:
        pose = "right"
    elif pitch < float(config["pitch_up_max"]):
        pose = "up"
    elif pitch > float(config["pitch_down_min"]):
        pose = "down"
    else:
        pose = "front"
    return pose, yaw, pitch


def check_frame(frame: np.ndarray, detected: Any, config: dict[str, float]) -> FrameCheck:
    rows = [] if detected is None else list(detected)
    if len(rows) != 1:
        return FrameCheck(len(rows), None, None, None, 0, 0.0, 0.0, False)

    face = np.asarray(rows[0], dtype=np.float32)
    x, y, width, height = (int(v) for v in face[:4])
    x0, y0 = max(0, x), max(0, y)
    roi = frame[y0:min(frame.shape[0], y0 + height), x0:min(frame.shape[1], x0 + width)]
    if roi.size == 0:
        return FrameCheck(1, None, None, None, width, 0.0, 0.0, False)

    gray = cv2.cvtColor(roi, cv2.COLOR_BGR2GRAY)
    sharpness = float(cv2.Laplacian(gray, cv2.CV_64F).var())
    brightness = float(gray.mean())
    pose, yaw, pitch = classify_pose(face[4:14], config)
    ready = (
        width >= int(config["min_face_width"])
        and sharpness >= float(config["min_sharpness"])
        and float(config["min_brightness"]) <= brightness <= float(config["max_brightness"])
    )
    return FrameCheck(1, pose, yaw, pitch, width, sharpness, brightness, ready)


def box_iou(a: list[int] | tuple[int, ...], b: list[int] | tuple[int, ...]) -> float:
    ax, ay, aw, ah = a[:4]
    bx, by, bw, bh = b[:4]
    iw = max(0, min(ax + aw, bx + bw) - max(ax, bx))
    ih = max(0, min(ay + ah, by + bh) - max(ay, by))
    intersection = iw * ih
    return intersection / max(1, aw * ah + bw * bh - intersection)

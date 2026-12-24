import sys
import unittest
from pathlib import Path
from unittest.mock import patch

import cv2
import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from pose import check_frame, classify_pose


CONFIG = {
    "min_face_width": 100,
    "min_sharpness": 50.0,
    "min_brightness": 55.0,
    "max_brightness": 215.0,
    "yaw_threshold": 0.12,
    "pitch_up_max": 0.43,
    "pitch_down_min": 0.59,
}


def landmarks(nose_x=50, nose_y=52.5):
    return np.array([
        [40, 40], [60, 40], [nose_x, nose_y], [42, 65], [58, 65],
    ], dtype=np.float32)


def detected(nose_x=50, nose_y=50):
    return np.array([[20, 20, 120, 120, *landmarks(nose_x, nose_y).flatten(), 0.99]], dtype=np.float32)


class PoseTests(unittest.TestCase):
    def test_mirrored_left_and_right_are_student_facing_directions(self):
        self.assertEqual(classify_pose(landmarks(55), CONFIG)[0], "left")
        self.assertEqual(classify_pose(landmarks(45), CONFIG)[0], "right")

    def test_up_down_and_front_pose_limits(self):
        self.assertEqual(classify_pose(landmarks(50, 42), CONFIG)[0], "up")
        self.assertEqual(classify_pose(landmarks(50, 59), CONFIG)[0], "down")
        self.assertEqual(classify_pose(landmarks(), CONFIG)[0], "front")

    def test_no_face_and_two_faces_are_not_ready(self):
        frame = np.zeros((180, 180, 3), dtype=np.uint8)
        self.assertEqual(check_frame(frame, None, CONFIG).face_count, 0)
        self.assertFalse(check_frame(frame, np.vstack([detected(), detected()]), CONFIG).ready)

    def test_blurry_face_is_not_ready(self):
        frame = np.full((180, 180, 3), 130, dtype=np.uint8)
        result = check_frame(frame, detected(), CONFIG)
        self.assertEqual(result.face_count, 1)
        self.assertEqual(result.sharpness, 0)
        self.assertFalse(result.ready)

    def test_save_failure_rolls_back_transaction(self):
        import types
        from fastapi import HTTPException
        import main

        class Cursor:
            def execute(self, *_args):
                pass
            def fetchone(self):
                return ("student-id",)
            def fetchall(self):
                return []
            def executemany(self, *_args):
                raise RuntimeError("simulated insert failure")
            def __enter__(self):
                return self
            def __exit__(self, *_args):
                return False

        class Connection:
            rolled_back = False
            def cursor(self):
                return Cursor()
            def __enter__(self):
                return self
            def __exit__(self, exc_type, *_args):
                self.rolled_back = exc_type is not None
                return False

        connection = Connection()
        psycopg = types.ModuleType("psycopg")
        psycopg.connect = lambda _url: connection
        types_module = types.ModuleType("psycopg.types")
        json_module = types.ModuleType("psycopg.types.json")
        json_module.Jsonb = lambda value: value
        with patch.dict(sys.modules, {"psycopg": psycopg, "psycopg.types": types_module, "psycopg.types.json": json_module}), patch.dict("os.environ", {"DATABASE_URL": "postgresql://test"}):
            with self.assertRaises(HTTPException) as raised:
                main._save_registration_transaction("student-id", "TEST1", [[0.0] * 128])
        self.assertEqual(raised.exception.status_code, 500)
        self.assertTrue(connection.rolled_back)


if __name__ == "__main__":
    unittest.main()

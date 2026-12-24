"""Local FastAPI face-recognition service reusing core.py (FaceEngine, match).

Run from website:
    uvicorn brain.main:app --host 127.0.0.1 --port 8000
"""
import json
import os
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, List

import cv2
import numpy as np
from dotenv import load_dotenv
from fastapi import Depends, FastAPI, File, Form, Header, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from supabase import Client, create_client

BRAIN_DIR = Path(__file__).resolve().parent
from brain.core import FaceEngine
from brain.pose import check_frame

load_dotenv(BRAIN_DIR / ".env")

SUPABASE_URL = os.environ.get("SUPABASE_URL", "").strip()
SUPABASE_SERVICE_ROLE_KEY = os.environ.get("SUPABASE_SERVICE_ROLE_KEY", "").strip()

supabase: Client | None = (
    create_client(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY)
    if SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY
    else None
)
engine = FaceEngine()
MATCH_THRESHOLD = float(os.environ.get("MATCH_THRESHOLD", "0.45"))
MATCH_MARGIN = float(os.environ.get("MATCH_MARGIN", "0.05"))
POSE_CONFIG = json.loads((BRAIN_DIR / "pose_config.json").read_text(encoding="utf-8"))

DEFAULT_ORIGINS = ["http://localhost:5173", "http://127.0.0.1:5173"]
extra_origins = [
    origin.strip().rstrip("/")
    for origin in os.environ.get("FRONTEND_ORIGIN", "").split(",")
    if origin.strip()
]
ALLOWED_ORIGINS = list(dict.fromkeys([*DEFAULT_ORIGINS, *extra_origins]))

app = FastAPI(title="CampusAttend Brain", version="1.0.0")
app.add_middleware(
    CORSMiddleware,
    allow_origins=ALLOWED_ORIGINS,
    allow_credentials=False,
    allow_methods=["POST", "OPTIONS"],
    allow_headers=["Authorization", "Content-Type"],
)


def _get_authenticated_profile(
    authorization: str | None = Header(default=None),
) -> dict[str, Any]:
    if supabase is None:
        raise HTTPException(status_code=503, detail="Supabase environment variables are not configured.")
    if not authorization or not authorization.lower().startswith("bearer "):
        raise HTTPException(status_code=401, detail="Missing Supabase access token.")

    token = authorization.split(" ", 1)[1].strip()
    if not token:
        raise HTTPException(status_code=401, detail="Missing Supabase access token.")

    try:
        user_res = supabase.auth.get_user(token)
    except Exception as exc:
        raise HTTPException(status_code=401, detail="Invalid or expired access token.") from exc

    auth_user = getattr(user_res, "user", None)
    if not auth_user or not getattr(auth_user, "id", None):
        raise HTTPException(status_code=401, detail="Invalid or expired access token.")

    profile_res = (
        supabase.table("users")
        .select("id, role, department_id")
        .eq("id", auth_user.id)
        .maybe_single()
        .execute()
    )
    profile = profile_res.data
    if not profile or not profile.get("role"):
        raise HTTPException(status_code=403, detail="User profile or role not found.")

    return profile


def _decode_image(raw: bytes) -> np.ndarray | None:
    arr = np.frombuffer(raw, dtype=np.uint8)
    if arr.size == 0:
        return None
    return cv2.imdecode(arr, cv2.IMREAD_COLOR)


def _save_registration_transaction(student_id: str, clean_usn: str, embeddings: list[list[float]]) -> None:
    """Replace a student's gallery and status in a single PostgreSQL transaction."""
    database_url = os.environ.get("DATABASE_URL", "").strip()
    if not database_url:
        raise HTTPException(status_code=503, detail="DATABASE_URL is required for atomic face registration saves.")
    try:
        import psycopg
        from psycopg.types.json import Jsonb
    except ImportError as exc:
        raise HTTPException(status_code=503, detail="Install the brain PostgreSQL driver to save face registration.") from exc

    try:
        with psycopg.connect(database_url) as conn:
            with conn.cursor() as cur:
                cur.execute("SELECT id FROM public.students WHERE id = %s FOR UPDATE", (student_id,))
                if cur.fetchone() is None:
                    raise HTTPException(status_code=404, detail="Student no longer exists.")
                cur.execute("SELECT embedding FROM public.face_embeddings WHERE student_id <> %s", (student_id,))
                for (stored_embedding,) in cur.fetchall():
                    other = np.asarray(stored_embedding, dtype=np.float32)
                    if float(np.max(np.asarray(embeddings, dtype=np.float32) @ other)) >= MATCH_THRESHOLD:
                        raise HTTPException(status_code=400, detail="A sample matches another registered student.")
                cur.execute("DELETE FROM public.face_embeddings WHERE student_id = %s", (student_id,))
                cur.executemany(
                    "INSERT INTO public.face_embeddings (student_id, usn, embedding) VALUES (%s, %s, %s)",
                    [(student_id, clean_usn, Jsonb(vec)) for vec in embeddings],
                )
                cur.execute(
                    "UPDATE public.students SET face_registered = TRUE, face_samples_count = %s, face_registered_at = %s WHERE id = %s",
                    (len(embeddings), datetime.now(timezone.utc), student_id),
                )
    except HTTPException:
        raise
    except Exception as exc:
        raise HTTPException(status_code=500, detail="Could not save face registration; previous samples were retained.") from exc


@app.post("/register/check")
async def check_registration_frame(
    image: UploadFile = File(...),
    caller: dict[str, Any] = Depends(_get_authenticated_profile),
):
    if caller.get("role") not in ("super_admin", "admin"):
        raise HTTPException(status_code=403, detail="Only super_admin or department admin can register faces.")
    frame = _decode_image(await image.read())
    if frame is None:
        raise HTTPException(status_code=400, detail="Invalid image file.")
    h, w = frame.shape[:2]
    engine.detector.setInputSize((w, h))
    _, detected = engine.detector.detect(frame)
    checked = check_frame(frame, detected, POSE_CONFIG)
    return {
        "face_count": checked.face_count,
        "box": [int(v) for v in detected[0][:4]] if detected is not None and len(detected) == 1 else None,
        "pose": checked.pose,
        "yaw": checked.yaw,
        "pitch": checked.pitch,
        "width": checked.width,
        "sharpness": round(checked.sharpness, 2),
        "brightness": round(checked.brightness, 2),
        "quality_ok": checked.ready,
        "limits": {
            "min_face_width": POSE_CONFIG["min_face_width"],
            "min_sharpness": POSE_CONFIG["min_sharpness"],
            "min_brightness": POSE_CONFIG["min_brightness"],
            "max_brightness": POSE_CONFIG["max_brightness"],
            "steady_iou": POSE_CONFIG["steady_iou"],
            "stable_frames": POSE_CONFIG["stable_frames"],
            "samples_per_pose": POSE_CONFIG["samples_per_pose"],
            "pose_timeout_seconds": POSE_CONFIG["pose_timeout_seconds"],
        },
    }


@app.post("/register")
async def register_face(
    usn: str = Form(...),
    images: List[UploadFile] = File(...),
    caller: dict[str, Any] = Depends(_get_authenticated_profile),
):
    role = caller.get("role")
    if role not in ("super_admin", "admin"):
        raise HTTPException(
            status_code=403,
            detail="Only super_admin or department admin can register faces.",
        )

    clean_usn = usn.strip().upper()
    if not clean_usn:
        raise HTTPException(status_code=400, detail="USN is required.")
    if not images:
        raise HTTPException(status_code=400, detail="Upload at least one image.")
    required_samples = int(POSE_CONFIG["samples_per_pose"]) * 5
    if len(images) != required_samples:
        raise HTTPException(status_code=400, detail=f"Exactly {required_samples} guided samples are required.")

    student_res = (
        supabase.table("students")
        .select("id, usn, department_id")
        .eq("usn", clean_usn)
        .maybe_single()
        .execute()
    )
    student = student_res.data
    if not student:
        raise HTTPException(status_code=404, detail=f"Student {clean_usn} not found.")

    if role == "admin" and caller.get("department_id") != student.get("department_id"):
        raise HTTPException(
            status_code=403,
            detail="You can only register faces for students in your own department.",
        )

    embeddings: list[list[float]] = []
    skipped: list[dict[str, str]] = []

    for upload in images:
        raw = await upload.read()
        frame = _decode_image(raw)
        if frame is None:
            skipped.append({"file": upload.filename or "unknown", "reason": "Invalid image"})
            continue

        found = engine.faces(frame)
        if len(found) != 1:
            skipped.append(
                {
                    "file": upload.filename or "unknown",
                    "reason": f"Expected 1 face, found {len(found)}",
                }
            )
            continue

        box, emb = found[0]
        if int(box[2]) < 100:
            skipped.append({"file": upload.filename or "unknown", "reason": "Face must be at least 100 px wide"})
            continue
        x, y, width, height = (int(v) for v in box)
        gray = cv2.cvtColor(frame, cv2.COLOR_BGR2GRAY)
        face_gray = gray[max(0, y):max(0, y) + height, max(0, x):max(0, x) + width]
        if face_gray.size == 0 or float(cv2.Laplacian(face_gray, cv2.CV_64F).var()) < 50:
            skipped.append({"file": upload.filename or "unknown", "reason": "Image is blurred"})
            continue
        if len(emb) != 128:
            skipped.append(
                {
                    "file": upload.filename or "unknown",
                    "reason": f"Unexpected embedding size {len(emb)}",
                }
            )
            continue

        embeddings.append([float(v) for v in emb])

    if len(embeddings) != required_samples:
        raise HTTPException(
            status_code=400,
            detail={"message": f"Exactly 10 valid samples are required; got {len(embeddings)}.", "skipped": skipped},
        )

    normalized = np.asarray(embeddings, dtype=np.float32)
    pair_scores = normalized @ normalized.T
    if float(np.min(pair_scores[np.triu_indices(required_samples, 1)])) < MATCH_THRESHOLD:
        raise HTTPException(status_code=400, detail="Registration samples do not match each other.")
    _save_registration_transaction(student["id"], clean_usn, embeddings)

    return {
        "usn": clean_usn,
        "saved_embeddings": len(embeddings),
        "skipped": skipped,
    }


@app.post("/recognize")
async def recognize_faces(
    image: UploadFile = File(...),
    caller: dict[str, Any] = Depends(_get_authenticated_profile),
):
    if caller.get("role") not in ("super_admin", "admin", "teacher"):
        raise HTTPException(
            status_code=403,
            detail="Only super_admin, admin, or teacher can run recognition.",
        )

    raw = await image.read()
    frame = _decode_image(raw)
    if frame is None:
        raise HTTPException(status_code=400, detail="Invalid image file.")

    found = engine.faces(frame)
    if not found:
        return {"faces": []}

    gallery_res = supabase.table("face_embeddings").select("usn, embedding").execute()
    gallery = gallery_res.data or []

    by_student: dict[str, list[np.ndarray]] = {}
    for row in gallery:
        by_student.setdefault(row["usn"], []).append(np.asarray(row["embedding"], dtype=np.float32))

    ranked_faces = []
    for box, emb in found:
        student_scores = []
        for usn, samples in by_student.items():
            scores = sorted((float(np.dot(emb, sample)) for sample in samples), reverse=True)
            student_scores.append((usn, float(np.mean(scores[:3]))))
        student_scores.sort(key=lambda item: item[1], reverse=True)
        best = student_scores[0][1] if student_scores else 0.0
        second = student_scores[1][1] if len(student_scores) > 1 else 0.0
        ranked_faces.append({"box": box, "scores": student_scores, "best": best, "second": second})

    # Resolve collisions frame-wide by confidence. Each face then falls through to its next candidate.
    assigned: dict[int, str] = {}
    for face_index in sorted(range(len(ranked_faces)), key=lambda i: ranked_faces[i]["best"], reverse=True):
        item = ranked_faces[face_index]
        for rank, (usn, score) in enumerate(item["scores"]):
            next_score = item["scores"][rank + 1][1] if rank + 1 < len(item["scores"]) else 0.0
            if score < MATCH_THRESHOLD or (len(item["scores"]) > 1 and score - next_score < MATCH_MARGIN):
                continue
            if usn not in assigned.values():
                assigned[face_index] = usn
                break

    results = [{
        "box": [int(v) for v in item["box"][:4]],
        "usn": assigned.get(i, "Not registered"),
        "score": round(item["best"], 4),
        "second_score": round(item["second"], 4),
    } for i, item in enumerate(ranked_faces)]

    return {"faces": results}


if __name__ == "__main__":
    import uvicorn

    uvicorn.run(app, host="127.0.0.1", port=8000)

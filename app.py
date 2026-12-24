"""Single-origin Vercel entrypoint for the React site and face-recognition API."""
from pathlib import Path

from fastapi.responses import FileResponse

from brain.main import app

DIST_DIR = Path(__file__).resolve().parent / "dist"
INDEX_FILE = DIST_DIR / "index.html"


@app.get("/", include_in_schema=False)
async def serve_homepage():
    return FileResponse(INDEX_FILE)


@app.get("/{frontend_path:path}", include_in_schema=False)
async def serve_frontend_route(frontend_path: str):
    requested_file = (DIST_DIR / frontend_path).resolve()
    if requested_file.is_relative_to(DIST_DIR.resolve()) and requested_file.is_file():
        return FileResponse(requested_file)
    return FileResponse(INDEX_FILE)

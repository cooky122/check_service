import io
import os
from contextlib import asynccontextmanager
from pathlib import Path
from typing import Annotated
from uuid import uuid4

from fastapi import APIRouter, Depends, FastAPI, File, Header, HTTPException, Request, Response, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from PIL import Image, UnidentifiedImageError

from .analytics import build_analytics
from .catalog import BASE_DIR, BUILDINGS, LIBRARY, LIBRARY_ID, ROOMS, USERS
from .database import Database, read_one, read_records
from .rules import timestamp
from .schemas import AssignmentUpdate, ReportDraft, SeatUpdate, StatusUpdate
from .workflow import (
    attachment_metadata,
    get_case,
    require_actor,
    require_case_access,
    require_role,
    snapshot,
    submitted_report,
    update_assignment,
    update_seat,
    update_status,
    visible_attachment_ids,
    visible_records,
)

DEFAULT_ORIGINS = "http://localhost:5173,http://127.0.0.1:5173,https://localhost,http://localhost,capacitor://localhost"
MAX_PHOTO_BYTES = 15 * 1024 * 1024
PHOTO_TYPES = {"JPEG": "image/jpeg", "PNG": "image/png", "WEBP": "image/webp", "GIF": "image/gif", "AVIF": "image/avif"}
router = APIRouter(prefix="/api")


def current_actor(user_id: Annotated[str | None, Header(alias="X-Demo-User")] = None) -> dict:
    actor = USERS.get(user_id)
    if actor is None:
        raise HTTPException(401, "시연 계정을 선택해 주세요.")
    return actor


def database(request: Request) -> Database:
    return request.app.state.database


Actor = Annotated[dict, Depends(current_actor)]
DB = Annotated[Database, Depends(database)]


@router.get("/health")
def health(db: DB):
    with db.transaction() as connection:
        connection.execute("SELECT revision FROM metadata WHERE id = 1").fetchone()
    return {"status": "ok"}


@router.get("/state")
def campus_state(actor: Actor, db: DB):
    with db.transaction() as connection:
        return snapshot(connection, actor)


@router.get("/buildings")
def get_buildings():
    return list(BUILDINGS.values())


@router.get("/buildings/{building_id}/locations")
def get_locations(building_id: str):
    building = LIBRARY if building_id == LIBRARY_ID else BUILDINGS.get(building_id)
    if building is None:
        raise HTTPException(404, "건물을 찾을 수 없습니다.")
    return building["floors"]


@router.get("/rooms")
def get_rooms():
    return list(ROOMS.values())


@router.get("/rooms/{room_id}/seats")
def get_seats(room_id: str, db: DB):
    if room_id not in ROOMS:
        raise HTTPException(404, "열람실을 찾을 수 없습니다.")
    with db.transaction() as connection:
        return read_records(connection, "SELECT data FROM seats WHERE room_id = ? ORDER BY number", (room_id,))


@router.post("/reports", status_code=201)
def post_report(draft: ReportDraft, actor: Actor, db: DB):
    with db.transaction(write=True) as connection:
        return submitted_report(connection, draft.model_dump(by_alias=True, exclude_none=True), actor)


@router.get("/reports/me")
def own_reports(actor: Actor, db: DB):
    with db.transaction() as connection:
        return read_records(connection, "SELECT data FROM reports WHERE user_id = ? ORDER BY created_at DESC", (actor["id"],))


@router.get("/reports/{report_id}")
def get_report(report_id: str, actor: Actor, db: DB):
    with db.transaction() as connection:
        report = read_one(connection, "SELECT data FROM reports WHERE id = ? AND user_id = ?", (report_id, actor["id"]))
    if report is None:
        raise HTTPException(404, "신고를 찾을 수 없습니다.")
    return report


@router.get("/cases")
def get_cases(actor: Actor, db: DB, staffId: str | None = None):
    require_role(actor, "staff", "admin")
    with db.transaction() as connection:
        _, cases = visible_records(connection, actor)
        return [item for item in cases if item.get("assignment", {}).get("staffId") == staffId] if staffId else cases


@router.get("/cases/{case_id}")
def case_details(case_id: str, actor: Actor, db: DB):
    require_role(actor, "staff", "admin")
    with db.transaction() as connection:
        item = get_case(connection, case_id)
        require_case_access(item, actor)
        return item


@router.patch("/cases/{case_id}/status")
def case_status(case_id: str, update: StatusUpdate, actor: Actor, db: DB):
    with db.transaction(write=True) as connection:
        return update_status(connection, case_id, update.model_dump(by_alias=True, exclude_none=True), actor)


@router.patch("/cases/{case_id}/assignment")
def case_assignment(case_id: str, update: AssignmentUpdate, actor: Actor, db: DB):
    require_actor(actor, update.admin_id)
    with db.transaction(write=True) as connection:
        return update_assignment(connection, case_id, update.staff_id, actor)


@router.patch("/seats/{seat_id}/status")
def seat_status(seat_id: str, update: SeatUpdate, actor: Actor, db: DB):
    require_actor(actor, update.actor_id)
    with db.transaction(write=True) as connection:
        return update_seat(connection, seat_id, update.status, actor)


@router.post("/attachments", status_code=201)
def upload_photo(file: Annotated[UploadFile, File()], actor: Actor, db: DB):
    data = file.file.read(MAX_PHOTO_BYTES + 1)
    if len(data) > MAX_PHOTO_BYTES:
        raise HTTPException(413, "사진은 한 장당 15MB까지 첨부할 수 있습니다.")
    try:
        with Image.open(io.BytesIO(data)) as photo:
            media_type = PHOTO_TYPES.get(photo.format)
            if not media_type or photo.width * photo.height > 25_000_000:
                raise HTTPException(415, "지원되는 JPG, PNG, WebP, GIF 또는 AVIF 이미지를 선택해 주세요.")
            photo.verify()
    except (UnidentifiedImageError, OSError, ValueError, SyntaxError, Image.DecompressionBombError) as error:
        raise HTTPException(415, "사진을 읽을 수 없습니다. JPG 또는 PNG로 다시 선택해 주세요.") from error
    name = Path((file.filename or "사진").replace("\\", "/")).name[:160]
    attachment_id = str(uuid4())
    with db.transaction(write=True) as connection:
        connection.execute(
            "INSERT INTO attachments VALUES (?, ?, ?, ?, ?, 0, 'local', ?)",
            (attachment_id, name, media_type, data, actor["id"], timestamp()),
        )
    return attachment_metadata({"id": attachment_id, "file_name": name, "source": "local"})


@router.get("/attachments/{attachment_id}")
def get_photo(attachment_id: str, actor: Actor, db: DB):
    with db.transaction() as connection:
        row = connection.execute("SELECT * FROM attachments WHERE id = ?", (attachment_id,)).fetchone()
        if row is None:
            raise HTTPException(404, "첨부 사진을 찾을 수 없습니다.")
        pending_owner = not row["linked"] and row["owner_id"] == actor["id"]
        if not pending_owner and attachment_id not in visible_attachment_ids(*visible_records(connection, actor)):
            raise HTTPException(404, "첨부 사진을 찾을 수 없습니다.")
        return Response(row["contents"], media_type=row["media_type"],
                        headers={"Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff"})


@router.delete("/attachments/{attachment_id}", status_code=204)
def delete_pending_photo(attachment_id: str, actor: Actor, db: DB):
    with db.transaction(write=True) as connection:
        deleted = connection.execute(
            "DELETE FROM attachments WHERE id = ? AND owner_id = ? AND linked = 0", (attachment_id, actor["id"]),
        )
        if not deleted.rowcount:
            raise HTTPException(404, "삭제할 수 있는 첨부 사진을 찾을 수 없습니다.")
    return Response(status_code=204)


@router.get("/analytics")
def analytics(actor: Actor, db: DB):
    require_role(actor, "admin")
    with db.transaction() as connection:
        return build_analytics(connection)


@router.post("/demo/reset", status_code=204)
def reset(actor: Actor, db: DB):
    require_role(actor, "admin")
    with db.transaction(write=True) as connection:
        db.reset(connection)
    return Response(status_code=204)


def create_app(database_path: Path | None = None) -> FastAPI:
    data_path = database_path or Path(os.getenv("CAMPUSCARE_DB_PATH", BASE_DIR.parent / "data" / "campuscare.db"))
    db = Database(data_path.resolve(), BASE_DIR.parent.parent / "public" / "demo-outlet.png")

    @asynccontextmanager
    async def lifespan(application: FastAPI):
        db.initialize()
        application.state.database = db
        yield

    application = FastAPI(title="세종신문고 API", version="1.0.0", lifespan=lifespan)
    allowed_origins = [part.strip() for part in os.getenv("CAMPUSCARE_CORS_ORIGINS", DEFAULT_ORIGINS).split(",") if part.strip()]
    application.add_middleware(
        CORSMiddleware, allow_origins=allowed_origins,
        allow_methods=["GET", "POST", "PATCH", "DELETE"], allow_headers=["Content-Type", "X-Demo-User"],
    )
    application.include_router(router)
    return application


app = create_app()

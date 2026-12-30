from sqlite3 import Connection
from uuid import uuid4

from fastapi import HTTPException

from .catalog import BUILDINGS, CATALOG, LIBRARY_ID, ROOMS, TERMINAL, USERS, FACILITY_TYPES
from .database import bump_revision, encode, get_revision, read_one, read_records, save_case, save_seat
from .rules import SEAT_TYPES, analyze, find_duplicate, make_log, timestamp

TRANSITIONS = {
    "assigned": {"checking"}, "follow_up": {"checking"},
    "checking": {"in_progress", "completed", "no_action", "follow_up", "transferred"},
    "in_progress": {"in_progress", "completed", "no_action", "follow_up", "transferred"},
}


def require_role(actor: dict, *roles: str) -> None:
    if actor["role"] not in roles:
        raise HTTPException(403, "이 작업을 수행할 수 없는 계정입니다.")


def require_actor(actor: dict, requested: str) -> None:
    if actor["id"] != requested:
        raise HTTPException(403, "선택한 시연 계정과 요청 계정이 다릅니다.")


def get_case(connection: Connection, case_id: str) -> dict:
    item = read_one(connection, "SELECT data FROM cases WHERE id = ?", (case_id,))
    if item is None:
        raise HTTPException(404, "처리 업무를 찾을 수 없습니다.")
    return item


def require_case_access(item: dict, actor: dict) -> None:
    if actor["role"] != "admin" and item.get("assignment", {}).get("staffId") != actor["id"]:
        raise HTTPException(403, "배정된 업무만 확인하거나 처리할 수 있습니다.")


def seat_for_case(connection: Connection, item: dict) -> dict | None:
    if item["category"] != "SEAT_REPORT":
        return None
    original = read_one(connection, "SELECT data FROM reports WHERE case_id = ? ORDER BY created_at LIMIT 1", (item["id"],))
    return read_one(connection, "SELECT data FROM seats WHERE id = ?", (original["details"]["seatId"],)) if original else None


def change_seat(connection: Connection, seat: dict | None, status: str, date: str, *, confirmed: bool = False) -> None:
    if seat and seat["status"] != status and (confirmed or seat["status"] not in {"available", "unavailable"}):
        save_seat(connection, {**seat, "status": status, "updatedAt": date})


def link_attachments(connection: Connection, ids: list[str], actor: dict) -> None:
    for attachment_id in ids:
        changed = connection.execute(
            "UPDATE attachments SET linked = 1 WHERE id = ? AND owner_id = ? AND linked = 0",
            (attachment_id, actor["id"]),
        )
        if changed.rowcount != 1:
            raise HTTPException(422, "첨부 사진이 만료됐거나 이미 사용되었습니다. 사진을 다시 선택해 주세요.")


def submitted_report(connection: Connection, draft: dict, actor: dict) -> dict:
    require_role(actor, "student")
    require_actor(actor, draft["userId"])
    is_seat = draft["category"] == "SEAT_REPORT"
    seat = None
    details = draft["details"]
    if is_seat:
        seat = read_one(connection, "SELECT data FROM seats WHERE id = ?", (details["seatId"],))
        room = ROOMS.get(details["roomId"])
        if (
            not seat or not room or seat["roomId"] != room["id"] or seat["number"] != details["seatNumber"]
            or draft["reportType"] not in SEAT_TYPES
            or (details.get("observedAbsence") and details["observedAbsence"] not in CATALOG["absenceOptions"])
        ):
            raise HTTPException(422, "좌석과 신고 유형, 관찰 시간을 확인해 주세요.")
        draft["location"] = {
            "buildingId": LIBRARY_ID, "floor": room["floor"], "detail": f"{room['name']} {seat['number']}번 좌석",
        }
    else:
        location = draft["location"]
        building = BUILDINGS.get(location["buildingId"])
        if (
            not building or not any(floor["floor"] == location["floor"] for floor in building["floors"])
            or draft["reportType"] not in FACILITY_TYPES or not draft["attachmentIds"]
        ):
            raise HTTPException(422, "장소, 고장 종류 및 현장 사진을 확인해 주세요.")

    link_attachments(connection, draft["attachmentIds"], actor)
    analysis = analyze(draft)
    candidates = read_records(
        connection,
        "SELECT data FROM cases WHERE category = ? AND status NOT IN ('completed', 'no_action') ORDER BY created_at DESC",
        (draft["category"],),
    )
    originals = {
        report["id"]: report for report in read_records(connection, """
            SELECT reports.data FROM reports JOIN cases ON cases.id = reports.case_id
            WHERE cases.category = ? AND cases.status NOT IN ('completed', 'no_action')
        """, (draft["category"],))
    }
    duplicate = find_duplicate(draft, analysis, candidates, originals)
    now = timestamp()
    report_id = str(uuid4())
    if duplicate:
        item = duplicate
        item["reportIds"].append(report_id)
        item["analysis"]["immediate"] = item["analysis"]["immediate"] or analysis["immediate"]
        if analysis.get("image") and not item["analysis"].get("image"):
            item["analysis"]["image"] = analysis["image"]
        item["logs"].append(make_log(item["status"], now, "AI 분석 및 중복 신고 통합"))
    else:
        staff = next((user for user in USERS.values() if user.get("department") == analysis["department"]), None)
        item = {
            "id": str(uuid4()), "category": draft["category"], "location": draft["location"], "createdAt": now,
            "reportIds": [report_id], "status": "assigned" if staff else "analyzed", "analysis": analysis,
            "logs": [make_log("received", now), make_log("analyzed", now, "AI 분석 및 중복 확인")],
        }
        if staff:
            item["assignment"] = {
                "staffId": staff["id"], "department": staff["department"], "assignedAt": now, "assignedBy": "demo-routing",
            }
            item["logs"].append(make_log("assigned", now, note="시연용 자동 배정"))
    report = {**draft, "id": report_id, "caseId": item["id"], "createdAt": now, "source": "local"}
    save_case(connection, item)
    connection.execute("INSERT INTO reports VALUES (?, ?, ?, ?, ?)",
                       (report_id, item["id"], actor["id"], now, encode(report)))
    if is_seat and item["status"] not in {"checking", "in_progress"}:
        change_seat(connection, seat, "reported", now)
    bump_revision(connection)
    return {"report": report, "task": student_case(item, {report_id}), "merged": duplicate is not None}


def update_status(connection: Connection, case_id: str, update: dict, actor: dict) -> dict:
    require_role(actor, "staff", "admin")
    require_actor(actor, update["actorId"])
    item = get_case(connection, case_id)
    require_case_access(item, actor)
    status = update["status"]
    result = update.get("result")
    if status not in TRANSITIONS.get(item["status"], set()):
        raise HTTPException(409, "현재 상태에서 이 단계로 변경할 수 없습니다.")
    if status == "checking" and result:
        raise HTTPException(422, "현장 확인을 시작한 뒤 처리 결과를 입력해 주세요.")
    choice = None
    if status != "checking":
        outcomes = CATALOG["seatOutcomes" if item["category"] == "SEAT_REPORT" else "facilityOutcomes"]
        if result:
            choice = next((entry for entry in outcomes if entry["label"] == result["outcome"] and entry["status"] == status
                           and entry.get("seatStatus") == result.get("seatStatus")), None)
        if not choice:
            raise HTTPException(422, "처리 상태와 일치하는 현장 결과를 선택해 주세요.")
    now = timestamp()
    seat = seat_for_case(connection, item)
    seat_status = choice.get("seatStatus") if choice else None
    if result:
        link_attachments(connection, result["attachmentIds"], actor)
        result.pop("seatStatus", None)
        if item["category"] != "SEAT_REPORT":
            result.pop("storageLocation", None)
        item["result"] = {
            **result, "date": now, "releasedSeat": bool(seat_status == "available" and seat and seat["status"] != "available"),
        }
    if seat_status:
        change_seat(connection, seat, seat_status, now, confirmed=True)
    elif status == "checking":
        change_seat(connection, seat, "checking", now)
    elif status in TERMINAL and seat and seat["status"] in {"checking", "reported"}:
        change_seat(connection, seat, "occupied", now)
    if status == "transferred":
        item.pop("assignment", None)
    item["status"] = status
    item["logs"].append(make_log(status, now, "현장 확인 시작" if status == "checking" else None, result and result["outcome"]))
    save_case(connection, item)
    bump_revision(connection)
    return item


def update_assignment(connection: Connection, case_id: str, staff_id: str, actor: dict) -> dict:
    require_role(actor, "admin")
    item = get_case(connection, case_id)
    if item["status"] in TERMINAL:
        raise HTTPException(409, "종료된 업무는 다시 배정할 수 없습니다.")
    staff = USERS.get(staff_id)
    if not staff or staff["role"] != "staff":
        raise HTTPException(422, "담당자를 선택해 주세요.")
    previous = item.get("assignment")
    if previous and previous["staffId"] == staff_id:
        return item
    now = timestamp()
    if item["status"] in {"received", "analyzed", "transferred"}:
        item["status"] = "assigned"
    item["assignment"] = {
        "staffId": staff["id"], "department": staff["department"], "assignedAt": now, "assignedBy": actor["id"],
    }
    item["logs"].append(make_log(item["status"], now, "담당자 변경" if previous else "담당자 배정"))
    save_case(connection, item)
    bump_revision(connection)
    return item


def update_seat(connection: Connection, seat_id: str, status: str, actor: dict) -> dict:
    if actor["role"] != "admin" and actor.get("department") != "library":
        raise HTTPException(403, "학술정보원 담당자 또는 관리자 계정이 필요합니다.")
    seat = read_one(connection, "SELECT data FROM seats WHERE id = ?", (seat_id,))
    if not seat:
        raise HTTPException(404, "좌석을 찾을 수 없습니다.")
    seat = {**seat, "status": status, "updatedAt": timestamp()}
    save_seat(connection, seat)
    bump_revision(connection)
    return seat


def student_case(item: dict, allowed_report_ids: set[str]) -> dict:
    public = {key: value for key, value in item.items() if key not in {"assignment", "reportIds", "logs", "analysis"}}
    return {
        **public, "reportIds": [report_id for report_id in item["reportIds"] if report_id in allowed_report_ids],
        "analysis": {**item["analysis"], "keywords": []},
        "logs": [{key: value for key, value in log.items() if key != "note"} for log in item["logs"]],
    }


def visible_records(connection: Connection, actor: dict) -> tuple[list[dict], list[dict]]:
    if actor["role"] == "admin":
        return (read_records(connection, "SELECT data FROM reports ORDER BY created_at DESC"),
                read_records(connection, "SELECT data FROM cases ORDER BY created_at DESC"))
    if actor["role"] == "staff":
        return (
            read_records(connection, """SELECT reports.data FROM reports JOIN cases ON cases.id = reports.case_id
                                        WHERE cases.staff_id = ? ORDER BY reports.created_at DESC""", (actor["id"],)),
            read_records(connection, "SELECT data FROM cases WHERE staff_id = ? ORDER BY created_at DESC", (actor["id"],)),
        )
    reports = read_records(connection, "SELECT data FROM reports WHERE user_id = ? ORDER BY created_at DESC", (actor["id"],))
    ids = {report["id"] for report in reports}
    cases = read_records(connection, """SELECT data FROM cases WHERE id IN
                                    (SELECT case_id FROM reports WHERE user_id = ?) ORDER BY created_at DESC""", (actor["id"],))
    return reports, [student_case(item, ids) for item in cases]


def visible_attachment_ids(reports: list[dict], cases: list[dict]) -> set[str]:
    return {
        attachment_id for entry in [*reports, *(item.get("result", {}) for item in cases)]
        for attachment_id in entry.get("attachmentIds", [])
    }


def attachment_metadata(row) -> dict:
    return {"id": row["id"], "fileName": row["file_name"], "localPath": f"/attachments/{row['id']}", "source": row["source"]}


def snapshot(connection: Connection, actor: dict) -> dict:
    reports, cases = visible_records(connection, actor)
    attachment_ids = visible_attachment_ids(reports, cases)
    attachments = {}
    for row in connection.execute("SELECT id, file_name, source FROM attachments WHERE linked = 1"):
        if row["id"] in attachment_ids:
            attachments[row["id"]] = attachment_metadata(row)
    active_seat_reports = read_records(connection, """
        SELECT reports.data FROM reports JOIN cases ON cases.id = reports.case_id
        WHERE cases.category = 'SEAT_REPORT' AND cases.status NOT IN ('completed', 'no_action')
    """)
    return {
        "revision": get_revision(connection), "reports": reports, "cases": cases, "attachments": attachments,
        "seats": read_records(connection, "SELECT data FROM seats ORDER BY room_id, number"),
        "openSeatIds": sorted({report["details"]["seatId"] for report in active_seat_reports}),
    }

from datetime import datetime, timedelta

from .catalog import CATALOG, LIBRARY_ID, ROOMS, USERS
from .rules import CAMPUS_TZ, SEAT_TYPES, analyze, make_log, timestamp

DEMO_PHOTO = "demo-outlet-photo"
STATUSES = (
    "assigned", "assigned", "completed", "completed", "in_progress", "analyzed",
    "no_action", "follow_up", "transferred", "completed", "completed", "assigned",
)


def make_seed() -> tuple[list[dict], list[dict], list[dict]]:
    now = datetime.now(CAMPUS_TZ)
    seats, cases, reports = [], [], []
    room_seats = {}
    rooms = list(ROOMS.values())
    for index, room in enumerate(rooms):
        available = (18, 29, 22)[index]
        current = []
        for number in range(1, 51):
            order = (number * 19 + index * 7) % 50
            if index == 1 and number == 24:
                status = "reported"
            elif order < available:
                status = "available"
            elif order >= 48:
                status = "unavailable"
            else:
                status = "away" if order % 7 == 2 else "occupied"
            current.append({
                "id": f"{room['id']}-{number}", "roomId": room["id"], "number": number,
                "status": status, "updatedAt": timestamp(now - timedelta(minutes=(number - 1) % 17)),
            })
        room_seats[room["id"]] = current
        seats.extend(current)

    for category in ("SEAT_REPORT", "FACILITY_REPORT"):
        is_seat = category == "SEAT_REPORT"
        for index, example in enumerate(CATALOG["sampleFacilities"]):
            if is_seat:
                room = rooms[(index + 1) % len(rooms)]
                current = room_seats[room["id"]]
                seat = current[23] if index == 0 else [entry for entry in current if entry["status"] == "occupied"][index % 10]
                draft = {
                    "location": {"buildingId": LIBRARY_ID, "floor": room["floor"], "detail": f"{room['name']} {seat['number']}번 좌석"},
                    "reportType": SEAT_TYPES[0 if index < 3 else index % 3],
                    "details": {"roomId": room["id"], "seatId": seat["id"], "seatNumber": seat["number"], "observedAbsence": "1시간 이상"},
                    "description": "가방만 있고 자리를 비운 상태입니다." if index % 3 == 0 else "",
                    "attachmentIds": [],
                }
            else:
                building, floor, detail, kind, description, facility = example
                draft = {
                    "location": {"buildingId": building, "floor": floor, "detail": detail},
                    "reportType": kind, "details": {"facilityId": facility}, "description": description,
                    "attachmentIds": [DEMO_PHOTO] if index in (0, 10) else [],
                }
            draft["category"] = category
            analysis = analyze(draft)
            status = STATUSES[index]
            case_id = f"demo-{'seat' if is_seat else 'facility'}-{index + 1}"
            recent_repair = not is_seat and index == 3
            day = 0 if index < 3 or recent_repair else (index - 3) % 6 + 1
            base = now if day == 0 else (now - timedelta(days=day)).replace(hour=14 + day % 4, minute=20, second=0, microsecond=0)
            created = base - timedelta(minutes=39 if recent_repair else 45 + index * 3)
            dates = {minutes: timestamp(created + timedelta(minutes=minutes)) for minutes in (0, 1, 2, 4, 5, 10, 30)}
            count = 3 if index < 2 else 2 if index < 10 else 1
            report_ids = []
            for member in range(count):
                report_id = f"{case_id}-report-{member + 1}"
                report_ids.append(report_id)
                owner = (0, 2, 7) if is_seat else (0, 3, 5)
                user = 1 if member == 0 and index in owner else (member + index) % 3 + 2
                reports.append({
                    **draft, "id": report_id, "caseId": case_id, "source": "demo",
                    "userId": f"student-{user}", "createdAt": dates[member * 2],
                })
            logs = [make_log("received", dates[0]),
                    make_log("analyzed", dates[1], "AI 분석 및 중복 신고 통합" if count > 1 else None)]
            item = {
                "id": case_id, "category": category, "reportIds": report_ids, "location": draft["location"],
                "createdAt": dates[0], "status": status, "analysis": analysis, "logs": logs,
            }
            if status not in {"analyzed", "transferred"}:
                staff = next(user for user in USERS.values() if user.get("department") == analysis["department"])
                item["assignment"] = {
                    "staffId": staff["id"], "department": staff["department"], "assignedAt": dates[5], "assignedBy": "admin-1",
                }
            if status != "analyzed":
                logs.append(make_log("assigned", dates[5]))
            if status not in {"analyzed", "assigned"}:
                logs.extend([make_log("checking", dates[10], "현장 확인 시작"), make_log(status, dates[30])])
            if status in {"completed", "no_action"}:
                released = is_seat and status == "completed"
                if status == "no_action":
                    outcome, note = "조치 불필요", "현장 확인 결과 정상적으로 이용 중입니다."
                elif released:
                    outcome, note = "좌석 이용 가능 확인", "현장 확인 후 이용 가능한 상태로 변경했습니다."
                else:
                    outcome, note = "수리 완료", "시설 점검 및 수리를 마쳤습니다."
                item["result"] = {
                    "outcome": outcome, "note": note, "attachmentIds": [], "date": dates[30], "releasedSeat": released,
                }
            cases.append(item)
    return seats, cases, reports

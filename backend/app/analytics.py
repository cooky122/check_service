from collections import Counter, defaultdict
from datetime import datetime, timedelta
from sqlite3 import Connection

from .catalog import BUILDINGS, BUILDING_NAMES, FACILITY_TYPES, ROOMS, TERMINAL
from .database import read_records
from .rules import CAMPUS_TZ


def build_analytics(connection: Connection) -> dict:
    cases = read_records(connection, "SELECT data FROM cases")
    reports = read_records(connection, "SELECT data FROM reports")
    closed = [item for item in cases if item["status"] in TERMINAL]
    closed_times = [
        (datetime.fromisoformat(item["logs"][-1]["date"]) - datetime.fromisoformat(item["createdAt"])).total_seconds() / 60
        for item in closed
    ]
    merged = sum(len(item["reportIds"]) - 1 for item in cases)
    facility_counts = Counter()
    room_counts = Counter()
    facility_types = Counter()
    daily_counts = Counter()
    hourly_counts = Counter()
    hourly_seats = Counter()
    repeated = defaultdict(set)
    for report in reports:
        date = datetime.fromisoformat(report["createdAt"]).astimezone(CAMPUS_TZ)
        category = report["category"]
        hour = date.hour // 3
        hourly_counts[hour] += 1
        daily_counts[(date.date(), category)] += 1
        if category == "SEAT_REPORT":
            room_counts[report["details"]["roomId"]] += 1
            hourly_seats[hour] += 1
        else:
            location = report["location"]
            building, floor, kind = location["buildingId"], location["floor"], report["reportType"]
            facility_counts[building] += 1
            facility_types[kind] += 1
            repeated[(building, floor, kind)].add(report["caseId"])

    def period(hour: int) -> str:
        return f"{hour * 3:02}–{hour * 3 + 3:02}시"

    today = datetime.now(CAMPUS_TZ).date()
    dates = [today - timedelta(days=offset) for offset in range(6, -1, -1)]
    seat_count, facility_count = room_counts.total(), facility_counts.total()
    insights = []
    if hourly_seats:
        peak, count = hourly_seats.most_common(1)[0]
        insights.append(f"{period(peak)}에 학술정보원 자리 신고가 {count}건으로 가장 많습니다. 이 시간대에 확인 인력을 우선 배치해 보세요.")
    for (building, floor, kind), ids in sorted(repeated.items(), key=lambda pair: -len(pair[1]))[:3]:
        if len(ids) >= 2:
            name = f"{BUILDING_NAMES.get(building, building)} {floor} {FACILITY_TYPES[kind]['label']}"
            insights.append(f"{name}에서 별도 처리 업무가 {len(ids)}건 발생했습니다. 반복 점검 일정을 검토해 보세요.")

    return {
        "total": len(reports), "seat": seat_count, "facility": facility_count, "merged": merged,
        "reduction": round(100 * merged / len(reports)) if reports else 0,
        "averageMinutes": round(sum(closed_times) / len(closed_times)) if closed_times else 0,
        "completion": round(100 * len(closed) / len(cases)) if cases else 0,
        "releasedSeats": sum(bool(item.get("result", {}).get("releasedSeat")) for item in cases),
        "repaired": sum(item["category"] == "FACILITY_REPORT" and item["status"] == "completed"
                        and item.get("result", {}).get("outcome") == "수리 완료" for item in cases),
        "daily": [
            {"name": f"{date.month}/{date.day}", "seat": daily_counts[date, "SEAT_REPORT"], "facility": daily_counts[date, "FACILITY_REPORT"]}
            for date in dates
        ],
        "categories": [{"name": "학술정보원 자리 신고", "count": seat_count}, {"name": "기타 고장 신고", "count": facility_count}],
        "buildings": [{"name": BUILDING_NAMES.get(key, key), "count": facility_counts[key]}
                      for key in dict.fromkeys([*BUILDINGS, *facility_counts])],
        "rooms": [{"name": room["name"], "count": room_counts[key]} for key, room in ROOMS.items()],
        "hourly": [{"name": period(hour), "count": hourly_counts[hour]} for hour in range(8)],
        "facilityTypes": [{"name": item["label"], "count": facility_types[key]} for key, item in FACILITY_TYPES.items()],
        "workload": [{"name": "통합 전", "count": len(reports)}, {"name": "통합 후", "count": len(cases)}],
        "insights": insights,
    }

import unicodedata
from datetime import datetime, timezone
from uuid import uuid4
from zoneinfo import ZoneInfo

from .catalog import CATALOG, FACILITY_TYPES, TERMINAL

CAMPUS_TZ = ZoneInfo("Asia/Seoul")
STATUS_LABELS = CATALOG["statusLabels"]
SEAT_TYPES = CATALOG["seatTypes"]
MULTIPLE = ("옆자리", "여러자리", "자리맡기", "다중", "두자리")
ABSENCE = ("가방", "짐", "자리비움", "비워둠", "부재")
HAZARDS = ("불꽃", "연기", "타는냄새", "감전", "침수", "갇혔", "붕괴")
PHYSICAL_MARKERS = ("왼쪽", "오른쪽", "좌측", "우측", "중앙", "앞쪽", "뒤쪽", "창가", "입구", "출입구", "벽면", "천장", "교탁")
MARKER_GROUPS = (("왼쪽", "좌측"), ("오른쪽", "우측"), ("앞쪽",), ("뒤쪽",), ("창가",), ("입구", "출입구"), ("중앙",), ("교탁",))
OPPOSITE_MARKERS = ((0, 1), (2, 3), (4, 5))


def timestamp(value: datetime | None = None) -> str:
    return (value or datetime.now(CAMPUS_TZ)).astimezone(timezone.utc).isoformat(timespec="milliseconds").replace("+00:00", "Z")


def normalize(text: str) -> str:
    normalized = unicodedata.normalize("NFKC", text).lower()
    return "".join(char for char in normalized if not char.isspace() and unicodedata.category(char)[0] not in "PS")


def make_log(status: str, date: str, title: str | None = None, note: str | None = None) -> dict:
    log = {"id": str(uuid4()), "status": status, "date": date, "title": title or STATUS_LABELS[status]}
    if note:
        log["note"] = note
    return log


def analyze(draft: dict) -> dict:
    text = normalize(draft["description"])
    if draft["category"] == "SEAT_REPORT":
        chosen = draft["reportType"]
        if any(marker in text for marker in MULTIPLE):
            chosen = SEAT_TYPES[1]
        elif chosen == SEAT_TYPES[2] and any(marker in text for marker in ABSENCE):
            chosen = SEAT_TYPES[0]
        return {
            "reportType": chosen, "keywords": [word for word in (*MULTIPLE, *ABSENCE) if word in text],
            "department": "library", "immediate": False,
        }
    chosen = FACILITY_TYPES[draft["reportType"]]
    matches = {
        item["id"]: [word for word in item["keywords"] if normalize(word) in text]
        for item in FACILITY_TYPES.values()
    }
    strongest = max(matches, key=lambda key: len(matches[key]))
    if chosen["id"] == "other" and matches[strongest]:
        chosen = FACILITY_TYPES[strongest]
    label = chosen["analysis"]
    analysis = {
        "reportType": label, "keywords": matches[chosen["id"]], "department": chosen["department"],
        "immediate": any(marker in text for marker in HAZARDS),
    }
    if draft["attachmentIds"]:
        analysis["image"] = {
            "simulated": True, "summary": f"시연용 사진 분석 완료 · 입력한 정보에서 {label} 관련 점검이 필요한 신고로 분류했습니다.",
        }
    return analysis


def marker_groups(text: str) -> set[int]:
    return {index for index, group in enumerate(MARKER_GROUPS) if any(word in text for word in group)}


def same_facility(existing: dict, draft: dict, analysis: dict) -> bool:
    left_id = normalize(existing["details"].get("facilityId") or "")
    right_id = normalize(draft["details"].get("facilityId") or "")
    if left_id and right_id:
        return left_id == right_id

    left = normalize(existing["description"])
    right = normalize(draft["description"])
    left_markers, right_markers = marker_groups(left), marker_groups(right)
    if any((a in left_markers and b in right_markers) or (b in left_markers and a in right_markers)
           for a, b in OPPOSITE_MARKERS):
        return False
    if left_markers and right_markers and not left_markers & right_markers:
        return False
    return (
        left == right and len(left) >= 8 and any(word in left for word in PHYSICAL_MARKERS)
    ) or bool(left_markers & right_markers and set(analyze(existing)["keywords"]) & set(analysis["keywords"]))


def find_duplicate(draft: dict, analysis: dict, cases: list[dict], reports: dict[str, dict]) -> dict | None:
    location = draft["location"]
    for item in cases:
        if (
            item["category"] != draft["category"] or item["status"] in TERMINAL
            or item["analysis"]["reportType"] != analysis["reportType"]
        ):
            continue
        linked = [reports[report_id] for report_id in item["reportIds"]]
        if draft["category"] == "SEAT_REPORT":
            if any(report["details"]["seatId"] == draft["details"]["seatId"] for report in linked):
                return item
            continue
        existing = item["location"]
        if (
            existing["buildingId"] == location["buildingId"] and existing["floor"] == location["floor"]
            and normalize(existing["detail"]) == normalize(location["detail"])
            and any(same_facility(report, draft, analysis) for report in linked)
        ):
            return item
    return None

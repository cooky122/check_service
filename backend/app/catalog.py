import json
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent
CATALOG = json.loads((BASE_DIR / "catalog.json").read_text(encoding="utf-8"))
ROOMS = {room["id"]: room for room in CATALOG["rooms"]}
USERS = {user["id"]: user for user in CATALOG["users"]}
FACILITY_TYPES = {item["id"]: item for item in CATALOG["facilityTypes"]}
TERMINAL = frozenset(CATALOG["terminalStatuses"])
LIBRARY_ID = "library"


def facility_floors(basements: int, stories: int) -> list[dict]:
    labels = [f"지하 {number}층" for number in range(basements, 0, -1)]
    labels += [f"{number}층" for number in range(1, stories + 1)]
    return [{"floor": label, "places": CATALOG["facilityPlaces"]} for label in labels]


BUILDINGS = {
    item["id"]: {
        "id": item["id"], "name": item["name"],
        "floors": facility_floors(item["basements"], item["stories"]),
    }
    for item in CATALOG["buildings"]
}
LIBRARY = {
    "id": LIBRARY_ID, "name": CATALOG["departments"][LIBRARY_ID],
    "floors": [
        {"floor": room["floor"], "places": [room["name"], *CATALOG["libraryPlaces"]]}
        for room in ROOMS.values()
    ],
}
BUILDING_NAMES = {
    **CATALOG["legacyBuildingNames"], LIBRARY_ID: LIBRARY["name"],
    **{key: building["name"] for key, building in BUILDINGS.items()},
}

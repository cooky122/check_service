import json
import sqlite3
from collections.abc import Iterator
from contextlib import contextmanager
from pathlib import Path

from .rules import timestamp
from .seed import DEMO_PHOTO, make_seed

SCHEMA = """
CREATE TABLE IF NOT EXISTS metadata (
    id INTEGER PRIMARY KEY CHECK (id = 1), revision INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS seats (
    id TEXT PRIMARY KEY, room_id TEXT NOT NULL, number INTEGER NOT NULL, data TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS seats_by_room ON seats(room_id, number);
CREATE TABLE IF NOT EXISTS cases (
    id TEXT PRIMARY KEY, category TEXT NOT NULL, status TEXT NOT NULL,
    staff_id TEXT, created_at TEXT NOT NULL, data TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS cases_by_staff ON cases(staff_id);
CREATE TABLE IF NOT EXISTS reports (
    id TEXT PRIMARY KEY, case_id TEXT NOT NULL REFERENCES cases(id),
    user_id TEXT NOT NULL, created_at TEXT NOT NULL, data TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS reports_by_case ON reports(case_id);
CREATE INDEX IF NOT EXISTS reports_by_user ON reports(user_id);
CREATE TABLE IF NOT EXISTS attachments (
    id TEXT PRIMARY KEY, file_name TEXT NOT NULL, media_type TEXT NOT NULL,
    contents BLOB NOT NULL, owner_id TEXT, linked INTEGER NOT NULL DEFAULT 0,
    source TEXT NOT NULL, created_at TEXT NOT NULL
);
"""


class Database:
    def __init__(self, path: Path, demo_photo: Path):
        self.path = path
        self.demo_photo = demo_photo

    @contextmanager
    def transaction(self, write: bool = False) -> Iterator[sqlite3.Connection]:
        connection = sqlite3.connect(self.path, timeout=15)
        connection.row_factory = sqlite3.Row
        try:
            connection.execute("PRAGMA foreign_keys = ON")
            connection.execute("BEGIN IMMEDIATE" if write else "BEGIN")
            yield connection
            connection.commit()
        except BaseException:
            connection.rollback()
            raise
        finally:
            connection.close()

    def initialize(self) -> None:
        self.path.parent.mkdir(parents=True, exist_ok=True)
        with self.transaction(write=True) as connection:
            # DDL runs outside the seeding transaction. The revision row gates concurrent startup.
            connection.executescript("PRAGMA journal_mode = WAL;" + SCHEMA)
            connection.execute("BEGIN IMMEDIATE")
            if connection.execute("SELECT 1 FROM metadata WHERE id = 1").fetchone() is None:
                connection.execute("INSERT INTO metadata VALUES (1, 0)")
                self.reset(connection)

    def reset(self, connection: sqlite3.Connection) -> None:
        seats, cases, reports = make_seed()
        connection.execute("DELETE FROM attachments")
        connection.execute("DELETE FROM reports")
        connection.execute("DELETE FROM cases")
        connection.execute("DELETE FROM seats")
        for seat in seats:
            save_seat(connection, seat)
        for item in cases:
            save_case(connection, item)
        for report in reports:
            connection.execute("INSERT INTO reports VALUES (?, ?, ?, ?, ?)",
                               (report["id"], report["caseId"], report["userId"], report["createdAt"], encode(report)))
        connection.execute(
            "INSERT INTO attachments VALUES (?, ?, ?, ?, NULL, 1, 'demo', ?)",
            (DEMO_PHOTO, "시연용 강의실 콘센트.png", "image/png", self.demo_photo.read_bytes(), timestamp()),
        )
        bump_revision(connection)


def encode(data: dict) -> str:
    return json.dumps(data, ensure_ascii=False, separators=(",", ":"))


def read_records(connection: sqlite3.Connection, sql: str, params: tuple = ()) -> list[dict]:
    return [json.loads(row["data"]) for row in connection.execute(sql, params)]


def read_one(connection: sqlite3.Connection, sql: str, params: tuple) -> dict | None:
    row = connection.execute(sql, params).fetchone()
    return json.loads(row["data"]) if row else None


def save_seat(connection: sqlite3.Connection, seat: dict) -> None:
    connection.execute(
        "INSERT INTO seats VALUES (?, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET data = excluded.data",
        (seat["id"], seat["roomId"], seat["number"], encode(seat)),
    )


def save_case(connection: sqlite3.Connection, item: dict) -> None:
    connection.execute(
        """INSERT INTO cases VALUES (?, ?, ?, ?, ?, ?)
           ON CONFLICT(id) DO UPDATE SET status = excluded.status, staff_id = excluded.staff_id, data = excluded.data""",
        (item["id"], item["category"], item["status"], item.get("assignment", {}).get("staffId"), item["createdAt"], encode(item)),
    )


def bump_revision(connection: sqlite3.Connection) -> None:
    connection.execute("UPDATE metadata SET revision = revision + 1 WHERE id = 1")


def get_revision(connection: sqlite3.Connection) -> int:
    return connection.execute("SELECT revision FROM metadata WHERE id = 1").fetchone()["revision"]

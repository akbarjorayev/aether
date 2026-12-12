"""Per-device traffic history. The router only reports byte counters since each device last connected, so Aether
samples them and stores the growth per minute in a small SQLite file (data/usage.sqlite3) on this PC."""
import logging
import sqlite3
import threading
import time
from dataclasses import dataclass
from pathlib import Path
from typing import Any, Callable

from ..errors import InvalidRequest, ToolError
from ..protocols import UsageHistoryProtocol, UsageStoreProtocol
from .xiaomi import DeviceUsage, RouterStatus

SAMPLE_SECONDS = 30
SECONDS_PER_MINUTE = 60
log = logging.getLogger("aether")


@dataclass(frozen=True)
class UsageDelta:
    mac: str
    name: str | None
    downloaded: int
    uploaded: int


@dataclass(frozen=True)
class HistoryRange:
    minutes: int
    bucket_minutes: int


# Each range is drawn as roughly 30-60 chart buckets.
RANGES = {
    "1h": HistoryRange(minutes=60, bucket_minutes=2),
    "24h": HistoryRange(minutes=24 * 60, bucket_minutes=30),
    "7d": HistoryRange(minutes=7 * 24 * 60, bucket_minutes=4 * 60),
    "30d": HistoryRange(minutes=30 * 24 * 60, bucket_minutes=24 * 60),
}


class UsageMeter:
    """Turns the router's ever-growing counters into 'bytes moved since the last sample'."""

    def __init__(self):
        self._last: dict[str, tuple[float, float]] = {}

    def deltas(self, devices: list[DeviceUsage]) -> list[UsageDelta]:
        result = []
        for device in devices:
            previous = self._last.get(device.mac)
            self._last[device.mac] = (device.downloaded_bytes, device.uploaded_bytes)
            if previous is None:
                continue  # first sighting: its existing total happened before we were watching
            result.append(
                UsageDelta(
                    mac=device.mac,
                    name=device.name,
                    downloaded=int(_growth(previous[0], device.downloaded_bytes)),
                    uploaded=int(_growth(previous[1], device.uploaded_bytes)),
                )
            )
        return [delta for delta in result if delta.downloaded or delta.uploaded]


def _growth(previous: float, current: float) -> float:
    # A smaller counter means the device reconnected and the router started counting from zero again.
    return current - previous if current >= previous else current


class UsageStore(UsageStoreProtocol):
    """SQLite repository for storing and aggregating historical network usage per device."""

    def __init__(self, path: Path):
        path.parent.mkdir(parents=True, exist_ok=True)
        self._lock = threading.Lock()
        self._db = sqlite3.connect(path, check_same_thread=False)
        self._init_db()

    def _init_db(self) -> None:
        with self._lock, self._db:
            self._db.executescript("""
                CREATE TABLE IF NOT EXISTS usage (
                    mac TEXT NOT NULL, minute INTEGER NOT NULL, downloaded INTEGER NOT NULL, uploaded INTEGER NOT NULL,
                    PRIMARY KEY (mac, minute));
                CREATE TABLE IF NOT EXISTS device_names (mac TEXT PRIMARY KEY, name TEXT NOT NULL);
            """)

    def add(self, minute: int, deltas: list[UsageDelta]) -> None:
        with self._lock, self._db:
            self._db.executemany(
                "INSERT INTO usage VALUES (?, ?, ?, ?) ON CONFLICT (mac, minute) DO UPDATE SET "
                "downloaded = downloaded + excluded.downloaded, uploaded = uploaded + excluded.uploaded",
                [(d.mac, minute, d.downloaded, d.uploaded) for d in deltas],
            )
            self._db.executemany(
                "INSERT INTO device_names VALUES (?, ?) ON CONFLICT (mac) DO UPDATE SET name = excluded.name",
                [(d.mac, d.name) for d in deltas if d.name],
            )

    def totals(self, since_minute: int) -> list[dict[str, Any]]:
        with self._lock:
            rows = self._db.execute(
                "SELECT u.mac, n.name, SUM(u.downloaded), SUM(u.uploaded) FROM usage u "
                "LEFT JOIN device_names n ON n.mac = u.mac WHERE u.minute >= ? "
                "GROUP BY u.mac ORDER BY SUM(u.downloaded) + SUM(u.uploaded) DESC",
                (since_minute,),
            ).fetchall()
        return [{"mac": mac, "name": name, "downloaded_bytes": down, "uploaded_bytes": up} for mac, name, down, up in rows]

    def timeline(self, since_minute: int, bucket_minutes: int, mac: str | None = None) -> list[dict[str, Any]]:
        with self._lock:
            rows = self._db.execute(
                "SELECT (minute / :bucket) * :bucket AS start, SUM(downloaded), SUM(uploaded) FROM usage "
                "WHERE minute >= :since AND (:mac IS NULL OR mac = :mac) GROUP BY start ORDER BY start",
                {"bucket": bucket_minutes, "since": since_minute, "mac": mac},
            ).fetchall()
        return [{"minute": start, "downloaded_bytes": down, "uploaded_bytes": up} for start, down, up in rows]

    def first_minute(self) -> int | None:
        with self._lock:
            return self._db.execute("SELECT MIN(minute) FROM usage").fetchone()[0]


class UsageHistory(UsageHistoryProtocol):
    """Samples the router in the background while Aether is logged in to it, and answers history queries."""

    def __init__(
        self,
        store: UsageStoreProtocol,
        status_source: Callable[[], RouterStatus | None],
        clock: Callable[[], float] = time.time,
        interval_seconds: float = SAMPLE_SECONDS,
    ):
        self._store = store
        self._status_source = status_source
        self._clock = clock
        self._interval_seconds = interval_seconds
        self._meter = UsageMeter()
        self._stop = threading.Event()

    def start(self) -> None:
        threading.Thread(target=self._run, name="usage-history", daemon=True).start()

    def stop(self) -> None:
        self._stop.set()

    def sample(self) -> None:
        status = self._status_source()
        if status is None:
            self._meter = UsageMeter()  # logged out: start fresh next time instead of counting the gap as one spike
            return
        deltas = self._meter.deltas(status.devices)
        if deltas:
            self._store.add(self._minute(), deltas)

    def query(self, range_key: str, mac: str | None = None) -> dict[str, Any]:
        window = RANGES.get(range_key)
        if window is None:
            raise InvalidRequest(f"Unknown range {range_key!r}; use one of {', '.join(RANGES)}")
        since = self._minute() - window.minutes
        first = self._store.first_minute()
        return {
            "range": range_key,
            "bucket_seconds": window.bucket_minutes * SECONDS_PER_MINUTE,
            "since": since * SECONDS_PER_MINUTE,
            "recording_since": first * SECONDS_PER_MINUTE if first is not None else None,
            "devices": self._store.totals(since),
            "timeline": [
                {**point, "time": point.pop("minute") * SECONDS_PER_MINUTE}
                for point in self._store.timeline(since, window.bucket_minutes, mac)
            ],
        }

    def _minute(self) -> int:
        return int(self._clock() // SECONDS_PER_MINUTE)

    def _run(self) -> None:
        while not self._stop.wait(self._interval_seconds):
            try:
                self.sample()
            except ToolError as error:  # router unreachable for a moment; try again next tick
                log.debug("usage sample skipped: %s", error)
            except Exception:
                log.exception("usage sample failed")

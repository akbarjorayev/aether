"""Measures real internet throughput (not the Wi-Fi link rate) against Cloudflare's public speed-test endpoints."""
import http.client
import logging
import ssl
import threading
import time
from dataclasses import asdict, dataclass, replace
from statistics import median
from typing import Any, Callable, Iterator

from .errors import ToolError
from .protocols import SpeedClientProtocol, SpeedTestProtocol

SPEED_HOST = "speed.cloudflare.com"
REQUEST_HEADERS = {"User-Agent": "Aether/1.0"}
NETWORK_TIMEOUT_SECONDS = 15
LATENCY_SAMPLES = 10
PARALLEL_STREAMS = 4
DOWNLOAD_REQUEST_BYTES = 25_000_000
UPLOAD_REQUEST_BYTES = 1_048_576
BLOCK_BYTES = 65_536
BITS_PER_BYTE = 8
CONNECTION_LOST = "The connection to the speed-test server was lost. Check your internet connection and try again"
UNEXPECTED_FAILURE = "Unexpected error, see the console."
log= logging.getLogger("aether")

OnBytes = Callable[[int], None]
ShouldStop = Callable[[], bool]


def megabits_per_second(byte_count: int, seconds: float) -> float:
    """Calculates transfer speed in Megabits per second (Mbps)."""
    return round(byte_count * BITS_PER_BYTE / seconds / 1_000_000, 2) if seconds > 0 else 0.0


def jitter_ms(samples_ms: list[float]) -> float:
    """Average change between consecutive round trips: how much the delay wobbles."""
    if len(samples_ms) < 2:
        return 0.0
    changes = [abs(later - earlier) for earlier, later in zip(samples_ms, samples_ms[1:])]
    return round(sum(changes) / len(changes), 1)


def parse_trace(text: str) -> dict[str, str]:
    """Parses Cloudflare /cdn-cgi/trace key=value response lines."""
    return dict(line.split("=", 1) for line in text.splitlines() if "=" in line)


class _TransferStopped(Exception):
    """Raised inside an upload body to abort the request when the phase deadline passes."""


class CloudflareSpeedClient(SpeedClientProtocol):
    """The HTTP transport client that communicates with Cloudflare speed-test servers."""

    def __init__(self, host: str = SPEED_HOST, timeout_seconds: float = NETWORK_TIMEOUT_SECONDS):
        self._host = host
        self._timeout_seconds = timeout_seconds
        self._tls = ssl.create_default_context()

    def trace(self) -> dict[str, str]:
        connection = self._connect()
        try:
            return parse_trace(self._get(connection, "/cdn-cgi/trace").decode("utf-8", errors="replace"))
        except (OSError, http.client.HTTPException) as error:
            raise ToolError(f"Could not reach {self._host}. Check your internet connection and try again") from error
        finally:
            connection.close()

    def round_trips_ms(self, samples: int) -> list[float]:
        connection = self._connect()
        try:
            self._get(connection, "/__down?bytes=0")  # pays for the TLS handshake so it doesn't skew sample one
            timings = []
            for _ in range(samples):
                started = time.perf_counter()
                self._get(connection, "/__down?bytes=0")
                timings.append((time.perf_counter() - started) * 1000)
            return timings
        finally:
            connection.close()

    def download(self, on_bytes: OnBytes, should_stop: ShouldStop) -> None:
        connection = self._connect()
        try:
            while not should_stop():
                connection.request("GET", f"/__down?bytes={DOWNLOAD_REQUEST_BYTES}", headers=REQUEST_HEADERS)
                response = self._ok(connection.getresponse())
                while not should_stop() and (block := response.read(BLOCK_BYTES)):
                    on_bytes(len(block))
        finally:
            connection.close()

    def upload(self, on_bytes: OnBytes, should_stop: ShouldStop) -> None:
        connection = self._connect()
        headers = {**REQUEST_HEADERS, "Content-Length": str(UPLOAD_REQUEST_BYTES), "Content-Type": "application/octet-stream"}
        try:
            while not should_stop():
                connection.request("POST", "/__up", body=self._upload_body(on_bytes, should_stop), headers=headers)
                self._ok(connection.getresponse()).read()
        except _TransferStopped:
            pass  # deadline reached mid-request; the bytes already sent were counted
        finally:
            connection.close()

    @staticmethod
    def _upload_body(on_bytes: OnBytes, should_stop: ShouldStop) -> Iterator[bytes]:
        block = bytes(BLOCK_BYTES)
        for _ in range(UPLOAD_REQUEST_BYTES // BLOCK_BYTES):
            if should_stop():
                raise _TransferStopped
            yield block
            on_bytes(len(block))

    def _connect(self) -> http.client.HTTPSConnection:
        return http.client.HTTPSConnection(self._host, timeout=self._timeout_seconds, context=self._tls)

    def _get(self, connection: http.client.HTTPSConnection, path: str) -> bytes:
        connection.request("GET", path, headers=REQUEST_HEADERS)
        return self._ok(connection.getresponse()).read()

    @staticmethod
    def _ok(response: http.client.HTTPResponse) -> http.client.HTTPResponse:
        if response.status != 200:
            response.read()
            raise ToolError(f"Speed-test server answered HTTP {response.status}")
        return response


@dataclass(frozen=True)
class SpeedTestTiming:
    """Configurable timing parameters for speed test phases."""

    phase_seconds: float = 8.0
    warmup_seconds: float = 1.0  # TCP ramps up slowly; bytes moved before this don't count
    progress_interval_seconds: float = 0.25


@dataclass(frozen=True)
class SpeedTestState:
    """Immutable snapshot of speed test execution state."""

    phase: str = "idle"  # idle, latency, download, upload, done, error
    progress: float = 0.0  # 0..1 within the current phase
    live_mbps: float | None = None
    latency_ms: float | None = None
    jitter_ms: float | None = None
    download_mbps: float | None = None
    upload_mbps: float | None = None
    public_ip: str | None = None
    country: str | None = None
    server: str | None = None
    error: str | None = None


class _ByteMeter:
    """Thread-safe cumulative byte counter."""

    def __init__(self):
        self._lock = threading.Lock()
        self._total = 0

    def add(self, count: int) -> None:
        with self._lock:
            self._total += count

    @property
    def total(self) -> int:
        with self._lock:
            return self._total


class SpeedTest(SpeedTestProtocol):
    """Coordinates latency, download, and upload phases across parallel background worker threads."""

    def __init__(self, client: SpeedClientProtocol, timing: SpeedTestTiming = SpeedTestTiming()):
        self._client = client
        self._timing = timing
        self._lock = threading.Lock()
        self._state = SpeedTestState()

    def state(self) -> dict[str, Any]:
        with self._lock:
            return asdict(self._state)

    def start(self) -> bool:
        """Starts a test in the background; returns False if one is already running."""
        with self._lock:
            if self._state.phase not in ("idle", "done", "error"):
                return False
            self._state = SpeedTestState(phase="latency")
        threading.Thread(target=self.run, name="speed-test", daemon=True).start()
        return True

    def run(self) -> None:
        """Executes full speed test suite sequentially: trace -> latency -> download -> upload."""
        try:
            trace = self._client.trace()
            self._update(public_ip=trace.get("ip"), country=trace.get("loc"), server=trace.get("colo"))
            self._update(phase="latency", progress=0.0)
            samples = self._client.round_trips_ms(LATENCY_SAMPLES)
            self._update(latency_ms=round(median(samples), 1), jitter_ms=jitter_ms(samples), progress=1.0)
            download = self._measure("download", self._client.download)
            self._update(download_mbps=download)
            upload = self._measure("upload", self._client.upload)
            self._update(upload_mbps=upload, phase="done", progress=1.0, live_mbps=None)
        except ToolError as error:
            self._fail(str(error))
        except (OSError, http.client.HTTPException):
            self._fail(CONNECTION_LOST)
        except Exception:
            log.exception("Unexpected failure in the speed test")
            self._fail(UNEXPECTED_FAILURE)

    def _fail(self, message: str) -> None:
        log.warning("Speed test stopped: %s", message)
        self._update(phase="error", error=message, live_mbps=None)

    def _measure(self, phase: str, transfer: Callable[[OnBytes, ShouldStop], None]) -> float:
        self._update(phase=phase, progress=0.0, live_mbps=0.0)
        meter = _ByteMeter()
        stop = threading.Event()
        errors: list[Exception] = []

        def stream() -> None:
            try:
                transfer(meter.add, stop.is_set)
            except Exception as error:  # one broken stream shouldn't sink the others; reported below if all fail
                errors.append(error)

        threads = [threading.Thread(target=stream, daemon=True) for _ in range(PARALLEL_STREAMS)]
        started = time.monotonic()
        for thread in threads:
            thread.start()

        baseline_bytes, baseline_time = 0, started
        while (elapsed := time.monotonic() - started) < self._timing.phase_seconds:
            time.sleep(self._timing.progress_interval_seconds)
            now = time.monotonic()
            if baseline_time == started and now - started >= self._timing.warmup_seconds:
                baseline_bytes, baseline_time = meter.total, now
            live = megabits_per_second(meter.total - baseline_bytes, now - baseline_time)
            self._update(live_mbps=live, progress=min(1.0, elapsed / self._timing.phase_seconds))

        stop.set()
        ended, measured_bytes = time.monotonic(), meter.total  # bytes still in flight after the deadline don't count
        for thread in threads:
            thread.join(timeout=NETWORK_TIMEOUT_SECONDS)
        if measured_bytes == 0 and errors:
            raise errors[0]
        return megabits_per_second(measured_bytes - baseline_bytes, ended - baseline_time)

    def _update(self, **changes) -> None:
        with self._lock:
            self._state = replace(self._state, **changes)

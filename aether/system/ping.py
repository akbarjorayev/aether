"""Measures round-trip time to a host with Windows' ping."""
import re
from dataclasses import dataclass
from typing import Any

from ..protocols import CommandExecutorProtocol, PingProbeProtocol
from .shell import CommandError

# Windows prints "time=15ms" or "time<1ms"; "Destination host unreachable" lines carry no TTL and don't count.
REPLY = re.compile(r"time[=<](\d+)ms.*TTL=", re.IGNORECASE)
REPLY_TIMEOUT_MS = 1000


@dataclass(frozen=True)
class PingResult:
    """Statistics from an ICMP ping probe."""

    sent: int
    times_ms: tuple[int, ...]

    @property
    def received(self) -> int:
        return len(self.times_ms)

    @property
    def answered(self) -> bool:
        return self.received > 0

    @property
    def average_ms(self) -> float | None:
        return round(sum(self.times_ms) / self.received, 1) if self.answered else None

    @property
    def loss_percent(self) -> int:
        return round(100 * (self.sent - self.received) / self.sent) if self.sent else 0

    def to_json(self) -> dict[str, Any]:
        return {
            "sent": self.sent,
            "received": self.received,
            "loss_percent": self.loss_percent,
            "min_ms": min(self.times_ms, default=None),
            "average_ms": self.average_ms,
            "max_ms": max(self.times_ms, default=None),
            "times_ms": list(self.times_ms),
        }


def parse_ping(output: str, sent: int) -> PingResult:
    """Extracts round-trip time numbers from Windows ping command stdout."""
    return PingResult(sent=sent, times_ms=tuple(int(ms) for ms in REPLY.findall(output)))


class LatencyProbe(PingProbeProtocol):
    """Executes ping commands against network hosts and parses their latency."""

    def __init__(self, runner: CommandExecutorProtocol, timeout_ms: int = REPLY_TIMEOUT_MS):
        self._runner = runner
        self._timeout_ms = timeout_ms

    def ping(self, ip: str, count: int = 1) -> PingResult:
        command = ["ping", "-n", str(count), "-w", str(self._timeout_ms), ip]
        try:
            output = self._runner.run(command)
        except CommandError as error:
            output = error.output  # ping exits non-zero when nobody answers; its output is still the answer
        return parse_ping(output, count)

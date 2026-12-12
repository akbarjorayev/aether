"""Protocols defining interfaces for Aether's core domain and infrastructure components.

Adheres to SOLID principles:
- Interface Segregation Principle (ISP): Focused, cohesive interfaces for specific capabilities.
- Dependency Inversion Principle (DIP): High-level modules depend on abstractions rather than
  concrete infrastructure implementations.
"""
from pathlib import Path
from typing import Any, Callable, Protocol, runtime_checkable


@runtime_checkable
class CommandExecutorProtocol(Protocol):
    """Executes system commands and PowerShell scripts."""

    def run(self, command: list[str]) -> str:
        """Run a command line and return decoded stdout, or raise CommandError."""
        ...

    def powershell_json(self, script: str) -> Any:
        """Execute a PowerShell script and parse JSON output."""
        ...


@runtime_checkable
class InterfaceProviderProtocol(Protocol):
    """Provides active IPv4 network interfaces on the host."""

    def active_interfaces(self) -> list[Any]:
        """Return list of active NetworkInterface objects."""
        ...


@runtime_checkable
class PingProbeProtocol(Protocol):
    """Measures ICMP round-trip latency to a host."""

    def ping(self, ip: str, count: int = ...) -> Any:
        """Ping an IP address and return PingResult."""
        ...


@runtime_checkable
class WifiProviderProtocol(Protocol):
    """Provides Wi-Fi connection states, nearby airwaves, and saved profiles."""

    def connections(self) -> list[Any]:
        """Return current Wi-Fi adapter connections."""
        ...

    def nearby_networks(self) -> list[Any]:
        """Return visible nearby Wi-Fi networks."""
        ...

    def saved_profile_names(self) -> list[str]:
        """Return names of saved Wi-Fi profiles."""
        ...

    def saved_profile(self, name: str) -> Any:
        """Return details and password of a saved profile."""
        ...


@runtime_checkable
class SpeedClientProtocol(Protocol):
    """Underlying transport client for speed test endpoints."""

    def trace(self) -> dict[str, str]:
        """Retrieve Cloudflare trace info (ip, loc, colo)."""
        ...

    def round_trips_ms(self, samples: int) -> list[float]:
        """Measure round-trip latency samples in milliseconds."""
        ...

    def download(self, on_bytes: Callable[[int], None], should_stop: Callable[[], bool]) -> None:
        """Stream download data until should_stop returns True."""
        ...

    def upload(self, on_bytes: Callable[[int], None], should_stop: Callable[[], bool]) -> None:
        """Stream upload data until should_stop returns True."""
        ...


@runtime_checkable
class SpeedTestProtocol(Protocol):
    """Orchestrates speed test execution and publishes state."""

    def state(self) -> dict[str, Any]:
        """Return current speed test state dictionary."""
        ...

    def start(self) -> bool:
        """Start a background speed test if not already running."""
        ...


@runtime_checkable
class RouterClientProtocol(Protocol):
    """Communicates with the router's administration interface."""

    @property
    def host(self) -> str:
        """Router IP or hostname."""
        ...

    @property
    def connected(self) -> bool:
        """Whether a valid session token is currently held."""
        ...

    def info(self) -> Any:
        """Query router metadata (RouterInfo)."""
        ...

    def login(self, password: str) -> None:
        """Authenticate with admin password."""
        ...

    def logout(self) -> None:
        """Invalidate session token."""
        ...

    def status(self) -> Any:
        """Query live bandwidth and connected device stats (RouterStatus)."""
        ...


@runtime_checkable
class RouterSessionProtocol(Protocol):
    """Manages router session lifecycle and status cache."""

    def state(self) -> dict[str, Any]:
        """Return state dictionary including support, connection, info, and status."""
        ...

    def login(self, password: str) -> dict[str, Any]:
        """Log in to router and return state."""
        ...

    def logout(self) -> dict[str, Any]:
        """Log out and return state."""
        ...

    def connected_status(self) -> Any:
        """Return live RouterStatus if connected, else None."""
        ...


@runtime_checkable
class VendorLookupProtocol(Protocol):
    """Looks up hardware manufacturer names from MAC addresses."""

    @property
    def is_ready(self) -> bool:
        """Whether vendor database is loaded."""
        ...

    def lookup(self, mac: str) -> str | None:
        """Lookup manufacturer for a given MAC address."""
        ...

    def download_if_missing(self) -> None:
        """Download OUI list if cache is empty."""
        ...


@runtime_checkable
class UsageStoreProtocol(Protocol):
    """Repository for per-device network traffic data."""

    def add(self, minute: int, deltas: list[Any]) -> None:
        """Record usage deltas for a given minute."""
        ...

    def totals(self, since_minute: int) -> list[dict[str, Any]]:
        """Return aggregated totals per device since given minute."""
        ...

    def timeline(self, since_minute: int, bucket_minutes: int, mac: str | None = None) -> list[dict[str, Any]]:
        """Return time-series traffic points bucketed by minutes."""
        ...

    def first_minute(self) -> int | None:
        """Earliest minute recorded in the database."""
        ...


@runtime_checkable
class UsageHistoryProtocol(Protocol):
    """Service that periodically samples router traffic and answers history queries."""

    def start(self) -> None:
        """Start background sampling thread."""
        ...

    def stop(self) -> None:
        """Stop background sampling thread."""
        ...

    def sample(self) -> None:
        """Record a single sample from router status."""
        ...

    def query(self, range_key: str, mac: str | None = None) -> dict[str, Any]:
        """Query historical traffic for a range (e.g. '1h', '24h', '7d', '30d')."""
        ...


@runtime_checkable
class DeviceScannerProtocol(Protocol):
    """Discovers active devices across local network interfaces."""

    def scan(self, interfaces: list[Any]) -> list[Any]:
        """Scan given interfaces and return list of Device objects."""
        ...

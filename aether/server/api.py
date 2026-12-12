"""The dashboard's JSON endpoints: each one turns a request into a call on a domain object."""
import ipaddress
import threading
from dataclasses import asdict, dataclass, field
from datetime import datetime
from typing import Any, Callable

from ..devices.hotspot import phone_hotspot_hint
from ..devices.scanner import sweep_range
from ..errors import InvalidRequest
from ..protocols import (
    DeviceScannerProtocol,
    InterfaceProviderProtocol,
    PingProbeProtocol,
    RouterSessionProtocol,
    SpeedClientProtocol,
    SpeedTestProtocol,
    UsageHistoryProtocol,
    VendorLookupProtocol,
    WifiProviderProtocol,
)

DEVICE_PING_COUNT = 4


@dataclass(frozen=True)
class Request:
    """Parsed query string and JSON body of one API call."""

    query: dict[str, str] = field(default_factory=dict)
    body: dict = field(default_factory=dict)

    def require(self, name: str) -> str:
        value = self.query.get(name) if name in self.query else self.body.get(name)
        return _non_blank(name, value)

    def require_secret(self, name: str) -> str:
        """Secrets come from the JSON body only: a query string ends up in logs, history and proxies."""
        return _non_blank(name, self.body.get(name))


def _non_blank(name: str, value: Any) -> str:
    if not isinstance(value, str) or not value.strip():
        raise InvalidRequest(f"Missing '{name}'")
    return value


Endpoint = Callable[[Request], dict]


class DashboardApi:
    """Facade over the domain objects; defines which HTTP route calls what."""

    def __init__(
        self,
        wifi: WifiProviderProtocol,
        interfaces: InterfaceProviderProtocol,
        scanner: DeviceScannerProtocol,
        probe: PingProbeProtocol,
        speed: SpeedTestProtocol,
        speed_client: SpeedClientProtocol,
        vendors: VendorLookupProtocol,
        router: RouterSessionProtocol,
        history: UsageHistoryProtocol,
    ):
        self._wifi = wifi
        self._interfaces = interfaces
        self._scanner = scanner
        self._probe = probe
        self._speed = speed
        self._speed_client = speed_client
        self._vendors = vendors
        self._router = router
        self._history = history
        self._scan_lock = threading.Lock()

    def routes(self) -> dict[tuple[str, str], Endpoint]:
        return {
            ("GET", "/api/overview"): lambda request: self.overview(),
            ("GET", "/api/link"): lambda request: self.link(),
            ("GET", "/api/networks"): lambda request: self.nearby_networks(),
            ("GET", "/api/devices"): lambda request: self.devices(),
            ("GET", "/api/ping"): lambda request: self.ping(request.require("ip")),
            ("GET", "/api/profiles"): lambda request: self.saved_profiles(),
            ("GET", "/api/profile"): lambda request: self.saved_profile(request.require("name")),
            ("GET", "/api/public"): lambda request: self.public_info(),
            ("GET", "/api/speedtest"): lambda request: self._speed.state(),
            ("POST", "/api/speedtest"): lambda request: {"started": self._speed.start(), **self._speed.state()},
            ("GET", "/api/router"): lambda request: self._router.state(),
            ("POST", "/api/router/login"): lambda request: self._router.login(request.require_secret("password")),
            ("POST", "/api/router/logout"): lambda request: self._router.logout(),
            ("GET", "/api/router/history"): lambda request: self._history.query(request.require("range"), request.query.get("mac")),
        }

    def overview(self) -> dict[str, Any]:
        interfaces = self._interfaces.active_interfaces()
        by_alias = {interface.alias: interface for interface in interfaces}
        wifi = []
        for connection in self._wifi.connections():
            interface = by_alias.get(connection.adapter)
            gateway = interface.gateway if interface else None
            wifi.append({**asdict(connection), "phone_hotspot_hint": phone_hotspot_hint(connection.ssid, gateway)})
        return {"wifi": wifi, "interfaces": [interface.to_dict() for interface in interfaces]}

    def link(self) -> dict[str, Any]:
        return {"wifi": [asdict(connection) for connection in self._wifi.connections()], "at": _now()}

    def nearby_networks(self) -> dict[str, Any]:
        return {"networks": [asdict(network) for network in self._wifi.nearby_networks()]}

    def devices(self) -> dict[str, Any]:
        with self._scan_lock:
            devices = self._scanner.scan(self._interfaces.active_interfaces())
        return {"devices": [asdict(device) for device in devices], "vendor_db_ready": self._vendors.is_ready, "scanned_at": _now()}

    def ping(self, ip: str) -> dict[str, Any]:
        try:
            address = ipaddress.IPv4Address(ip)
        except ValueError as error:
            raise InvalidRequest(f"{ip!r} is not an IPv4 address") from error
        if not any(address in sweep_range(interface) for interface in self._interfaces.active_interfaces()):
            raise InvalidRequest(f"{ip} is not on one of your local networks")
        return {"ip": ip, **self._probe.ping(ip, count=DEVICE_PING_COUNT).to_json()}

    def saved_profiles(self) -> dict[str, Any]:
        current = {connection.profile for connection in self._wifi.connections() if connection.state == "connected"}
        names = self._wifi.saved_profile_names()
        return {"profiles": [{"name": name, "current": name in current} for name in names]}

    def saved_profile(self, name: str) -> dict[str, Any]:
        return asdict(self._wifi.saved_profile(name))

    def public_info(self) -> dict[str, Any]:
        trace = self._speed_client.trace()
        return {"ip": trace.get("ip"), "country": trace.get("loc"), "server": trace.get("colo")}


def _now() -> str:
    return datetime.now().isoformat(timespec="seconds")

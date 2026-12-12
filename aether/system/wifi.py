"""Reads the Wi-Fi link, the surrounding airwaves and saved networks from `netsh wlan` (read-only)."""
import re
from dataclasses import dataclass, field
from typing import Iterator

from ..errors import InvalidRequest, ToolError
from ..protocols import CommandExecutorProtocol, WifiProviderProtocol
from .shell import CommandError

KEY_VALUE = re.compile(r"^\s*([^:]+?)\s*:\s*(.*?)\s*$")
NETWORK_HEADER = re.compile(r"^SSID \d+$")
ACCESS_POINT_HEADER = re.compile(r"^BSSID \d+$")
FIRST_NUMBER = re.compile(r"-?\d+")
PROFILE_LINE_SUFFIX = "User Profile"
PROFILE_READ_FAILED = "Windows couldn't read that saved network"
LOCATION_HELP = (
    "Windows blocks Wi-Fi scanning until location access is on. Open Settings > Privacy & security > "
    "Location, turn on 'Location services' and 'Let desktop apps access your location', then refresh."
)


WIFI_SERVICE = "wlansvc"
WIFI_SERVICE_HELP = "Windows' Wi-Fi service isn't running, so this PC can't use Wi-Fi right now"


class WifiScanBlocked(ToolError):
    """Raised when Windows netsh requires location privacy permission."""


class WifiServiceOff(ToolError):
    """The Windows Wi-Fi service isn't running, which is normal on PCs without a Wi-Fi adapter."""


def _key_values(text: str) -> Iterator[tuple[str, str]]:
    for line in text.splitlines():
        match = KEY_VALUE.match(line)
        if match:
            yield match.group(1), match.group(2)


def _number(text: str | None) -> int | None:
    match = FIRST_NUMBER.search(text or "")
    return int(match.group()) if match else None


@dataclass(frozen=True)
class WifiConnection:
    """Active Wi-Fi connection details parsed from `netsh wlan show interfaces`."""

    adapter: str
    adapter_description: str
    adapter_mac: str
    state: str
    ssid: str | None
    bssid: str | None
    band: str | None
    channel: int | None
    radio_type: str | None
    authentication: str | None
    cipher: str | None
    receive_mbps: int | None
    transmit_mbps: int | None
    signal_percent: int | None
    rssi_dbm: int | None
    profile: str | None

    @classmethod
    def from_fields(cls, fields: dict[str, str]) -> "WifiConnection":
        return cls(
            adapter=fields.get("Name", "Wi-Fi"),
            adapter_description=fields.get("Description", ""),
            adapter_mac=fields.get("Physical address", ""),
            state=fields.get("State", "unknown"),
            ssid=fields.get("SSID"),
            bssid=fields.get("AP BSSID") or fields.get("BSSID"),
            band=fields.get("Band"),
            channel=_number(fields.get("Channel")),
            radio_type=fields.get("Radio type"),
            authentication=fields.get("Authentication"),
            cipher=fields.get("Cipher"),
            receive_mbps=_number(fields.get("Receive rate (Mbps)")),
            transmit_mbps=_number(fields.get("Transmit rate (Mbps)")),
            signal_percent=_number(fields.get("Signal")),
            rssi_dbm=_number(fields.get("Rssi")),
            profile=fields.get("Profile"),
        )


@dataclass(frozen=True)
class AccessPoint:
    """Individual BSSID entry within a visible network."""

    bssid: str
    signal_percent: int | None
    radio_type: str | None
    band: str | None
    channel: int | None
    connected_stations: int | None


@dataclass(frozen=True)
class NearbyNetwork:
    """A visible Wi-Fi network with one or more access points."""

    ssid: str
    authentication: str | None
    encryption: str | None
    access_points: list[AccessPoint] = field(default_factory=list)

    @property
    def strongest_signal(self) -> int:
        return max((ap.signal_percent or 0 for ap in self.access_points), default=0)


@dataclass(frozen=True)
class SavedProfile:
    """A saved Wi-Fi profile on the local Windows machine."""

    name: str
    authentication: tuple[str, ...]
    ciphers: tuple[str, ...]
    connection_mode: str | None
    mac_randomization: str | None
    cost: str | None
    has_password: bool
    password: str | None  # only present when Windows lets this user read it


def parse_interfaces(text: str) -> list[WifiConnection]:
    """Parses output of `netsh wlan show interfaces`."""
    blocks: list[dict[str, str]] = []
    for key, value in _key_values(text):
        if key == "Name":
            blocks.append({})
        if blocks:
            blocks[-1][key] = value
    return [WifiConnection.from_fields(block) for block in blocks]


def parse_networks(text: str) -> list[NearbyNetwork]:
    """Parses output of `netsh wlan show networks mode=bssid`."""
    networks: list[dict] = []
    access_point: dict | None = None
    for key, value in _key_values(text):
        if NETWORK_HEADER.match(key):
            networks.append({"ssid": value, "access_points": []})
            access_point = None
        elif ACCESS_POINT_HEADER.match(key) and networks:
            access_point = {"bssid": value}
            networks[-1]["access_points"].append(access_point)
        elif access_point is not None:
            access_point[key] = value
        elif networks:
            networks[-1][key] = value
    return [_build_network(network) for network in networks]


def _build_network(raw: dict) -> NearbyNetwork:
    access_points = [
        AccessPoint(
            bssid=ap["bssid"],
            signal_percent=_number(ap.get("Signal")),
            radio_type=ap.get("Radio type"),
            band=ap.get("Band"),
            channel=_number(ap.get("Channel")),
            connected_stations=_number(ap.get("Connected Stations")),
        )
        for ap in raw["access_points"]
    ]
    return NearbyNetwork(
        ssid=raw["ssid"],
        authentication=raw.get("Authentication"),
        encryption=raw.get("Encryption"),
        access_points=access_points,
    )


def parse_profile_names(text: str) -> list[str]:
    """Parses names of saved Wi-Fi profiles from `netsh wlan show profiles`."""
    return [value for key, value in _key_values(text) if key.endswith(PROFILE_LINE_SUFFIX) and value]


def parse_profile(name: str, text: str) -> SavedProfile:
    """Parses a specific profile's properties from `netsh wlan show profile name=... key=clear`."""
    first: dict[str, str] = {}
    authentication: list[str] = []
    ciphers: list[str] = []
    for key, value in _key_values(text):
        if key == "Authentication" and value not in authentication:
            authentication.append(value)
        elif key == "Cipher" and value not in ciphers:
            ciphers.append(value)
        first.setdefault(key, value)
    return SavedProfile(
        name=name,
        authentication=tuple(authentication),
        ciphers=tuple(ciphers),
        connection_mode=first.get("Connection mode"),
        mac_randomization=first.get("MAC Randomization"),
        cost=first.get("Cost"),
        has_password=first.get("Security key") == "Present",
        password=first.get("Key Content"),
    )


class WifiInspector(WifiProviderProtocol):
    """Executes netsh commands to inspect local Wi-Fi state, airwaves, and saved credentials."""

    def __init__(self, runner: CommandExecutorProtocol):
        self._runner = runner

    def connections(self) -> list[WifiConnection]:
        try:
            return parse_interfaces(self._show("interfaces"))
        except WifiServiceOff:
            return []  # a PC on cable only: no Wi-Fi link is the answer, not a failure

    def nearby_networks(self) -> list[NearbyNetwork]:
        networks = parse_networks(self._show("networks", "mode=bssid"))
        return sorted(networks, key=lambda network: -network.strongest_signal)

    def saved_profile_names(self) -> list[str]:
        return parse_profile_names(self._show("profiles"))

    def saved_profile(self, name: str) -> SavedProfile:
        if name not in self.saved_profile_names():
            raise InvalidRequest(f"No saved Wi-Fi network called {name!r}")
        try:
            text = self._runner.run(["netsh", "wlan", "show", "profile", f"name={name}", "key=clear"])
        except CommandError:
            # This command's output can hold the Wi-Fi key; it must not travel on in an error message or traceback.
            raise ToolError(PROFILE_READ_FAILED) from None
        return parse_profile(name, text)

    def _show(self, *what: str) -> str:
        """Runs `netsh wlan show ...` and explains the failures a user can do something about."""
        try:
            return self._runner.run(["netsh", "wlan", "show", *what])
        except CommandError as error:
            output = error.output.lower()
            if "location" in output:
                raise WifiScanBlocked(LOCATION_HELP) from error
            if WIFI_SERVICE in output:
                raise WifiServiceOff(WIFI_SERVICE_HELP) from error
            raise

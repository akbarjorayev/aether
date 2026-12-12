"""Describes this PC's active IPv4 network adapters (Wi-Fi, Ethernet, its own Mobile Hotspot)."""
import ipaddress
from dataclasses import asdict, dataclass
from typing import Any

from ..protocols import CommandExecutorProtocol, InterfaceProviderProtocol
from .shell import as_list, complete_rows

ADDRESS_FIELDS = ("IPAddress", "PrefixLength", "InterfaceIndex", "InterfaceAlias")
ADAPTER_FIELDS = ("ifIndex",)
ROUTE_FIELDS = ("InterfaceIndex", "NextHop")
DNS_FIELDS = ("InterfaceIndex",)

# Windows' Mobile Hotspot (Internet Connection Sharing) always hands itself this address.
WINDOWS_HOTSPOT_HOST_IP = "192.168.137.1"
UNUSABLE_NETWORKS = (ipaddress.ip_network("127.0.0.0/8"), ipaddress.ip_network("169.254.0.0/16"))

ADAPTER_SNAPSHOT_SCRIPT = """
$ips = Get-NetIPAddress -AddressFamily IPv4 | Select-Object IPAddress,PrefixLength,InterfaceIndex,InterfaceAlias
$adapters = Get-NetAdapter -IncludeHidden | Select-Object ifIndex,MacAddress,InterfaceDescription,LinkSpeed,@{n='Status';e={"$($_.Status)"}}
$routes = Get-NetRoute -AddressFamily IPv4 -DestinationPrefix 0.0.0.0/0 -ErrorAction SilentlyContinue | Select-Object InterfaceIndex,NextHop
$dns = Get-DnsClientServerAddress -AddressFamily IPv4 | Select-Object InterfaceIndex,ServerAddresses
@{ips=@($ips); adapters=@($adapters); routes=@($routes); dns=@($dns)} | ConvertTo-Json -Depth 5 -Compress
"""


@dataclass(frozen=True)
class NetworkInterface:
    """Represents an active physical or virtual network interface on Windows."""

    index: int
    alias: str
    description: str
    ip: str
    prefix_length: int
    mac: str
    gateway: str | None
    dns_servers: tuple[str, ...]
    link_speed: str

    @property
    def network(self) -> ipaddress.IPv4Network:
        return ipaddress.ip_network(f"{self.ip}/{self.prefix_length}", strict=False)

    @property
    def is_hosting_hotspot(self) -> bool:
        return self.ip == WINDOWS_HOTSPOT_HOST_IP

    def to_dict(self) -> dict[str, Any]:
        return {**asdict(self), "is_hosting_hotspot": self.is_hosting_hotspot}


def build_interfaces(snapshot: dict) -> list[NetworkInterface]:
    """Parses PowerShell snapshot dictionary into a list of usable NetworkInterface instances."""
    adapters = {adapter["ifIndex"]: adapter for adapter in complete_rows(snapshot.get("adapters"), ADAPTER_FIELDS)}
    gateways = {route["InterfaceIndex"]: route["NextHop"] for route in complete_rows(snapshot.get("routes"), ROUTE_FIELDS)}
    dns = {
        entry["InterfaceIndex"]: tuple(as_list(entry.get("ServerAddresses")))
        for entry in complete_rows(snapshot.get("dns"), DNS_FIELDS)
    }

    interfaces: list[NetworkInterface] = []
    for address in complete_rows(snapshot.get("ips"), ADDRESS_FIELDS):
        index = address["InterfaceIndex"]
        adapter = adapters.get(index)
        if not adapter or adapter.get("Status") != "Up" or _is_unusable(address["IPAddress"]):
            continue
        interfaces.append(
            NetworkInterface(
                index=index,
                alias=address["InterfaceAlias"],
                description=adapter.get("InterfaceDescription") or "",
                ip=address["IPAddress"],
                prefix_length=address["PrefixLength"],
                mac=(adapter.get("MacAddress") or "").replace("-", ":").lower(),
                gateway=gateways.get(index),
                dns_servers=dns.get(index, ()),
                link_speed=adapter.get("LinkSpeed") or "",
            )
        )
    return interfaces


def _is_unusable(ip: str) -> bool:
    address = ipaddress.ip_address(ip)
    return any(address in network for network in UNUSABLE_NETWORKS)


class InterfaceInspector(InterfaceProviderProtocol):
    """Queries and parses active IPv4 network interfaces via PowerShell."""

    def __init__(self, runner: CommandExecutorProtocol):
        self._runner = runner

    def active_interfaces(self) -> list[NetworkInterface]:
        raw_snapshot = self._runner.powershell_json(ADAPTER_SNAPSHOT_SCRIPT) or {}
        return build_interfaces(raw_snapshot)

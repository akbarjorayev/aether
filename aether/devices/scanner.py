"""Finds who is on each local network by provoking ARP replies and reading Windows' neighbor table."""
import ipaddress
import socket
import time
from concurrent.futures import ThreadPoolExecutor, wait
from dataclasses import dataclass

from ..protocols import CommandExecutorProtocol, DeviceScannerProtocol, PingProbeProtocol, VendorLookupProtocol
from ..system.network import NetworkInterface
from ..system.shell import complete_rows
from .mac import is_private_mac, is_real_device_mac, normalize_mac

# Never sweep more than a /24 (254 hosts) around our own address, even on bigger subnets.
NARROWEST_SWEEP_PREFIX = 24
WAKE_PORT = 9  # "discard" port: we only need the OS to resolve each address via ARP, nobody has to answer.
WAKE_ROUNDS = 2
SECONDS_BETWEEN_ROUNDS = 0.4
SECONDS_FOR_REPLIES = 1.6
HOSTNAME_LOOKUP_SECONDS = 2.5
PING_WORKERS = 32
CONFIRMED_STATE = "Reachable"
LIVE_STATES = {"Reachable", "Stale", "Delay", "Probe"}
NEIGHBOR_FIELDS = ("IPAddress", "InterfaceIndex", "State")

NEIGHBOR_SCRIPT = (
    "@(Get-NetNeighbor -AddressFamily IPv4 | Select-Object IPAddress,LinkLayerAddress,InterfaceIndex,"
    "@{n='State';e={\"$($_.State)\"}}) | ConvertTo-Json -Compress"
)


@dataclass(frozen=True)
class Neighbor:
    """An entry in the OS ARP / neighbor discovery cache."""

    ip: str
    mac: str
    interface_index: int
    state: str


@dataclass(frozen=True)
class Device:
    """A discovered device on the local network."""

    ip: str
    mac: str
    role: str  # "router", "this-pc" or "device"
    network: str
    online: bool
    latency_ms: float | None
    private_mac: bool
    vendor: str | None
    hostname: str | None


def sweep_range(interface: NetworkInterface) -> ipaddress.IPv4Network:
    """Returns the subnet range to sweep, bounded to at most a /24 network."""
    prefix = max(interface.prefix_length, NARROWEST_SWEEP_PREFIX)
    return ipaddress.ip_network(f"{interface.ip}/{prefix}", strict=False)


def select_neighbors(neighbors: list[Neighbor], interfaces: list[NetworkInterface]) -> list[tuple[Neighbor, NetworkInterface]]:
    """Filters neighbor records to live unicast devices that belong to our subnets."""
    by_index = {interface.index: interface for interface in interfaces}
    selected: list[tuple[Neighbor, NetworkInterface]] = []
    for neighbor in neighbors:
        interface = by_index.get(neighbor.interface_index)
        if (
            interface
            and neighbor.state in LIVE_STATES
            and is_real_device_mac(neighbor.mac)
            and ipaddress.ip_address(neighbor.ip) in sweep_range(interface)
            and neighbor.ip != interface.ip
        ):
            selected.append((neighbor, interface))
    return selected


class HostnameResolver:
    """Resolves IP addresses to hostnames concurrently via reverse DNS."""

    def resolve_all(self, ips: list[str]) -> dict[str, str]:
        if not ips:
            return {}
        executor = ThreadPoolExecutor(max_workers=min(32, len(ips)))
        futures = {executor.submit(self._resolve, ip): ip for ip in ips}
        done, _ = wait(futures, timeout=HOSTNAME_LOOKUP_SECONDS)
        executor.shutdown(wait=False, cancel_futures=True)
        names = {futures[future]: future.result() for future in done}
        return {ip: name for ip, name in names.items() if name}

    @staticmethod
    def _resolve(ip: str) -> str | None:
        try:
            name = socket.gethostbyaddr(ip)[0]
        except OSError:
            return None
        return None if name == ip else name


class NetworkWaker:
    """Sends lightweight UDP packets to populate the kernel ARP table across interfaces."""

    def __init__(
        self,
        wake_port: int = WAKE_PORT,
        rounds: int = WAKE_ROUNDS,
        round_interval_seconds: float = SECONDS_BETWEEN_ROUNDS,
        reply_wait_seconds: float = SECONDS_FOR_REPLIES,
    ):
        self._wake_port = wake_port
        self._rounds = rounds
        self._round_interval_seconds = round_interval_seconds
        self._reply_wait_seconds = reply_wait_seconds

    def wake(self, interfaces: list[NetworkInterface]) -> None:
        targets = [str(host) for interface in interfaces for host in sweep_range(interface).hosts() if str(host) != interface.ip]
        with socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as udp:
            for round_number in range(self._rounds):
                if round_number:
                    time.sleep(self._round_interval_seconds)
                for ip in targets:
                    try:
                        udp.sendto(b"", (ip, self._wake_port))
                    except OSError:
                        pass  # an unreachable address is normal during a sweep
        time.sleep(self._reply_wait_seconds)


class NeighborReader:
    """Queries Windows neighbor table using PowerShell."""

    def __init__(self, runner: CommandExecutorProtocol):
        self._runner = runner

    def read_neighbors(self) -> list[Neighbor]:
        rows = complete_rows(self._runner.powershell_json(NEIGHBOR_SCRIPT), NEIGHBOR_FIELDS)
        return [
            Neighbor(
                ip=row["IPAddress"],
                mac=normalize_mac(row.get("LinkLayerAddress") or ""),
                interface_index=row["InterfaceIndex"],
                state=row["State"],
            )
            for row in rows
        ]


class DeviceEnricher:
    """Combines neighbor entries, network interfaces, hostnames, and latencies into Device models."""

    def __init__(self, vendors: VendorLookupProtocol):
        self._vendors = vendors

    def describe_neighbor(
        self,
        neighbor: Neighbor,
        interface: NetworkInterface,
        hostnames: dict[str, str],
        latencies: dict[str, float | None],
    ) -> Device:
        latency = latencies.get(neighbor.ip)
        return Device(
            ip=neighbor.ip,
            mac=neighbor.mac,
            role="router" if neighbor.ip == interface.gateway else "device",
            network=interface.alias,
            online=neighbor.state == CONFIRMED_STATE or latency is not None,
            latency_ms=latency,
            private_mac=is_private_mac(neighbor.mac),
            vendor=self._vendors.lookup(neighbor.mac),
            hostname=hostnames.get(neighbor.ip),
        )

    def describe_this_pc(self, interface: NetworkInterface, hostnames: dict[str, str]) -> Device:
        return Device(
            ip=interface.ip,
            mac=interface.mac,
            role="this-pc",
            network=interface.alias,
            online=True,
            latency_ms=0,
            private_mac=is_private_mac(interface.mac),
            vendor=self._vendors.lookup(interface.mac),
            hostname=hostnames.get(interface.ip) or socket.gethostname(),
        )


class DeviceScanner(DeviceScannerProtocol):
    """Coordinates waking, neighbor discovery, pinging, and hostname resolution for network devices."""

    def __init__(
        self,
        runner: CommandExecutorProtocol,
        vendors: VendorLookupProtocol,
        resolver: HostnameResolver,
        probe: PingProbeProtocol,
        waker: NetworkWaker | None = None,
        neighbor_reader: NeighborReader | None = None,
        enricher: DeviceEnricher | None = None,
    ):
        self._runner = runner
        self._vendors = vendors
        self._resolver = resolver
        self._probe = probe
        self._waker = waker or NetworkWaker()
        self._neighbor_reader = neighbor_reader or NeighborReader(runner)
        self._enricher = enricher or DeviceEnricher(vendors)

    def scan(self, interfaces: list[NetworkInterface]) -> list[Device]:
        self._waker.wake(interfaces)
        found = select_neighbors(self._neighbor_reader.read_neighbors(), interfaces)
        with ThreadPoolExecutor(max_workers=PING_WORKERS) as pool:
            pings = {neighbor.ip: pool.submit(self._probe.ping, neighbor.ip) for neighbor, _ in found}
            hostnames = self._resolver.resolve_all([neighbor.ip for neighbor, _ in found] + [i.ip for i in interfaces])
            latencies = {ip: ping.result().average_ms for ip, ping in pings.items()}
        devices = [self._enricher.describe_this_pc(interface, hostnames) for interface in interfaces]
        devices += [self._enricher.describe_neighbor(neighbor, interface, hostnames, latencies) for neighbor, interface in found]
        return sorted(devices, key=lambda device: (device.network, ipaddress.ip_address(device.ip)))

"""Tests for the refactored SOLID/OOP components."""
import io
import unittest
from http import HTTPStatus

from aether.devices.mac import is_private_mac, is_real_device_mac, mac_prefix, normalize_mac
from aether.devices.scanner import DeviceEnricher, Neighbor, NeighborReader
from aether.errors import InvalidRequest
from aether.server.security import RequestSecurityGuard
from aether.system.network import NetworkInterface


class DummyVendors:
    def lookup(self, mac: str) -> str | None:
        if mac_prefix(mac) == "00005E":
            return "Xiaomi"
        return None


class DummyRunner:
    def __init__(self, json_data):
        self._json_data = json_data

    def powershell_json(self, script: str):
        return self._json_data

    def run(self, command: list[str]) -> str:
        return ""


def make_test_interface(**overrides) -> NetworkInterface:
    values = dict(
        index=14,
        alias="Wi-Fi",
        description="Intel",
        ip="192.168.31.20",
        prefix_length=24,
        mac="00:00:5e:00:53:01",
        gateway="192.168.31.1",
        dns_servers=(),
        link_speed="100 Mbps",
    )
    return NetworkInterface(**{**values, **overrides})


class MacUtilsTest(unittest.TestCase):
    def test_normalize_mac(self):
        self.assertEqual(normalize_mac("00-00-5E-00-53-01"), "00:00:5e:00:53:01")
        self.assertEqual(normalize_mac("00:00:5e:00:53:01"), "00:00:5e:00:53:01")

    def test_mac_prefix(self):
        self.assertEqual(mac_prefix("00:00:5e:00:53:01"), "00005E")
        self.assertEqual(mac_prefix("00-00-5E-00-53-01"), "00005E")

    def test_is_private_mac(self):
        # Locally administered bit: 2nd hex digit has bit 1 set (e.g. x2, x6, xA, xE)
        self.assertTrue(is_private_mac("02:00:5e:00:53:03"))
        self.assertFalse(is_private_mac("00:00:5e:00:53:02"))

    def test_is_real_device_mac(self):
        self.assertTrue(is_real_device_mac("00:00:5e:00:53:02"))
        self.assertFalse(is_real_device_mac("ff:ff:ff:ff:ff:ff"))
        self.assertFalse(is_real_device_mac("00:00:00:00:00:00"))
        self.assertFalse(is_real_device_mac("01:00:5e:00:00:fb"))  # multicast
        self.assertFalse(is_real_device_mac("short"))


class RequestSecurityGuardTest(unittest.TestCase):
    def setUp(self):
        self.hosts = frozenset({"127.0.0.1:8765", "localhost:8765"})

    def test_host_validation(self):
        self.assertTrue(RequestSecurityGuard.is_host_allowed("127.0.0.1:8765", self.hosts))
        self.assertTrue(RequestSecurityGuard.is_host_allowed("localhost:8765", self.hosts))
        self.assertFalse(RequestSecurityGuard.is_host_allowed("attacker.com", self.hosts))
        self.assertFalse(RequestSecurityGuard.is_host_allowed(None, self.hosts))

    def test_read_json_body_validation(self):
        # Valid JSON
        rfile = io.BytesIO(b'{"key": "value"}')
        headers = {"Content-Type": "application/json", "Content-Length": "16"}
        body = RequestSecurityGuard.read_json_body(rfile, headers)
        self.assertEqual(body, {"key": "value"})

        # Invalid Content-Type
        with self.assertRaises(InvalidRequest):
            RequestSecurityGuard.read_json_body(io.BytesIO(b""), {"Content-Type": "text/plain"})

        # Body too large
        with self.assertRaises(InvalidRequest):
            RequestSecurityGuard.read_json_body(
                io.BytesIO(b""),
                {"Content-Type": "application/json", "Content-Length": "100000"},
            )

        # Invalid JSON payload
        with self.assertRaises(InvalidRequest):
            RequestSecurityGuard.read_json_body(
                io.BytesIO(b"not-json"),
                {"Content-Type": "application/json", "Content-Length": "8"},
            )

        # Bytes that aren't text
        with self.assertRaises(InvalidRequest):
            RequestSecurityGuard.read_json_body(
                io.BytesIO(b"\x80"),
                {"Content-Type": "application/json", "Content-Length": "1"},
            )

        # Lengths that look numeric to Python but aren't plain digits, or are absurdly long
        for length in ("²", "9" * 5000):
            with self.subTest(length=length[:5]), self.assertRaises(InvalidRequest):
                RequestSecurityGuard.read_json_body(
                    io.BytesIO(b""),
                    {"Content-Type": "application/json", "Content-Length": length},
                )

        # JSON not object
        with self.assertRaises(InvalidRequest):
            RequestSecurityGuard.read_json_body(
                io.BytesIO(b"[1, 2, 3]"),
                {"Content-Type": "application/json", "Content-Length": "9"},
            )


class DeviceEnricherTest(unittest.TestCase):
    def setUp(self):
        self.enricher = DeviceEnricher(DummyVendors())
        self.iface = make_test_interface()

    def test_describe_this_pc(self):
        dev = self.enricher.describe_this_pc(self.iface, {"192.168.31.20": "MyLaptop"})
        self.assertEqual(dev.role, "this-pc")
        self.assertEqual(dev.ip, "192.168.31.20")
        self.assertEqual(dev.hostname, "MyLaptop")
        self.assertTrue(dev.online)
        self.assertEqual(dev.latency_ms, 0)

    def test_describe_neighbor_router_and_device(self):
        router_neighbor = Neighbor(ip="192.168.31.1", mac="00:00:5e:00:53:02", interface_index=14, state="Reachable")
        router_dev = self.enricher.describe_neighbor(
            router_neighbor, self.iface, {"192.168.31.1": "MiRouter"}, {"192.168.31.1": 1.2}
        )
        self.assertEqual(router_dev.role, "router")
        self.assertEqual(router_dev.vendor, "Xiaomi")
        self.assertEqual(router_dev.latency_ms, 1.2)
        self.assertTrue(router_dev.online)

        device_neighbor = Neighbor(ip="192.168.31.55", mac="02:00:5e:00:53:03", interface_index=14, state="Stale")
        device_dev = self.enricher.describe_neighbor(device_neighbor, self.iface, {}, {})
        self.assertEqual(device_dev.role, "device")
        self.assertTrue(device_dev.private_mac)
        self.assertFalse(device_dev.online)  # Stale and no latency


class NeighborReaderTest(unittest.TestCase):
    def test_read_neighbors(self):
        runner = DummyRunner([
            {"IPAddress": "192.168.31.1", "LinkLayerAddress": "00-00-5E-00-53-02", "InterfaceIndex": 14, "State": "Reachable"},
        ])
        reader = NeighborReader(runner)
        neighbors = reader.read_neighbors()
        self.assertEqual(len(neighbors), 1)
        self.assertEqual(neighbors[0].ip, "192.168.31.1")
        self.assertEqual(neighbors[0].mac, "00:00:5e:00:53:02")
        self.assertEqual(neighbors[0].interface_index, 14)
        self.assertEqual(neighbors[0].state, "Reachable")


if __name__ == "__main__":
    unittest.main()

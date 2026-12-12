import ipaddress
import unittest

from aether.devices.hotspot import phone_hotspot_hint
from aether.devices.mac import is_private_mac, is_real_device_mac
from aether.devices.scanner import Neighbor, NeighborReader, select_neighbors, sweep_range
from aether.devices.vendors import parse_vendor_list
from aether.system.network import NetworkInterface, build_interfaces
from aether.system.shell import as_list


def make_interface(**overrides) -> NetworkInterface:
    values = dict(index=14, alias="Wi-Fi", description="Intel", ip="192.168.31.20", prefix_length=24,
                  mac="00:00:5e:00:53:01", gateway="192.168.31.1", dns_servers=(), link_speed="")
    return NetworkInterface(**{**values, **overrides})


class BuildInterfacesTest(unittest.TestCase):
    def test_keeps_only_up_adapters_with_real_addresses(self):
        snapshot = {
            "ips": [
                {"IPAddress": "192.168.31.20", "PrefixLength": 24, "InterfaceIndex": 14, "InterfaceAlias": "Wi-Fi"},
                {"IPAddress": "169.254.1.2", "PrefixLength": 16, "InterfaceIndex": 9, "InterfaceAlias": "Local Area Connection* 2"},
                {"IPAddress": "127.0.0.1", "PrefixLength": 8, "InterfaceIndex": 1, "InterfaceAlias": "Loopback"},
                {"IPAddress": "10.0.0.5", "PrefixLength": 24, "InterfaceIndex": 7, "InterfaceAlias": "Ethernet"},
            ],
            "adapters": [
                {"ifIndex": 14, "MacAddress": "00-00-5E-00-53-01", "InterfaceDescription": "Intel", "LinkSpeed": "54 Mbps", "Status": "Up"},
                {"ifIndex": 9, "MacAddress": "02-00-5E-00-53-01", "InterfaceDescription": "Wi-Fi Direct", "Status": "Up"},
                {"ifIndex": 7, "MacAddress": "AA-BB-CC-00-11-22", "InterfaceDescription": "Realtek", "Status": "Disconnected"},
            ],
            "routes": {"InterfaceIndex": 14, "NextHop": "192.168.31.1"},
            "dns": [{"InterfaceIndex": 14, "ServerAddresses": "192.168.31.1"}],
        }
        [wifi] = build_interfaces(snapshot)
        self.assertEqual((wifi.alias, wifi.mac, wifi.gateway, wifi.dns_servers), ("Wi-Fi", "00:00:5e:00:53:01", "192.168.31.1", ("192.168.31.1",)))
        self.assertFalse(wifi.is_hosting_hotspot)

    def test_interface_rows_missing_fields_are_skipped(self):
        snapshot = {
            "ips": [
                {"IPAddress": "192.168.31.20", "PrefixLength": 24, "InterfaceIndex": 14, "InterfaceAlias": "Wi-Fi"},
                {"IPAddress": "192.168.56.1", "InterfaceIndex": 14, "InterfaceAlias": "Wi-Fi"},
            ],
            "adapters": [{"ifIndex": 14, "MacAddress": "00-00-5E-00-53-01", "Status": "Up"}, {"Status": "Up"}],
            "routes": [{"InterfaceIndex": 14, "NextHop": "192.168.31.1"}, {"NextHop": "10.0.0.1"}],
            "dns": [{"ServerAddresses": "1.1.1.1"}],
        }
        [wifi] = build_interfaces(snapshot)
        self.assertEqual((wifi.ip, wifi.gateway, wifi.dns_servers), ("192.168.31.20", "192.168.31.1", ()))

    def test_neighbor_rows_missing_fields_are_skipped(self):
        class Runner:
            def powershell_json(self, script):
                return [
                    {"IPAddress": "192.168.31.5", "LinkLayerAddress": "aa-bb-cc-dd-ee-ff", "InterfaceIndex": 14, "State": "Reachable"},
                    {"IPAddress": "192.168.31.6"},
                ]

        [neighbor] = NeighborReader(Runner()).read_neighbors()
        self.assertEqual(neighbor.ip, "192.168.31.5")

    def test_windows_mobile_hotspot_address_is_recognized(self):
        self.assertTrue(make_interface(ip="192.168.137.1", gateway=None).is_hosting_hotspot)

    def test_as_list_unwraps_powershell_shapes(self):
        self.assertEqual(as_list(None), [])
        self.assertEqual(as_list({"a": 1}), [{"a": 1}])
        self.assertEqual(as_list({"value": [1, 2], "Count": 2}), [1, 2])


class ScannerSelectionTest(unittest.TestCase):
    def test_sweep_never_exceeds_a_slash_24(self):
        self.assertEqual(sweep_range(make_interface(ip="10.4.7.9", prefix_length=16)), ipaddress.ip_network("10.4.7.0/24"))
        self.assertEqual(sweep_range(make_interface(ip="172.20.10.2", prefix_length=28)), ipaddress.ip_network("172.20.10.0/28"))

    def test_keeps_live_unicast_neighbors_on_our_subnet(self):
        wifi = make_interface()
        neighbors = [
            Neighbor("192.168.31.1", "00:00:5e:00:53:02", 14, "Reachable"),
            Neighbor("192.168.31.49", "02:00:5e:00:53:03", 14, "Stale"),
            Neighbor("192.168.31.50", "00:00:00:00:00:00", 14, "Unreachable"),
            Neighbor("192.168.31.51", "aa:bb:cc:dd:ee:01", 14, "Unreachable"),
            Neighbor("192.168.31.255", "ff:ff:ff:ff:ff:ff", 14, "Permanent"),
            Neighbor("224.0.0.251", "01:00:5e:00:00:fb", 14, "Permanent"),
            Neighbor("192.168.31.60", "aa:bb:cc:dd:ee:02", 99, "Reachable"),
        ]
        selected = [neighbor.ip for neighbor, _ in select_neighbors(neighbors, [wifi])]
        self.assertEqual(selected, ["192.168.31.1", "192.168.31.49"])

    def test_mac_classification(self):
        self.assertTrue(is_real_device_mac("00:00:5e:00:53:02"))
        self.assertFalse(is_real_device_mac("01:00:5e:00:00:fb"))
        self.assertFalse(is_real_device_mac(""))
        self.assertTrue(is_private_mac("02:00:5e:00:53:03"))
        self.assertFalse(is_private_mac("00:00:5e:00:53:02"))


class VendorListTest(unittest.TestCase):
    def test_reads_24_bit_prefixes_and_skips_longer_blocks(self):
        text = (
            "# comment\n"
            "04:67:61         \tXiaomiMobile\tBeijing Xiaomi Mobile Software Co., Ltd\n"
            "C4:23:60\tIntel       \tIntel Corporate\n"
            "00:1B:C5:00:00/36\tConverging\tConverging Systems Inc.\n"
        )
        self.assertEqual(parse_vendor_list(text), {"046761": "Beijing Xiaomi Mobile Software Co., Ltd", "C42360": "Intel Corporate"})


class PhoneHotspotHintTest(unittest.TestCase):
    def test_recognizes_iphone_gateway(self):
        self.assertIn("iPhone", phone_hotspot_hint("Sam's net", "172.20.10.1"))

    def test_recognizes_phone_name_in_ssid(self):
        self.assertIn("redmi", phone_hotspot_hint("My redmi phone", "192.168.88.1"))

    def test_home_router_gets_no_hint(self):
        self.assertIsNone(phone_hotspot_hint("HomeWiFi", "192.168.31.1"))


if __name__ == "__main__":
    unittest.main()

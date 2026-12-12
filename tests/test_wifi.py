import unittest

from aether.errors import ToolError
from aether.system.shell import CommandError
from aether.system.wifi import WifiInspector, WifiScanBlocked, parse_interfaces, parse_networks

INTERFACES_OUTPUT = """
There is 1 interface on the system:

    Name                   : Wi-Fi
    Description            : Example Wireless Adapter
    Physical address       : 00:00:5e:00:53:01
    State                  : connected
    SSID                   : HomeWiFi
    AP BSSID               : 00:00:5e:00:53:0a
    Band                   : 2.4 GHz
    Channel                : 6
    Connected Akm-cipher   : [ akm = 00-0f-ac:02, cipher =  00-0f-ac:04 ]
    Radio type             : 802.11n
    Authentication         : WPA2-Personal
    Cipher                 : CCMP
    Receive rate (Mbps)    : 90
    Transmit rate (Mbps)   : 30
    Signal                 : 55%
    Rssi                   : -63
"""

NETWORKS_OUTPUT = """
Interface name : Wi-Fi
There are 2 networks currently visible.

SSID 1 : Neighbour_5G
    Network type            : Infrastructure
    Authentication          : WPA2-Personal
    Encryption              : CCMP
    BSSID 1                 : 00:00:5e:00:53:0c
         Signal             : 29%
         Radio type         : 802.11ac
         Band               : 5 GHz
         Channel            : 44
         Bss Load:
             Connected Stations:         4
             Channel Utilization:        0 (0 %)

SSID 2 :
    Authentication          : WPA2-Personal
    BSSID 1                 : 00:00:5e:00:53:0a
         Signal             : 56%
         Band               : 2.4 GHz
    BSSID 2                 : 00:00:5e:00:53:0b
         Signal             : 80%
"""


class FakeRunner:
    def __init__(self, error: CommandError):
        self._error = error

    def run(self, command, encoding="oem"):
        raise self._error


class ParseInterfacesTest(unittest.TestCase):
    def test_reads_connection_details_and_keeps_colons_inside_values(self):
        [connection] = parse_interfaces(INTERFACES_OUTPUT)
        self.assertEqual(connection.ssid, "HomeWiFi")
        self.assertEqual(connection.bssid, "00:00:5e:00:53:0a")
        self.assertEqual(connection.adapter_mac, "00:00:5e:00:53:01")
        self.assertEqual((connection.signal_percent, connection.rssi_dbm), (55, -63))
        self.assertEqual((connection.receive_mbps, connection.transmit_mbps, connection.channel), (90, 30, 6))

    def test_disconnected_adapter_has_no_ssid(self):
        [connection] = parse_interfaces("    Name : Wi-Fi\n    State : disconnected\n")
        self.assertEqual(connection.state, "disconnected")
        self.assertIsNone(connection.ssid)
        self.assertIsNone(connection.signal_percent)

    def test_no_adapters_gives_empty_list(self):
        self.assertEqual(parse_interfaces("There is no wireless interface on the system."), [])


class ParseNetworksTest(unittest.TestCase):
    def test_groups_access_points_under_their_network(self):
        first, hidden = parse_networks(NETWORKS_OUTPUT)
        self.assertEqual(first.ssid, "Neighbour_5G")
        self.assertEqual(first.authentication, "WPA2-Personal")
        [ap] = first.access_points
        self.assertEqual((ap.bssid, ap.signal_percent, ap.channel, ap.band), ("00:00:5e:00:53:0c", 29, 44, "5 GHz"))
        self.assertEqual(ap.connected_stations, 4)
        self.assertEqual(hidden.ssid, "")
        self.assertEqual([ap.signal_percent for ap in hidden.access_points], [56, 80])


class WifiInspectorTest(unittest.TestCase):
    def test_location_denial_becomes_actionable_error(self):
        denied = CommandError(["netsh"], "Network shell commands need location permission to access WLAN information.")
        with self.assertRaisesRegex(WifiScanBlocked, "Location"):
            WifiInspector(FakeRunner(denied)).nearby_networks()

    def test_location_denial_is_explained_for_the_current_link_too(self):
        denied = CommandError(["netsh"], "Network shell commands need location permission to access WLAN information.")
        with self.assertRaisesRegex(WifiScanBlocked, "Location"):
            WifiInspector(FakeRunner(denied)).connections()

    def test_pc_without_wifi_has_no_connections_and_a_clear_scan_error(self):
        no_service = CommandError(["netsh"], "The Wireless AutoConfig Service (wlansvc) is not running.")
        inspector = WifiInspector(FakeRunner(no_service))
        self.assertEqual(inspector.connections(), [])
        with self.assertRaisesRegex(ToolError, "Wi-Fi service"):
            inspector.nearby_networks()

    def test_other_failures_propagate_unchanged(self):
        with self.assertRaises(CommandError):
            WifiInspector(FakeRunner(CommandError(["netsh"], "service not running"))).nearby_networks()

    def test_profile_read_failure_hides_command_output(self):
        class ProfileRunner:
            def run(self, command):
                if "key=clear" in command:
                    raise CommandError(command, "Key Content : hunter2")
                return "    All User Profile     : Home\n"

        with self.assertRaises(ToolError) as caught:
            WifiInspector(ProfileRunner()).saved_profile("Home")
        error = caught.exception
        self.assertNotIn("hunter2", str(error))
        self.assertIsNone(error.__cause__)
        self.assertTrue(error.__suppress_context__)


if __name__ == "__main__":
    unittest.main()

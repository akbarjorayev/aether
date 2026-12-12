import unittest

from aether.errors import InvalidRequest
from aether.system.ping import LatencyProbe, parse_ping
from aether.system.shell import CommandError, decode_console_output
from aether.system.wifi import WifiInspector, parse_profile, parse_profile_names

PING_OUTPUT = """
Pinging 192.168.31.1 with 32 bytes of data:
Reply from 192.168.31.1: bytes=32 time=24ms TTL=64
Reply from 192.168.31.1: bytes=32 time<1ms TTL=64
Request timed out.
Reply from 192.168.31.20: Destination host unreachable.
"""

PROFILES_OUTPUT = """
Profiles on interface Wi-Fi:

Group policy profiles (read only)
---------------------------------
    <None>

User profiles
-------------
    All User Profile     : HomeWiFi
    All User Profile     : guest network \U0001f4f6
"""

PROFILE_OUTPUT = """
Profile HomeWiFi on interface Wi-Fi:
Applied: All User Profile
    Name                   : HomeWiFi
    Control options        :
        Connection mode    : Connect automatically
        MAC Randomization  : Disabled
Security settings
-----------------
    Authentication         : WPA3-Personal
    Cipher                 : GCMP-256
    Authentication         : WPA2-Personal
    Cipher                 : CCMP
    Authentication         : WPA2-Personal
    Cipher                 : CCMP
    Security key           : Present
    Key Content            : s3cret:with:colons
Cost settings
-------------
    Cost                   : Unrestricted
"""


class ScriptedRunner:
    def __init__(self, outputs: dict[str, str] | None = None, failure: CommandError | None = None):
        self._outputs = outputs or {}
        self._failure = failure
        self.commands: list[list[str]] = []

    def run(self, command: list[str]) -> str:
        self.commands.append(command)
        if self._failure:
            raise self._failure
        return next(text for key, text in self._outputs.items() if key in " ".join(command))


class PingTest(unittest.TestCase):
    def test_counts_only_real_replies(self):
        result = parse_ping(PING_OUTPUT, sent=4)
        self.assertEqual(result.times_ms, (24, 1))
        self.assertEqual(result.to_json()["loss_percent"], 50)
        self.assertEqual(result.average_ms, 12.5)

    def test_silent_host_is_reported_not_raised(self):
        silent = ScriptedRunner(failure=CommandError(["ping"], "Request timed out."))
        result = LatencyProbe(silent).ping("192.168.31.250")
        self.assertFalse(result.answered)
        self.assertIsNone(result.to_json()["average_ms"])


class ProfilesTest(unittest.TestCase):
    def test_lists_profile_names_including_emoji(self):
        self.assertEqual(parse_profile_names(PROFILES_OUTPUT), ["HomeWiFi", "guest network \U0001f4f6"])

    def test_reads_security_settings_and_password(self):
        profile = parse_profile("HomeWiFi", PROFILE_OUTPUT)
        self.assertEqual(profile.authentication, ("WPA3-Personal", "WPA2-Personal"))
        self.assertEqual(profile.ciphers, ("GCMP-256", "CCMP"))
        self.assertEqual((profile.connection_mode, profile.mac_randomization, profile.cost),
                         ("Connect automatically", "Disabled", "Unrestricted"))
        self.assertTrue(profile.has_password)
        self.assertEqual(profile.password, "s3cret:with:colons")

    def test_password_is_none_when_windows_hides_it(self):
        profile = parse_profile("HomeWiFi", PROFILE_OUTPUT.replace("    Key Content            : s3cret:with:colons\n", ""))
        self.assertTrue(profile.has_password)
        self.assertIsNone(profile.password)

    def test_refuses_profiles_that_are_not_saved(self):
        runner = ScriptedRunner({"show profiles": PROFILES_OUTPUT})
        with self.assertRaises(InvalidRequest):
            WifiInspector(runner).saved_profile("someone-else")
        self.assertEqual(len(runner.commands), 1, "must not query netsh for an unknown name")

    def test_decodes_utf8_and_falls_back_to_oem(self):
        self.assertEqual(decode_console_output("guest \U0001f4f6".encode("utf-8")), "guest \U0001f4f6")
        self.assertEqual(decode_console_output(b"caf\x82"), "café")  # cp437 / OEM 'é'


if __name__ == "__main__":
    unittest.main()

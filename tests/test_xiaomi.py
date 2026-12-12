import hashlib
import os
import threading
import unittest
from http.server import BaseHTTPRequestHandler, HTTPServer
from unittest import mock

from aether.router.xiaomi import (
    LoginChallenge, RouterHttp, RouterLoginFailed, RouterNotSupported, RouterSessionExpired, XiaomiRouter,
    hash_password, make_nonce, parse_login_page, parse_status,
)

LOGIN_PAGE = """
<script>
    var newEncryptMode = parseInt('1')
    var Encrypt = {
        key: 'a2ffa5c9be07488bbb04a3a47d3c5f6a',
        iv: '64175472480004614961023454661220',
        nonceCreat: function () {
            var type = 0;
            var deviceId = '00:00:5e:00:53:01';
"""

INIT_INFO = {"code": 0, "routername": "HomeWiFi", "model": "xiaomi.router.example", "hardware": "EX01",
             "romversion": "1.0.0", "newEncryptMode": 1}

STATUS = {
    "code": 0,
    "upTime": "86400.5",
    "cpu": {"load": 0.12},
    "mem": {"usage": "0.43"},
    "wan": {"downspeed": "250000", "upspeed": "40000", "download": "5000000000", "upload": "700000000"},
    "dev": [
        {"mac": "02:00:5E:00:53:03", "devname": "Sams-Phone", "online": "3600", "downspeed": "1000", "upspeed": "100",
         "download": "900000000", "upload": "10000000"},
        {"mac": "02:00:5E:00:53:04", "devname": "iPhone", "online": "120", "downspeed": "200000", "upspeed": "30000",
         "download": "50000000", "upload": "2000000"},
        {"devname": "no mac, ignored"},
    ],
}


class FakeRouterHttp:
    host = "192.168.31.1"

    def __init__(self, login_answer: dict, status_answer: dict = STATUS):
        self.login_answer = login_answer
        self.status_answer = status_answer
        self.posted: list[dict] = []

    def get_text(self, path):
        return LOGIN_PAGE

    def get_json(self, path):
        return INIT_INFO if "init_info" in path else self.status_answer

    def post_form(self, path, fields):
        self.posted.append(fields)
        return self.login_answer


def make_router(http) -> XiaomiRouter:
    return XiaomiRouter(http, clock=lambda: 1_794_000_000.9, random_part=lambda: 4321)


class HashingTest(unittest.TestCase):
    def test_reads_key_and_device_id_from_the_login_page(self):
        challenge = parse_login_page(LOGIN_PAGE, use_sha256=True)
        self.assertEqual(challenge, LoginChallenge("a2ffa5c9be07488bbb04a3a47d3c5f6a", "00:00:5e:00:53:01", True))

    def test_non_xiaomi_page_is_rejected(self):
        with self.assertRaises(RouterNotSupported):
            parse_login_page("<html>some other router</html>", use_sha256=True)

    def test_nonce_matches_the_web_page_format(self):
        self.assertEqual(make_nonce("00:00:5e:00:53:01", 1_794_000_000.9, 4321), "0_00:00:5e:00:53:01_1794000000_4321")

    def test_hash_is_double_sha256_with_key_then_nonce(self):
        challenge = LoginChallenge("k3y", "dev", use_sha256=True)
        inner = hashlib.sha256(b"secretk3y").hexdigest()
        self.assertEqual(hash_password("secret", challenge, "n0nce"), hashlib.sha256(("n0nce" + inner).encode()).hexdigest())

    def test_older_firmware_uses_sha1(self):
        challenge = LoginChallenge("k3y", "dev", use_sha256=False)
        self.assertEqual(len(hash_password("secret", challenge, "n0nce")), 40)


class StatusParsingTest(unittest.TestCase):
    def test_parses_numbers_sent_as_strings_and_sorts_busiest_first(self):
        status = parse_status(STATUS)
        self.assertEqual(status.uptime_seconds, 86400)
        self.assertEqual((status.cpu_load_percent, status.memory_percent), (12.0, 43.0))
        self.assertEqual(status.wan_download_bps, 250000)
        self.assertEqual([device.name for device in status.devices], ["iPhone", "Sams-Phone"])
        self.assertEqual(status.devices[1].mac, "02:00:5e:00:53:03")
        self.assertEqual(status.devices[1].downloaded_bytes, 900000000)

    def test_missing_sections_default_to_zero(self):
        status = parse_status({"code": 0})
        self.assertEqual((status.devices, status.wan_download_bps, status.cpu_load_percent), ([], 0.0, None))


    def test_numbers_json_cannot_carry_become_zero(self):
        status = parse_status({"upTime": "inf", "wan": {"downspeed": "nan"}})
        self.assertEqual((status.uptime_seconds, status.wan_download_bps), (0, 0.0))


class ScriptedServer:
    """A local web server that answers every GET with one fixed response and remembers what was asked."""

    def __init__(self, status: int = 200, body: bytes = b"{}", headers: dict[str, str] | None = None):
        requested = self.requested = []

        class Handler(BaseHTTPRequestHandler):
            def do_GET(self):
                requested.append(self.path)
                self.send_response(status)
                for name, value in (headers or {}).items():
                    self.send_header(name, value)
                self.end_headers()
                self.wfile.write(body)

            def log_message(self, format, *args):
                pass

        self._server = HTTPServer(("127.0.0.1", 0), Handler)
        self.host = f"127.0.0.1:{self._server.server_address[1]}"

    def __enter__(self):
        threading.Thread(target=self._server.serve_forever, daemon=True).start()
        return self

    def __exit__(self, *_):
        self._server.shutdown()
        self._server.server_close()


class RouterHttpTest(unittest.TestCase):
    """The gateway of a café or hotel network is a stranger: it must not steer Aether anywhere else."""

    def test_redirects_to_another_host_are_not_followed(self):
        with ScriptedServer() as victim, \
                ScriptedServer(status=302, headers={"Location": f"http://{victim.host}/private"}) as gateway:
            with self.assertRaises(RouterNotSupported):
                RouterHttp(gateway.host).get_text("/")
        self.assertEqual(victim.requested, [])

    def test_router_traffic_never_goes_through_a_proxy(self):
        with ScriptedServer() as proxy, ScriptedServer(body=b"hello") as gateway:
            with mock.patch.dict(os.environ, {"http_proxy": f"http://{proxy.host}", "no_proxy": ""}):
                self.assertEqual(RouterHttp(gateway.host).get_text("/"), "hello")
        self.assertEqual(proxy.requested, [])

    def test_json_that_is_not_an_object_is_not_a_xiaomi_router(self):
        with ScriptedServer(body=b"[1, 2]") as gateway, self.assertRaises(RouterNotSupported):
            RouterHttp(gateway.host).get_json("/")

    def test_broken_http_is_not_a_xiaomi_router(self):
        with ScriptedServer(body=b"short", headers={"Content-Length": "500"}) as gateway:
            with self.assertRaises(RouterNotSupported):
                RouterHttp(gateway.host).get_text("/a path with spaces")


class RouterSessionTest(unittest.TestCase):
    def test_login_sends_hashed_password_and_keeps_token(self):
        http = FakeRouterHttp({"code": 0, "token": "tok"})
        router = make_router(http)
        router.login("secret")
        [fields] = http.posted
        self.assertEqual(fields["username"], "admin")
        self.assertEqual(fields["nonce"], "0_00:00:5e:00:53:01_1794000000_4321")
        self.assertNotIn("secret", fields.values())
        self.assertTrue(router.connected)
        self.assertEqual(len(router.status().devices), 2)

    def test_wrong_password_is_reported_and_not_connected(self):
        router = make_router(FakeRouterHttp({"code": 401, "msg": "not auth"}))
        with self.assertRaises(RouterLoginFailed):
            router.login("wrong")
        self.assertFalse(router.connected)

    def test_expired_token_logs_out(self):
        router = make_router(FakeRouterHttp({"code": 0, "token": "tok"}, status_answer={"code": 401}))
        router.login("secret")
        with self.assertRaises(RouterSessionExpired):
            router.status()
        self.assertFalse(router.connected)

    def test_status_requires_login(self):
        with self.assertRaises(RouterSessionExpired):
            make_router(FakeRouterHttp({})).status()


if __name__ == "__main__":
    unittest.main()

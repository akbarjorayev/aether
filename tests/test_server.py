import base64
import hashlib
import http.client
import json
import socket
import tempfile
import threading
import unittest
from http.server import ThreadingHTTPServer
from pathlib import Path
from unittest import mock

from aether.errors import InvalidRequest
from aether.router.session import RouterSession
from aether.router.xiaomi import RouterInfo, RouterNotSupported
from aether.server.api import DashboardApi, Request
from aether.server.http import make_handler
from aether.server.security import SecurityHeaders, inline_script_hashes
from aether.server.static import StaticFiles, cache_control_for
from aether.system.network import NetworkInterface
from aether.system.ping import PingResult

WIFI = NetworkInterface(index=14, alias="Wi-Fi", description="", ip="192.168.31.20", prefix_length=24,
                        mac="00:00:5e:00:53:01", gateway="192.168.31.1", dns_servers=(), link_speed="")


class FixedInterfaces:
    def active_interfaces(self):
        return [WIFI]


class RecordingProbe:
    def __init__(self):
        self.pinged = []

    def ping(self, ip, count=1):
        self.pinged.append(ip)
        return PingResult(sent=count, times_ms=(3,) * count)


def make_api(probe=None):
    return DashboardApi(wifi=None, interfaces=FixedInterfaces(), scanner=None, probe=probe, speed=None,
                        speed_client=None, vendors=None, router=None, history=None)


class PingEndpointTest(unittest.TestCase):
    def test_pings_devices_on_our_network(self):
        probe = RecordingProbe()
        result = make_api(probe).ping("192.168.31.49")
        self.assertEqual(probe.pinged, ["192.168.31.49"])
        self.assertEqual(result["average_ms"], 3)

    def test_refuses_addresses_outside_our_networks_and_garbage(self):
        probe = RecordingProbe()
        for bad in ("8.8.8.8", "not-an-ip", "192.168.31.1; calc"):
            with self.subTest(bad=bad), self.assertRaises(InvalidRequest):
                make_api(probe).ping(bad)
        self.assertEqual(probe.pinged, [])


class RouterSessionTest(unittest.TestCase):
    def test_router_is_found_through_the_gateway(self):
        hosts = []

        def factory(host):
            hosts.append(host)
            raise AssertionError("stop after recording the host")

        with self.assertRaises(AssertionError):
            RouterSession(FixedInterfaces(), factory).login("pw")
        self.assertEqual(hosts, ["192.168.31.1"])

    def test_router_that_stops_answering_is_forgotten(self):
        routers = []

        class VanishingRouter:
            host, connected = "192.168.31.1", True

            def info(self):
                return RouterInfo(name="HomeWiFi", model="m", hardware="h", firmware="f", use_sha256=True)

            def status(self):
                raise RouterNotSupported("No Xiaomi router answered at 192.168.31.1")

        session = RouterSession(FixedInterfaces(), lambda host: routers.append(host) or VanishingRouter())
        self.assertEqual(session.state()["supported"], False)
        session.state()
        self.assertEqual(len(routers), 2, "a new router lookup happens after the old one vanished")

    def test_no_status_and_no_discovery_before_login(self):
        session = RouterSession(FixedInterfaces(), lambda host: self.fail("must not create a router"))
        self.assertIsNone(session.connected_status())


class RequestTest(unittest.TestCase):
    def test_require_reads_query_then_body_and_rejects_blanks(self):
        self.assertEqual(Request(query={"ip": "1.2.3.4"}).require("ip"), "1.2.3.4")
        self.assertEqual(Request(body={"password": "pw"}).require("password"), "pw")
        for request in (Request(), Request(body={"password": "  "}), Request(body={"password": 123})):
            with self.subTest(request=request), self.assertRaises(InvalidRequest):
                request.require("password")

    def test_secret_is_read_from_body_only(self):
        self.assertEqual(Request(body={"password": "pw"}).require_secret("password"), "pw")
        with self.assertRaises(InvalidRequest):
            Request(query={"password": "pw"}).require_secret("password")


class StaticFilesTest(unittest.TestCase):
    def setUp(self):
        self._dir = tempfile.TemporaryDirectory()
        root = Path(self._dir.name) / "web"
        (root / "js").mkdir(parents=True)
        (root / "index.html").write_text("<html>")
        (root / "js" / "app.js").write_text("")
        (Path(self._dir.name) / "secret.html").write_text("nope")
        self.files = StaticFiles(root)

    def tearDown(self):
        self._dir.cleanup()

    def test_serves_files_inside_the_web_root(self):
        self.assertEqual(self.files.find("/").name, "index.html")
        self.assertEqual(self.files.find("/js/app.js").name, "app.js")

    def test_blocks_path_traversal_and_unknown_types(self):
        self.assertIsNone(self.files.find("/../secret.html"))
        self.assertIsNone(self.files.find("/js/missing.js"))

    def test_network_shares_and_drives_are_refused_before_touching_the_disk(self):
        # Merely resolving \\host\share makes Windows log in to that host with the user's credentials.
        with mock.patch.object(Path, "resolve", side_effect=AssertionError("must not touch the path")):
            for path in ("/\\\\evil.example\\share\\x.js", "/C:/Windows/x.js", "/x\0.js"):
                with self.subTest(path=path):
                    self.assertIsNone(self.files.find(path))

    def test_page_paths_resolve_to_index_but_api_and_files_do_not(self):
        self.assertEqual(self.files.page("/devices").name, "index.html")
        self.assertEqual(self.files.page("/router/").name, "index.html")
        self.assertIsNone(self.files.page("/api/unknown"))
        self.assertIsNone(self.files.page("/js/missing.js"))


class CacheControlTest(unittest.TestCase):
    def test_hashed_assets_are_cached_and_everything_else_is_not(self):
        self.assertEqual(cache_control_for("/assets/index-C4TgXRLv.css"), "public, max-age=31536000, immutable")
        for path in ("/", "/index.html", "/devices", "/api/overview", "/robots.txt"):
            with self.subTest(path=path):
                self.assertEqual(cache_control_for(path), "no-store")


class SecurityHeadersTest(unittest.TestCase):
    def test_inline_script_hashes_match_the_script_bodies(self):
        expected = "'sha256-" + base64.b64encode(hashlib.sha256(b"var a=1").digest()).decode() + "'"
        html = '<script>var a=1</script><script type="module" src="/assets/app.js"></script>'
        self.assertEqual(inline_script_hashes(html), (expected,))


INLINE_SCRIPT = "var a=1"
SECURITY_HEADERS = ("Content-Security-Policy", "X-Frame-Options", "X-Content-Type-Options", "Referrer-Policy", "X-Robots-Tag")


class HandlerGuardsTest(unittest.TestCase):
    """Runs the real request handler on a random port with a tiny echo route and a tiny web root."""

    def setUp(self):
        routes = {("GET", "/api/echo"): lambda request: {"query": request.query},
                  ("POST", "/api/echo"): lambda request: {"body": request.body}}
        self._dir = tempfile.TemporaryDirectory()
        root = Path(self._dir.name)
        (root / "assets").mkdir()
        (root / "index.html").write_text(f"<html><script>{INLINE_SCRIPT}</script></html>")
        (root / "assets" / "app.js").write_text("")
        (root / "robots.txt").write_text("User-agent: *\nDisallow: /\n")
        headers = SecurityHeaders(inline_script_hashes((root / "index.html").read_text()))
        static = StaticFiles(root)
        self.server = ThreadingHTTPServer(("127.0.0.1", 0), make_handler(routes, static, frozenset(), headers))
        self.port = self.server.server_address[1]
        self.server.RequestHandlerClass = make_handler(routes, static, frozenset({f"127.0.0.1:{self.port}"}), headers)
        threading.Thread(target=self.server.serve_forever, daemon=True).start()

    def tearDown(self):
        self.server.shutdown()
        self.server.server_close()
        self._dir.cleanup()

    def _raw(self, method, path="/api/echo?x=1", body=None, headers=None):
        connection = http.client.HTTPConnection("127.0.0.1", self.port, timeout=5)
        connection.request(method, path, body=body, headers=headers or {})
        response = connection.getresponse()
        payload = response.read()
        connection.close()
        return response, payload

    def _call(self, method, body=None, headers=None):
        response, payload = self._raw(method, body=body, headers=headers)
        return response.status, json.loads(payload)

    def test_serves_requests_addressed_to_localhost(self):
        self.assertEqual(self._call("GET"), (200, {"query": {"x": "1"}}))

    def test_rejects_other_host_headers(self):
        status, _ = self._call("GET", headers={"Host": "evil.example:8765"})
        self.assertEqual(status, 403)

    def test_post_requires_json(self):
        status, _ = self._call("POST", body="password=x", headers={"Content-Type": "text/plain"})
        self.assertEqual(status, 400)
        status, payload = self._call("POST", body=json.dumps({"a": 1}), headers={"Content-Type": "application/json"})
        self.assertEqual((status, payload), (200, {"body": {"a": 1}}))

    def test_every_response_carries_security_headers(self):
        cases = [("GET", "/api/echo", {}), ("GET", "/", {}), ("GET", "/nope.js", {}),
                 ("GET", "/api/echo", {"Host": "evil.example"}), ("PUT", "/api/echo", {})]
        for method, path, headers in cases:
            with self.subTest(method=method, path=path, headers=headers):
                response, _ = self._raw(method, path, headers=headers)
                for name in SECURITY_HEADERS:
                    self.assertIsNotNone(response.getheader(name), name)
                csp = response.getheader("Content-Security-Policy")
                self.assertIn("frame-ancestors 'none'", csp)
                self.assertIn("connect-src 'self'", csp)
                self.assertEqual(response.getheader("X-Frame-Options"), "DENY")
                self.assertIn("noindex", response.getheader("X-Robots-Tag"))
                self.assertEqual(response.getheader("Referrer-Policy"), "no-referrer")
                self.assertEqual(response.getheader("Server"), "Aether")  # no Python version on show

    def test_csp_allows_the_inline_script_by_hash(self):
        response, _ = self._raw("GET", "/")
        self.assertIn(inline_script_hashes(f"<script>{INLINE_SCRIPT}</script>")[0], response.getheader("Content-Security-Policy"))

    def test_assets_are_cached_and_pages_and_api_are_not(self):
        self.assertIn("immutable", self._raw("GET", "/assets/app.js")[0].getheader("Cache-Control"))
        self.assertEqual(self._raw("GET", "/")[0].getheader("Cache-Control"), "no-store")
        self.assertEqual(self._raw("GET", "/api/echo")[0].getheader("Cache-Control"), "no-store")

    def test_page_paths_fall_back_to_index(self):
        response, body = self._raw("GET", "/devices")
        self.assertEqual(response.status, 200)
        self.assertIn(b"<html>", body)
        response, body = self._raw("GET", "/api/unknown")
        self.assertEqual((response.status, json.loads(body)["error"]), (404, "Not found"))
        self.assertEqual(self._raw("GET", "/assets/missing.js")[0].status, 404)

    def test_bad_content_length_is_rejected_without_hanging(self):
        for length in ("-1", "abc", "999999"):
            with self.subTest(length=length):
                connection = http.client.HTTPConnection("127.0.0.1", self.port, timeout=5)
                connection.putrequest("POST", "/api/echo")
                connection.putheader("Content-Type", "application/json")
                connection.putheader("Content-Length", length)
                connection.endheaders()
                self.assertEqual(connection.getresponse().status, 400)
                connection.close()
        self.assertEqual(self._call("GET")[0], 200)

    def _send_raw(self, payload: bytes) -> bytes:
        with socket.create_connection(("127.0.0.1", self.port), timeout=5) as connection:
            connection.sendall(payload)
            answer = b""
            while chunk := connection.recv(4096):
                answer += chunk
        return answer

    def test_other_websites_cannot_trigger_api_calls(self):
        for site in ("cross-site", "same-site"):  # same-site includes pages on other localhost ports
            with self.subTest(site=site):
                self.assertEqual(self._call("GET", headers={"Sec-Fetch-Site": site})[0], 403)
        for site in ("same-origin", "none"):
            with self.subTest(site=site):
                self.assertEqual(self._call("GET", headers={"Sec-Fetch-Site": site})[0], 200)

    def test_a_link_from_another_website_still_opens_the_page(self):
        self.assertEqual(self._raw("GET", "/devices", headers={"Sec-Fetch-Site": "cross-site"})[0].status, 200)

    def test_malformed_requests_get_an_answer_instead_of_a_crash(self):
        cases = {"no method": b"GARBAGE\r\n\r\n", "bad version": b"GET / HTTP/x\r\n\r\n",
                 "endless address": b"GET /" + b"a" * 70_000 + b" HTTP/1.1\r\n\r\n"}
        for name, payload in cases.items():
            with self.subTest(name):
                self.assertIn(b'"error"', self._send_raw(payload))

    def test_unparsable_address_gets_the_page_like_any_unknown_one(self):
        host = f"Host: 127.0.0.1:{self.port}\r\n\r\n".encode()
        self.assertIn(b" 200 ", self._send_raw(b"GET http://[ HTTP/1.1\r\n" + host))

    def test_unfinished_body_is_given_up_on(self):
        self.server.RequestHandlerClass.timeout = 0.2
        answer = self._send_raw(
            f"POST /api/echo HTTP/1.1\r\nHost: 127.0.0.1:{self.port}\r\n"
            "Content-Type: application/json\r\nContent-Length: 50\r\n\r\n{}".encode())
        self.assertIn(b" 400 ", answer)

    def test_other_methods_get_405_json(self):
        response, body = self._raw("PUT", "/api/echo")
        self.assertEqual(response.status, 405)
        self.assertIn("error", json.loads(body))

    def test_request_log_has_no_query_string(self):
        with self.assertLogs("aether", level="DEBUG") as logs:
            self._raw("GET", "/api/echo?secret=hunter2")
        self.assertTrue(logs.output)
        self.assertFalse(any("hunter2" in line for line in logs.output))

    def test_robots_txt_is_served_as_text(self):
        response, body = self._raw("GET", "/robots.txt")
        self.assertEqual(response.status, 200)
        self.assertTrue(response.getheader("Content-Type").startswith("text/plain"))
        self.assertIn(b"Disallow: /", body)


if __name__ == "__main__":
    unittest.main()

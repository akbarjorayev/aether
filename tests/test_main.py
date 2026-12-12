import contextlib
import io
import socket
import unittest
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from unittest import mock

from aether import __main__ as entry
from aether.server.http import LoopbackHTTPServer
from aether.server.security import LOCALHOST


class PortOwnershipTest(unittest.TestCase):
    """Windows lets SO_REUSEADDR sockets share a port silently: a second Aether must fail instead."""

    def assert_second_server_refused(self, first_server_class):
        first = first_server_class((LOCALHOST, 0), BaseHTTPRequestHandler)
        try:
            port = first.server_address[1]
            with self.assertRaises(OSError):
                LoopbackHTTPServer((LOCALHOST, port), BaseHTTPRequestHandler).server_close()
        finally:
            first.server_close()

    def test_second_aether_on_the_same_port_is_refused(self):
        self.assert_second_server_refused(LoopbackHTTPServer)

    def test_port_held_by_an_older_aether_is_refused(self):
        self.assert_second_server_refused(ThreadingHTTPServer)


class BusyPortTest(unittest.TestCase):
    def test_busy_port_exits_with_a_hint_instead_of_a_traceback(self):
        with socket.socket() as taken:
            taken.bind(("127.0.0.1", 0))
            taken.listen()
            port = taken.getsockname()[1]
            with mock.patch.object(entry, "build_api") as build_api, \
                    mock.patch.object(entry, "fetch_vendor_names"), \
                    mock.patch.object(entry, "UsageStore"), \
                    self.assertLogs("aether", level="ERROR") as logs, \
                    self.assertRaises(SystemExit) as exit_:
                build_api.return_value.routes.return_value = {}
                entry.main(["--port", str(port), "--no-browser"])
        self.assertNotEqual(exit_.exception.code, 0)
        message = "\n".join(logs.output)
        self.assertIn("already running", message)
        self.assertIn("--port", message)

    def test_impossible_port_is_a_usage_error(self):
        for port in ("0", "70000", "-1", "web"):
            with self.subTest(port=port), contextlib.redirect_stderr(io.StringIO()) as stderr, \
                    mock.patch.object(entry, "build_api", side_effect=AssertionError("must not start")), \
                    mock.patch.object(entry, "fetch_vendor_names"), mock.patch.object(entry, "UsageStore"), \
                    self.assertRaises(SystemExit):
                entry.main([f"--port={port}", "--no-browser"])
            self.assertIn("between 1 and 65535", stderr.getvalue())


if __name__ == "__main__":
    unittest.main()

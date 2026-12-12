"""Serves the dashboard and its JSON API on localhost only."""
import json
import logging
import socket
from http import HTTPStatus
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import parse_qs

from ..errors import InvalidRequest, ToolError
from .api import DashboardApi, Endpoint, Request
from .security import JSON_TYPE, LOCALHOST, RequestSecurityGuard, SecurityHeaders, allowed_hosts
from .static import API_PREFIX, CONTENT_TYPES, NO_STORE, StaticFiles, cache_control_for

# How long a client may stay silent while sending its request. Without it, an unfinished request holds a thread forever.
REQUEST_TIMEOUT_SECONDS = 15
log = logging.getLogger("aether")

Routes = dict[tuple[str, str], Endpoint]


class ResponseSender:
    """Writes every response the same way: security headers, cache policy, exact length."""

    def __init__(self, headers: SecurityHeaders):
        self._headers = headers

    def send_bytes(self, handler: BaseHTTPRequestHandler, status: HTTPStatus, body: bytes, content_type: str,
                   cache_control: str = NO_STORE) -> None:
        handler.send_response(status)
        handler.send_header("Content-Type", content_type)
        handler.send_header("Cache-Control", cache_control)
        handler.send_header("Content-Length", str(len(body)))
        for name, value in self._headers.items():
            handler.send_header(name, value)
        try:
            handler.end_headers()
            handler.wfile.write(body)
        except (ConnectionError, TimeoutError):
            log.debug("The browser went away before the answer was sent")  # tab closed or reloaded; nobody to tell

    def send_json(self, handler: BaseHTTPRequestHandler, status: HTTPStatus, body: dict) -> None:
        self.send_bytes(handler, status, json.dumps(body).encode("utf-8"), JSON_TYPE)


class LoopbackHTTPServer(ThreadingHTTPServer):
    """A threading HTTP server that refuses to share its port with anyone.

    On Windows, SO_REUSEADDR (which http.server turns on) lets a second server bind a port that is already
    listening: both start, and Windows hands each request to either one. SO_EXCLUSIVEADDRUSE makes the bind
    fail instead, so a second Aether stops with a clear message. Elsewhere SO_REUSEADDR only skips TIME_WAIT
    on restart, which is what we want.
    """

    _EXCLUSIVE = getattr(socket, "SO_EXCLUSIVEADDRUSE", None)
    allow_reuse_address = _EXCLUSIVE is None

    def server_bind(self) -> None:
        if self._EXCLUSIVE is not None:
            self.socket.setsockopt(socket.SOL_SOCKET, self._EXCLUSIVE, 1)
        super().server_bind()


class DashboardServer:
    """HTTP server hosting the dashboard UI and JSON API on the loopback address."""

    def __init__(self, api: DashboardApi, static: StaticFiles, port: int, headers: SecurityHeaders):
        handler = make_handler(api.routes(), static, allowed_hosts(port), headers)
        self._http = LoopbackHTTPServer((LOCALHOST, port), handler)

    @property
    def url(self) -> str:
        host, port = self._http.server_address[:2]
        return f"http://{host}:{port}/"

    def serve_forever(self) -> None:
        try:
            self._http.serve_forever()
        finally:
            self._http.server_close()


def make_handler(routes: Routes, static: StaticFiles, hosts: frozenset[str], headers: SecurityHeaders) -> type[BaseHTTPRequestHandler]:
    sender = ResponseSender(headers)

    class Handler(BaseHTTPRequestHandler):
        timeout = REQUEST_TIMEOUT_SECONDS
        # http.server sets these only once a request line parses, but errors before that are answered and logged too.
        command = path = ""

        def version_string(self) -> str:
            # The default "BaseHTTP/0.6 Python/3.x.y" advertises exact versions to anything that connects.
            return "Aether"

        def do_GET(self) -> None:
            self._dispatch("GET")

        def do_POST(self) -> None:
            self._dispatch("POST")

        def _refuse_method(self) -> None:
            if self._host_allowed():
                sender.send_json(self, HTTPStatus.METHOD_NOT_ALLOWED, {"error": f"{self.command} is not supported"})

        do_PUT = do_DELETE = do_PATCH = do_HEAD = do_OPTIONS = do_TRACE = do_CONNECT = _refuse_method

        def _host_allowed(self) -> bool:
            if RequestSecurityGuard.is_host_allowed(self.headers.get("Host"), hosts):
                return True
            sender.send_json(self, HTTPStatus.FORBIDDEN, {"error": "Aether only answers to localhost"})
            return False

        def _dispatch(self, method: str) -> None:
            if not self._host_allowed():
                return
            path, _, query = self.path.partition("?")
            if path.startswith(API_PREFIX) and RequestSecurityGuard.is_from_another_site(self.headers):
                sender.send_json(self, HTTPStatus.FORBIDDEN, {"error": "Aether's data is only for its own page"})
                return
            endpoint = routes.get((method, path))
            if endpoint:
                self._send_api(endpoint, method, query)
            elif method == "GET" and (file := static.find(path) or static.page(path)):
                sender.send_bytes(self, HTTPStatus.OK, file.read_bytes(), CONTENT_TYPES[file.suffix], cache_control_for(path))
            else:
                sender.send_json(self, HTTPStatus.NOT_FOUND, {"error": "Not found"})

        def _send_api(self, endpoint: Endpoint, method: str, query_string: str) -> None:
            try:
                query = {key: values[0] for key, values in parse_qs(query_string).items()}
                body = RequestSecurityGuard.read_json_body(self.rfile, self.headers) if method == "POST" else {}
                sender.send_json(self, HTTPStatus.OK, endpoint(Request(query=query, body=body)))
            except InvalidRequest as error:
                self.close_connection = True  # an unread or rejected body must not be parsed as the next request
                sender.send_json(self, HTTPStatus.BAD_REQUEST, {"error": str(error)})
            except ToolError as error:
                sender.send_json(self, HTTPStatus.SERVICE_UNAVAILABLE, {"error": str(error)})
            except Exception:
                log.exception("Unexpected failure in %s %s", method, self.path.partition("?")[0])
                sender.send_json(self, HTTPStatus.INTERNAL_SERVER_ERROR, {"error": "Unexpected error, see the console."})

        def send_error(self, code: int, message: str | None = None, explain: str | None = None) -> None:
            # Malformed request lines end up here; answer in JSON with the same headers as everything else.
            self.close_connection = True
            sender.send_json(self, HTTPStatus(code), {"error": message or HTTPStatus(code).phrase})

        def log_message(self, format: str, *args) -> None:
            # Never the full request line: query strings can carry device names, IPs or profile names.
            log.debug("%s %s -> %s", self.command, self.path.partition("?")[0], args[1] if len(args) > 1 else "")

    return Handler

"""Who may talk to Aether, what a request body may look like, and the headers that lock the page down."""
import base64
import hashlib
import json
import re
from typing import Any, BinaryIO

from ..errors import InvalidRequest

LOCALHOST = "127.0.0.1"
MAX_BODY_BYTES = 16_384
JSON_TYPE = "application/json"
INLINE_SCRIPT = re.compile(r"<script>(.*?)</script>", re.DOTALL)
WHOLE_NUMBER = re.compile(r"[0-9]{1,20}")
# What browsers put in Sec-Fetch-Site for requests made by someone else's page. "same-site" is another port on
# localhost: a different program, so just as foreign.
FOREIGN_SITES = frozenset({"cross-site", "same-site"})

# Aether shows Wi-Fi passwords and who is on your network. It must never be indexed, framed, or allowed to
# send anything to a third party, even though it only listens on 127.0.0.1.
ROBOTS_POLICY = "noindex, nofollow, noarchive, nosnippet, noimageindex"
PERMISSIONS_POLICY = "camera=(), microphone=(), geolocation=(), usb=(), payment=(), interest-cohort=()"


def allowed_hosts(port: int) -> frozenset[str]:
    """Only requests addressed to localhost are served. This blocks DNS-rebinding pages from reading the API."""
    return frozenset({f"{LOCALHOST}:{port}", f"localhost:{port}"})


def inline_script_hashes(html: str) -> tuple[str, ...]:
    """CSP source expressions for the page's inline scripts, so they run without allowing any other inline code."""
    return tuple(
        "'sha256-" + base64.b64encode(hashlib.sha256(body.encode("utf-8")).digest()).decode("ascii") + "'"
        for body in INLINE_SCRIPT.findall(html)
    )


class SecurityHeaders:
    """The response headers every answer carries, whatever its status or content."""

    def __init__(self, script_hashes: tuple[str, ...]):
        script_sources = " ".join(("'self'", *script_hashes))
        # Inline styles stay allowed: the chart library and the UI kit position elements with style attributes.
        policy = (
            f"default-src 'self'; script-src {script_sources}; style-src 'self' 'unsafe-inline'; "
            "img-src 'self' data:; font-src 'self'; connect-src 'self'; frame-ancestors 'none'; "
            "base-uri 'none'; form-action 'self'; object-src 'none'"
        )
        self._items = (
            ("Content-Security-Policy", policy),
            ("X-Frame-Options", "DENY"),
            ("X-Content-Type-Options", "nosniff"),
            ("Referrer-Policy", "no-referrer"),
            ("X-Robots-Tag", ROBOTS_POLICY),
            ("Cross-Origin-Opener-Policy", "same-origin"),
            ("Cross-Origin-Resource-Policy", "same-origin"),
            ("Permissions-Policy", PERMISSIONS_POLICY),
        )

    def items(self) -> tuple[tuple[str, str], ...]:
        return self._items


class RequestSecurityGuard:
    """Checks the Host header and reads a POST body only when it is small, declared and JSON."""

    @staticmethod
    def is_host_allowed(host: str | None, hosts: frozenset[str]) -> bool:
        return host in hosts

    @staticmethod
    def is_from_another_site(headers: Any) -> bool:
        """Other sites can't read our answers, but without this check they could still start scans and commands."""
        return headers.get("Sec-Fetch-Site") in FOREIGN_SITES

    @staticmethod
    def read_json_body(rfile: BinaryIO, headers: Any) -> dict:
        # Requiring JSON forces browsers into a CORS preflight, which we never approve: other sites can't POST here.
        if not (headers.get("Content-Type") or "").startswith(JSON_TYPE):
            raise InvalidRequest("POST bodies must be JSON")
        length = _declared_length(headers.get("Content-Length"))
        try:
            body = json.loads(rfile.read(length) or b"{}")
        except TimeoutError as error:
            raise InvalidRequest("Request body didn't arrive in time") from error
        except ValueError as error:  # malformed JSON, or bytes that aren't text
            raise InvalidRequest("Request body isn't valid JSON") from error
        if not isinstance(body, dict):
            raise InvalidRequest("Request body must be a JSON object")
        return body


def _declared_length(value: str | None) -> int:
    # A negative length would make read() wait for the client to close the connection, tying up a thread.
    if value is None or value == "":
        return 0
    if not WHOLE_NUMBER.fullmatch(value):
        raise InvalidRequest("Content-Length must be a whole number")
    length = int(value)
    if length > MAX_BODY_BYTES:
        raise InvalidRequest("Request body too large")
    return length

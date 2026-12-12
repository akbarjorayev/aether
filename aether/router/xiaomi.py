"""Read-only client for the local web API of Xiaomi / Redmi routers (MiWiFi), used for per-device traffic.

It logs in exactly like the router's own web page: the password is hashed with the page's key and a one-time
nonce, so neither Aether nor the network ever carries it in plain text. Only the session token is kept, in memory.
"""
import hashlib
import http.client
import json
import math
import random
import re
import threading
import time
import urllib.parse
import urllib.request
from dataclasses import dataclass
from typing import Any, Callable

from ..errors import InvalidRequest, ToolError
from ..protocols import RouterClientProtocol

LOGIN_PAGE_PATH = "/cgi-bin/luci/web"
INIT_INFO_PATH = "/cgi-bin/luci/api/xqsystem/init_info"
LOGIN_PATH = "/cgi-bin/luci/api/xqsystem/login"
STATUS_PATH = "/cgi-bin/luci/;stok={token}/api/misystem/status"
ADMIN_USER = "admin"
WEB_LOGIN_TYPE = "2"  # the value the router's own login page sends
NONCE_KIND = 0
NONCE_RANDOM_LIMIT = 10_000
SUCCESS = 0
TIMEOUT_SECONDS = 6
MAX_RESPONSE_BYTES = 2_000_000
KEY_PATTERN = re.compile(r"key\s*:\s*'([0-9a-f]+)'")
DEVICE_ID_PATTERN = re.compile(r"deviceId\s*=\s*'([^']+)'")


class RouterNotSupported(ToolError):
    """The gateway isn't a Xiaomi router we can talk to."""


class RouterLoginFailed(InvalidRequest):
    """Router rejected the supplied password."""


class RouterSessionExpired(ToolError):
    """Router session token has expired or is invalid."""


@dataclass(frozen=True)
class LoginChallenge:
    key: str
    device_id: str
    use_sha256: bool


@dataclass(frozen=True)
class RouterInfo:
    name: str | None
    model: str | None
    hardware: str | None
    firmware: str | None
    use_sha256: bool


@dataclass(frozen=True)
class DeviceUsage:
    mac: str
    name: str | None
    online_seconds: int
    download_bps: float  # bytes per second right now
    upload_bps: float
    downloaded_bytes: float  # since it connected
    uploaded_bytes: float


@dataclass(frozen=True)
class RouterStatus:
    uptime_seconds: int
    cpu_load_percent: float | None
    memory_percent: float | None
    wan_download_bps: float
    wan_upload_bps: float
    wan_downloaded_bytes: float
    wan_uploaded_bytes: float
    devices: list[DeviceUsage]


def parse_login_page(html: str, use_sha256: bool) -> LoginChallenge:
    key = KEY_PATTERN.search(html)
    device_id = DEVICE_ID_PATTERN.search(html)
    if not key or not device_id:
        raise RouterNotSupported("The router's login page doesn't look like a Xiaomi router")
    return LoginChallenge(key=key.group(1), device_id=device_id.group(1), use_sha256=use_sha256)


def make_nonce(device_id: str, now: float, random_part: int) -> str:
    return f"{NONCE_KIND}_{device_id}_{int(now)}_{random_part}"


def hash_password(password: str, challenge: LoginChallenge, nonce: str) -> str:
    """Mirrors Encrypt.oldPwd() in the router's web page: H(nonce + H(password + key))."""
    digest = hashlib.sha256 if challenge.use_sha256 else hashlib.sha1
    inner = digest((password + challenge.key).encode("utf-8")).hexdigest()
    return digest((nonce + inner).encode("utf-8")).hexdigest()


def _number(value: Any) -> float:
    try:
        number = float(value)
    except (TypeError, ValueError):
        return 0.0
    return number if math.isfinite(number) else 0.0  # JSON has no NaN or infinity; the browser would reject them


def _percent(value: Any) -> float | None:
    """The router reports loads either as a 0..1 fraction or as a percentage."""
    if value is None:
        return None
    number = _number(value)
    return round(number * 100 if number <= 1 else number, 1)


def parse_info(raw: dict) -> RouterInfo:
    return RouterInfo(
        name=raw.get("routername"),
        model=raw.get("model"),
        hardware=raw.get("hardware"),
        firmware=raw.get("romversion"),
        use_sha256=_number(raw.get("newEncryptMode")) == 1,
    )


def parse_status(raw: dict) -> RouterStatus:
    wan = raw.get("wan") or {}
    devices = [
        DeviceUsage(
            mac=str(entry.get("mac", "")).lower(),
            name=entry.get("devname") or None,
            online_seconds=int(_number(entry.get("online"))),
            download_bps=_number(entry.get("downspeed")),
            upload_bps=_number(entry.get("upspeed")),
            downloaded_bytes=_number(entry.get("download")),
            uploaded_bytes=_number(entry.get("upload")),
        )
        for entry in raw.get("dev") or []
        if entry.get("mac")
    ]
    return RouterStatus(
        uptime_seconds=int(_number(raw.get("upTime"))),
        cpu_load_percent=_percent((raw.get("cpu") or {}).get("load")),
        memory_percent=_percent((raw.get("mem") or {}).get("usage")),
        wan_download_bps=_number(wan.get("downspeed")),
        wan_upload_bps=_number(wan.get("upspeed")),
        wan_downloaded_bytes=_number(wan.get("download")),
        wan_uploaded_bytes=_number(wan.get("upload")),
        devices=sorted(devices, key=lambda d: (-d.download_bps - d.upload_bps, -d.downloaded_bytes)),
    )


class _SameHostRedirects(urllib.request.HTTPRedirectHandler):
    """The gateway of a public network is a stranger: it must not send Aether to other hosts or to this PC."""

    def redirect_request(self, req, fp, code, msg, headers, newurl):
        target = urllib.parse.urlsplit(newurl)
        if (target.scheme, target.netloc) != ("http", req.host):
            return None  # urllib then reports the redirect itself as the error
        return super().redirect_request(req, fp, code, msg, headers, newurl)


class RouterHttp:
    """The only place that talks HTTP to the router."""

    def __init__(self, host: str, timeout_seconds: float = TIMEOUT_SECONDS):
        self.host = host
        self._timeout_seconds = timeout_seconds
        # No proxies: the router is on this network, and its session token must not pass through anyone else.
        self._opener = urllib.request.build_opener(urllib.request.ProxyHandler({}), _SameHostRedirects())

    def get_text(self, path: str) -> str:
        return self._send(urllib.request.Request(self._url(path)))

    def get_json(self, path: str) -> dict:
        return self._json(self.get_text(path))

    def post_form(self, path: str, fields: dict[str, str]) -> dict:
        body = urllib.parse.urlencode(fields).encode("ascii")
        request = urllib.request.Request(self._url(path), data=body, headers={"Content-Type": "application/x-www-form-urlencoded"})
        return self._json(self._send(request))

    def _url(self, path: str) -> str:
        return f"http://{self.host}{path}"

    def _send(self, request: urllib.request.Request) -> str:
        request.add_header("User-Agent", "Aether")
        try:
            with self._opener.open(request, timeout=self._timeout_seconds) as response:
                return response.read(MAX_RESPONSE_BYTES).decode("utf-8", errors="replace")
        except (OSError, http.client.HTTPException) as error:
            # Typical on phone hotspots and non-Xiaomi routers: nothing answers like a Xiaomi web interface.
            raise RouterNotSupported(f"No Xiaomi router answered at {self.host}") from error

    @staticmethod
    def _json(text: str) -> dict:
        try:
            answer = json.loads(text)
        except json.JSONDecodeError as error:
            raise RouterNotSupported("The router answered with something that isn't JSON") from error
        if not isinstance(answer, dict):
            raise RouterNotSupported("The router didn't answer like a Xiaomi router")
        return answer


class XiaomiRouter(RouterClientProtocol):
    """Client for Xiaomi / Redmi router administration interface."""

    def __init__(
        self,
        http: RouterHttp,
        clock: Callable[[], float] = time.time,
        random_part: Callable[[], int] = lambda: random.randrange(NONCE_RANDOM_LIMIT),
    ):
        self._http = http
        self._clock = clock
        self._random_part = random_part
        self._lock = threading.Lock()
        self._token: str | None = None
        self._info: RouterInfo | None = None

    @property
    def host(self) -> str:
        return self._http.host

    @property
    def connected(self) -> bool:
        with self._lock:
            return self._token is not None

    def info(self) -> RouterInfo:
        if self._info is None:
            raw = self._http.get_json(INIT_INFO_PATH)
            if raw.get("code") != SUCCESS or "romversion" not in raw:
                raise RouterNotSupported("The router didn't answer like a Xiaomi router")
            self._info = parse_info(raw)
        return self._info

    def login(self, password: str) -> None:
        if not password:
            raise RouterLoginFailed("Enter the router's admin password")
        challenge = parse_login_page(self._http.get_text(LOGIN_PAGE_PATH), self.info().use_sha256)
        nonce = make_nonce(challenge.device_id, self._clock(), self._random_part())
        answer = self._http.post_form(
            LOGIN_PATH,
            {
                "username": ADMIN_USER,
                "password": hash_password(password, challenge, nonce),
                "logtype": WEB_LOGIN_TYPE,
                "nonce": nonce,
            },
        )
        if answer.get("code") != SUCCESS or not answer.get("token"):
            raise RouterLoginFailed("The router rejected that password")
        with self._lock:
            self._token = answer["token"]

    def logout(self) -> None:
        with self._lock:
            self._token = None

    def status(self) -> RouterStatus:
        with self._lock:
            token = self._token
        if token is None:
            raise RouterSessionExpired("Not logged in to the router")
        raw = self._http.get_json(STATUS_PATH.format(token=token))
        if raw.get("code") != SUCCESS:
            self.logout()
            raise RouterSessionExpired("The router session ended; log in again")
        return parse_status(raw)

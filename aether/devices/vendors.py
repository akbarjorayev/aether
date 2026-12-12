"""Turns a MAC address into a manufacturer name using Wireshark's copy of the IEEE OUI registry."""
import re
import urllib.request
from pathlib import Path

from ..protocols import VendorLookupProtocol
from .mac import mac_prefix

VENDOR_LIST_URL = "https://www.wireshark.org/download/automated/data/manuf"
DOWNLOAD_TIMEOUT_SECONDS = 60
OUI_PREFIX = re.compile(r"^[0-9A-Fa-f]{2}:[0-9A-Fa-f]{2}:[0-9A-Fa-f]{2}$")


def parse_vendor_list(text: str) -> dict[str, str]:
    """Reads lines like `04:67:61<TAB>XiaomiMobile<TAB>Beijing Xiaomi Mobile Software Co., Ltd`."""
    vendors = {}
    for line in text.splitlines():
        columns = [column.strip() for column in line.split("\t") if column.strip()]
        if len(columns) >= 2 and OUI_PREFIX.match(columns[0]):
            vendors[mac_prefix(columns[0])] = columns[-1]
    return vendors


class VendorDirectory(VendorLookupProtocol):
    """Local cache and lookup service for MAC address hardware vendors."""

    def __init__(self, cache_path: Path):
        self._cache_path = cache_path
        self._vendors = self._load()

    @property
    def is_ready(self) -> bool:
        return bool(self._vendors)

    def lookup(self, mac: str) -> str | None:
        return self._vendors.get(mac_prefix(mac))

    def download_if_missing(self) -> None:
        if self.is_ready:
            return
        request = urllib.request.Request(VENDOR_LIST_URL, headers={"User-Agent": "Aether"})
        with urllib.request.urlopen(request, timeout=DOWNLOAD_TIMEOUT_SECONDS) as response:
            text = response.read().decode("utf-8", errors="replace")
        vendors = parse_vendor_list(text)
        if not vendors:
            raise ValueError("Downloaded vendor list contained no entries")
        self._cache_path.parent.mkdir(parents=True, exist_ok=True)
        self._cache_path.write_text(text, encoding="utf-8")
        self._vendors = vendors

    def _load(self) -> dict[str, str]:
        if not self._cache_path.exists():
            return {}
        return parse_vendor_list(self._cache_path.read_text(encoding="utf-8"))

"""MAC address parsing, normalization, and classification utilities (DRY)."""
from __future__ import annotations

import re

_HEX_CLEAN = re.compile(r"[^0-9A-Fa-f]")


def normalize_mac(mac: str) -> str:
    """Standardizes a MAC address to lowercase colon-separated format."""
    return mac.replace("-", ":").lower()


def mac_prefix(mac: str) -> str:
    """Extracts the uppercase 6-character hex OUI prefix from a MAC address."""
    return _HEX_CLEAN.sub("", mac)[:6].upper()


def is_private_mac(mac: str) -> bool:
    """Checks if the MAC address has the 'locally administered' bit set (randomized MAC)."""
    prefix = mac_prefix(mac)
    return len(prefix) == 6 and bool(int(prefix[:2], 16) & 0b10)


def is_real_device_mac(mac: str) -> bool:
    """Checks if a MAC is a valid, non-broadcast, non-multicast unicast address."""
    digits = mac.replace(":", "").replace("-", "")
    if len(digits) != 12 or set(digits.lower()) in ({"0"}, {"f"}):
        return False
    # Check the multicast bit (least significant bit of the first octet)
    return not int(digits[:2], 16) & 0b1

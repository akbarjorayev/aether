"""Guesses whether the network we joined is a phone's mobile hotspot."""

IPHONE_HOTSPOT_GATEWAY = "172.20.10.1"
LEGACY_ANDROID_HOTSPOT_GATEWAY = "192.168.43.1"
PHONE_NAME_WORDS = (
    "iphone", "android", "galaxy", "redmi", "poco", "pixel", "xiaomi", "huawei",
    "honor", "oneplus", "oppo", "vivo", "realme", "motorola", "nokia", "tecno", "infinix",
)


def phone_hotspot_hint(ssid: str | None, gateway: str | None) -> str | None:
    if gateway == IPHONE_HOTSPOT_GATEWAY:
        return "iPhone Personal Hotspot (gateway 172.20.10.1)"
    if gateway == LEGACY_ANDROID_HOTSPOT_GATEWAY:
        return "Android hotspot (gateway 192.168.43.1)"
    lowered = (ssid or "").lower()
    word = next((word for word in PHONE_NAME_WORDS if word in lowered), None)
    return f"Probably a phone hotspot (network name mentions '{word}')" if word else None

"""Starts Aether: `python -m aether [--port 8765] [--no-browser]`."""
import argparse
import logging
import threading
import webbrowser
from pathlib import Path

from .devices.scanner import DeviceScanner, HostnameResolver
from .devices.vendors import VendorDirectory
from .protocols import UsageStoreProtocol, VendorLookupProtocol
from .router.session import RouterSession
from .router.usage_history import UsageHistory, UsageStore
from .router.xiaomi import RouterHttp, XiaomiRouter
from .server.api import DashboardApi
from .server.http import DashboardServer
from .server.security import SecurityHeaders, inline_script_hashes
from .server.static import INDEX_FILE, StaticFiles
from .speedtest import CloudflareSpeedClient, SpeedTest
from .system.network import InterfaceInspector
from .system.ping import LatencyProbe
from .system.shell import CommandRunner
from .system.wifi import WifiInspector

PACKAGE_DIR = Path(__file__).parent
WEB_ROOT = PACKAGE_DIR / "web"
DATA_DIR = PACKAGE_DIR.parent / "data"
VENDOR_CACHE_PATH = DATA_DIR / "oui.txt"
USAGE_DB_PATH = DATA_DIR / "usage.sqlite3"
DEFAULT_PORT = 8765
HIGHEST_PORT = 65535
PORT_BUSY_MESSAGE = (
    "Port {port} is already in use. Is Aether already running? Close it, or start this one on another port, "
    "for example: python -m aether --port {suggestion}"
)
log = logging.getLogger("aether")


def fetch_vendor_names(vendors: VendorLookupProtocol) -> None:
    """Fetches MAC vendor registry in background so device manufacturers can be resolved."""
    try:
        vendors.download_if_missing()
    except Exception as error:  # the dashboard still works, just without manufacturer names
        log.warning("Could not download the MAC vendor list (%s). Device makers will show as unknown.", error)


def build_api(vendors: VendorLookupProtocol, history_store: UsageStoreProtocol) -> DashboardApi:
    """Composition root: constructs dependencies adhering to DIP and wires up the DashboardApi."""
    runner = CommandRunner()
    probe = LatencyProbe(runner)
    speed_client = CloudflareSpeedClient()
    interfaces = InterfaceInspector(runner)
    router = RouterSession(interfaces, lambda host: XiaomiRouter(RouterHttp(host)))
    history = UsageHistory(history_store, router.connected_status)
    history.start()
    return DashboardApi(
        wifi=WifiInspector(runner),
        interfaces=interfaces,
        scanner=DeviceScanner(runner, vendors, HostnameResolver(), probe),
        probe=probe,
        speed=SpeedTest(speed_client),
        speed_client=speed_client,
        vendors=vendors,
        router=router,
        history=history,
    )


def security_headers(web_root: Path) -> SecurityHeaders:
    """Allows exactly the inline scripts of the page being served, read from the build output at startup."""
    index = web_root / INDEX_FILE
    html = index.read_text(encoding="utf-8") if index.is_file() else ""
    return SecurityHeaders(inline_script_hashes(html))


def port_number(text: str) -> int:
    if not text.isdecimal() or not 1 <= int(text) <= HIGHEST_PORT:
        raise argparse.ArgumentTypeError(f"must be a number between 1 and {HIGHEST_PORT}")
    return int(text)


def main(argv: list[str] | None = None) -> None:
    parser = argparse.ArgumentParser(prog="aether", description="See your Wi-Fi and who is on it.")
    parser.add_argument("--port", type=port_number, default=DEFAULT_PORT)
    parser.add_argument("--no-browser", action="store_true", help="don't open the dashboard automatically")
    options = parser.parse_args(argv)
    logging.basicConfig(level=logging.INFO, format="%(message)s")

    vendors = VendorDirectory(VENDOR_CACHE_PATH)
    threading.Thread(target=fetch_vendor_names, args=(vendors,), daemon=True).start()
    api = build_api(vendors, UsageStore(USAGE_DB_PATH))
    try:
        server = DashboardServer(api, StaticFiles(WEB_ROOT), options.port, security_headers(WEB_ROOT))
    except OSError:
        log.error(PORT_BUSY_MESSAGE.format(port=options.port, suggestion=options.port + 1))
        raise SystemExit(1)

    log.info("Aether is live at %s  (Ctrl+C to stop)", server.url)
    if not options.no_browser:
        webbrowser.open(server.url)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        log.info("Bye.")


if __name__ == "__main__":
    main()

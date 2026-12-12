"""Finds the router behind the default gateway and holds Aether's (in-memory) login to it."""
import threading
from dataclasses import asdict
from typing import Any, Callable

from ..protocols import InterfaceProviderProtocol, RouterClientProtocol, RouterSessionProtocol
from .xiaomi import RouterNotSupported, RouterSessionExpired, RouterStatus

RouterFactory = Callable[[str], RouterClientProtocol]


class RouterSession(RouterSessionProtocol):
    """Coordinates router discovery through active gateway and maintains an in-memory authenticated session."""

    def __init__(self, interfaces: InterfaceProviderProtocol, factory: RouterFactory):
        self._interfaces = interfaces
        self._factory = factory
        self._router: RouterClientProtocol | None = None
        self._lock = threading.Lock()

    def state(self) -> dict[str, Any]:
        try:
            router = self._current()
            info = router.info()
        except RouterNotSupported as error:
            self._forget()
            return {"supported": False, "reason": str(error), "connected": False}
        state: dict[str, Any] = {
            "supported": True,
            "host": router.host,
            "info": asdict(info),
            "connected": router.connected,
            "status": None,
        }
        if router.connected:
            try:
                state["status"] = asdict(router.status())
            except RouterSessionExpired:
                state["connected"] = False
            except RouterNotSupported as error:  # e.g. we switched to another network; rediscover next time
                self._forget()
                return {"supported": False, "reason": str(error), "connected": False}
        return state

    def login(self, password: str) -> dict[str, Any]:
        self._current().login(password)
        return self.state()

    def logout(self) -> dict[str, Any]:
        with self._lock:
            router = self._router
        if router:
            router.logout()
        return self.state()

    def connected_status(self) -> RouterStatus | None:
        """Live status if we're logged in, otherwise None. Never triggers router discovery."""
        with self._lock:
            router = self._router
        if router is None or not router.connected:
            return None
        try:
            return router.status()
        except RouterSessionExpired:
            return None

    def _current(self) -> RouterClientProtocol:
        # Cached: the UI polls every couple of seconds and looking up the gateway costs a PowerShell call.
        with self._lock:
            if self._router is None:
                gateway = next((i.gateway for i in self._interfaces.active_interfaces() if i.gateway), None)
                if gateway is None:
                    raise RouterNotSupported("No router found on this network")
                self._router = self._factory(gateway)
            return self._router

    def _forget(self) -> None:
        with self._lock:
            self._router = None

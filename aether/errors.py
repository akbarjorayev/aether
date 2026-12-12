"""Errors the HTTP layer knows how to report to the browser."""


class ToolError(RuntimeError):
    """A system tool or remote service could not give us the information we asked for."""


class InvalidRequest(ValueError):
    """The caller asked for something we refuse to look up (unknown profile, address outside our networks...)."""

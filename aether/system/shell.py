"""The single boundary between Aether and the Windows command line."""
import json
import os
import subprocess
from pathlib import Path
from typing import Any

from ..errors import ToolError
from ..protocols import CommandExecutorProtocol

SYSTEM32 = Path(os.environ.get("SystemRoot", r"C:\Windows")) / "System32"
# The only programs Aether runs. Full paths, because Windows looks for a bare name in the current folder first,
# where a downloaded "netsh.exe" could be waiting.
TOOL_PATHS = {
    "netsh": SYSTEM32 / "netsh.exe",
    "ping": SYSTEM32 / "ping.exe",
    "powershell": SYSTEM32 / "WindowsPowerShell" / "v1.0" / "powershell.exe",
}
DEFAULT_TIMEOUT_SECONDS = 25
POWERSHELL_PRELUDE = "$ErrorActionPreference='Stop';[Console]::OutputEncoding=[Text.Encoding]::UTF8;"


class CommandError(ToolError):
    """An external command failed. The message is safe to show; `output` may hold secrets and is for code only."""

    def __init__(self, command: list[str], output: str = "", reason: str = "failed"):
        super().__init__(f"Windows' '{command[0]}' command {reason}")
        self.output = output


class CommandRunner(CommandExecutorProtocol):
    """Executes external commands and PowerShell scripts with timeout and encoding handling."""

    def __init__(self, timeout_seconds: float = DEFAULT_TIMEOUT_SECONDS):
        self._timeout_seconds = timeout_seconds

    def run(self, command: list[str]) -> str:
        """Executes a system command and returns decoded stdout, or raises CommandError."""
        try:
            completed = subprocess.run(
                [str(TOOL_PATHS[command[0]]), *command[1:]],
                capture_output=True,
                timeout=self._timeout_seconds,
                creationflags=subprocess.CREATE_NO_WINDOW,
            )
        except subprocess.TimeoutExpired as error:
            raise CommandError(command, reason=f"timed out after {self._timeout_seconds:g} s") from error
        except OSError as error:
            raise CommandError(command, reason=f"could not be started ({type(error).__name__})") from error
        output = decode_console_output(completed.stdout)
        if completed.returncode != 0:
            error_output = output + decode_console_output(completed.stderr)
            raise CommandError(command, error_output, f"failed (exit code {completed.returncode})")
        return output

    def powershell_json(self, script: str) -> Any:
        """Runs a PowerShell script with UTF-8 encoding and parses JSON output."""
        command = self._build_powershell_command(script)
        output = self.run(command)
        if not output.strip():
            return None
        try:
            return json.loads(output)
        except json.JSONDecodeError as error:
            raise ToolError("PowerShell returned output Aether couldn't read") from error

    @staticmethod
    def _build_powershell_command(script: str) -> list[str]:
        return ["powershell", "-NoProfile", "-NonInteractive", "-Command", POWERSHELL_PRELUDE + script]


def decode_console_output(raw: bytes) -> str:
    """Modern Windows tools write UTF-8; older setups use the OEM code page. Try the lossless one first."""
    try:
        return raw.decode("utf-8")
    except UnicodeDecodeError:
        return raw.decode("oem", errors="replace")


def as_list(value: Any) -> list:
    """Normalizes PowerShell 5.1 JSON, which renders a one-item array as a bare object."""
    if value is None:
        return []
    if isinstance(value, dict) and "value" in value and "Count" in value:
        return as_list(value["value"])
    return value if isinstance(value, list) else [value]


def complete_rows(value: Any, required: tuple[str, ...]) -> list[dict]:
    """PowerShell rows that carry every required field. Odd adapters and half-built entries do occur; skipping one
    is better than failing the whole page."""
    return [row for row in as_list(value) if isinstance(row, dict) and all(row.get(key) is not None for key in required)]

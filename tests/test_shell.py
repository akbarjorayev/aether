import subprocess
import unittest
from pathlib import Path
from unittest import mock

from aether.errors import ToolError
from aether.system.shell import CommandError, CommandRunner


class CommandRunnerFailureTest(unittest.TestCase):
    def test_timeout_becomes_command_error(self):
        with mock.patch("subprocess.run", side_effect=subprocess.TimeoutExpired(["netsh"], 25)):
            with self.assertRaises(CommandError) as caught:
                CommandRunner().run(["netsh", "wlan", "show", "interfaces"])
        self.assertIn("netsh", str(caught.exception))
        self.assertIn("timed out", str(caught.exception))

    def test_missing_program_becomes_command_error(self):
        with mock.patch("subprocess.run", side_effect=FileNotFoundError("netsh")):
            with self.assertRaises(CommandError) as caught:
                CommandRunner().run(["netsh", "wlan", "show", "interfaces"])
        self.assertIn("netsh", str(caught.exception))

    def test_error_message_never_contains_command_output(self):
        failed = subprocess.CompletedProcess(args=[], returncode=1, stdout=b"C:\\Users\\sam secret", stderr=b"more detail")
        with mock.patch("subprocess.run", return_value=failed), self.assertRaises(CommandError) as caught:
            CommandRunner().run(["netsh", "wlan"])
        self.assertEqual(str(caught.exception), "Windows' 'netsh' command failed (exit code 1)")
        self.assertIn("more detail", caught.exception.output)

    def test_tools_run_from_the_windows_folder_not_the_current_one(self):
        done = subprocess.CompletedProcess(args=[], returncode=0, stdout=b"{}", stderr=b"")
        for tool in ("netsh", "ping", "powershell"):
            with self.subTest(tool), mock.patch("subprocess.run", return_value=done) as run:
                CommandRunner().run([tool, "argument"])
                program, argument = run.call_args.args[0]
                self.assertTrue(Path(program).is_absolute())
                self.assertTrue(Path(program).is_file())
                self.assertEqual(argument, "argument")

    def test_invalid_powershell_json_becomes_tool_error(self):
        completed = subprocess.CompletedProcess(args=[], returncode=0, stdout=b"not json", stderr=b"")
        with mock.patch("subprocess.run", return_value=completed):
            with self.assertRaises(ToolError):
                CommandRunner().powershell_json("Get-Something")


if __name__ == "__main__":
    unittest.main()

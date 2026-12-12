import time
import unittest

from aether.errors import ToolError
from aether.speedtest import CONNECTION_LOST, SpeedTest, SpeedTestTiming, jitter_ms, megabits_per_second, parse_trace

FAST_TIMING = SpeedTestTiming(phase_seconds=0.3, warmup_seconds=0.05, progress_interval_seconds=0.02)


class SteadyClient:
    """Moves a fixed number of bytes per tick on every stream until told to stop."""

    def __init__(self, bytes_per_tick: int = 10_000, failure: Exception | None = None):
        self._bytes_per_tick = bytes_per_tick
        self._failure = failure

    def trace(self):
        return {"ip": "203.0.113.7", "loc": "NL", "colo": "AMS"}

    def round_trips_ms(self, samples):
        return [20.0, 24.0, 22.0, 30.0][:samples]

    def download(self, on_bytes, should_stop):
        self._transfer(on_bytes, should_stop)

    def upload(self, on_bytes, should_stop):
        self._transfer(on_bytes, should_stop)

    def _transfer(self, on_bytes, should_stop):
        if self._failure:
            raise self._failure
        while not should_stop():
            on_bytes(self._bytes_per_tick)
            time.sleep(0.005)


class MathTest(unittest.TestCase):
    def test_megabits(self):
        self.assertEqual(megabits_per_second(1_250_000, 1.0), 10.0)
        self.assertEqual(megabits_per_second(100, 0), 0.0)

    def test_jitter_is_average_change_between_samples(self):
        self.assertEqual(jitter_ms([20, 24, 22, 30]), round((4 + 2 + 8) / 3, 1))
        self.assertEqual(jitter_ms([20]), 0.0)

    def test_trace_parsing(self):
        self.assertEqual(parse_trace("ip=1.2.3.4\nloc=NL\ncolo=AMS\n"), {"ip": "1.2.3.4", "loc": "NL", "colo": "AMS"})


class SpeedTestRunTest(unittest.TestCase):
    def test_full_run_reports_every_metric(self):
        test = SpeedTest(SteadyClient(), FAST_TIMING)
        test.run()
        state = test.state()
        self.assertEqual(state["phase"], "done")
        self.assertEqual((state["public_ip"], state["country"], state["server"]), ("203.0.113.7", "NL", "AMS"))
        self.assertEqual(state["latency_ms"], 23.0)
        self.assertGreater(state["download_mbps"], 0)
        self.assertGreater(state["upload_mbps"], 0)

    def test_failing_streams_end_in_error_state_with_message(self):
        test = SpeedTest(SteadyClient(failure=ToolError("server is busy")), FAST_TIMING)
        with self.assertLogs("aether", level="WARNING"):
            test.run()
        self.assertEqual(test.state()["phase"], "error")
        self.assertIn("server is busy", test.state()["error"])

    def test_lost_connection_is_explained_without_system_error_text(self):
        test = SpeedTest(SteadyClient(failure=ConnectionResetError(10054, "forcibly closed")), FAST_TIMING)
        with self.assertLogs("aether", level="WARNING") as logs:
            test.run()
        self.assertEqual(test.state()["error"], CONNECTION_LOST)
        self.assertNotIn("Traceback", "\n".join(logs.output))

    def test_only_one_run_at_a_time(self):
        test = SpeedTest(SteadyClient(), FAST_TIMING)
        self.assertTrue(test.start())
        self.assertFalse(test.start())


if __name__ == "__main__":
    unittest.main()

import tempfile
import unittest
from pathlib import Path

from aether.errors import InvalidRequest
from aether.router.usage_history import UsageDelta, UsageHistory, UsageMeter, UsageStore
from aether.router.xiaomi import DeviceUsage, RouterStatus

MINUTE = 60


def usage(mac: str, down: float, up: float, name: str = "phone") -> DeviceUsage:
    return DeviceUsage(mac=mac, name=name, online_seconds=0, download_bps=0, upload_bps=0, downloaded_bytes=down, uploaded_bytes=up)


def status(*devices: DeviceUsage) -> RouterStatus:
    return RouterStatus(uptime_seconds=0, cpu_load_percent=None, memory_percent=None, wan_download_bps=0,
                        wan_upload_bps=0, wan_downloaded_bytes=0, wan_uploaded_bytes=0, devices=list(devices))


class UsageMeterTest(unittest.TestCase):
    def test_first_sighting_counts_nothing_then_growth_is_counted(self):
        meter = UsageMeter()
        self.assertEqual(meter.deltas([usage("aa", 1000, 100)]), [])
        self.assertEqual(meter.deltas([usage("aa", 1600, 150)]), [UsageDelta("aa", "phone", 600, 50)])

    def test_counter_reset_after_reconnect_counts_the_new_total(self):
        meter = UsageMeter()
        meter.deltas([usage("aa", 5000, 500)])
        self.assertEqual(meter.deltas([usage("aa", 300, 20)]), [UsageDelta("aa", "phone", 300, 20)])

    def test_idle_devices_are_left_out(self):
        meter = UsageMeter()
        meter.deltas([usage("aa", 10, 10)])
        self.assertEqual(meter.deltas([usage("aa", 10, 10)]), [])


class UsageStoreTest(unittest.TestCase):
    def setUp(self):
        self._dir = tempfile.TemporaryDirectory()
        self.store = UsageStore(Path(self._dir.name) / "usage.sqlite3")

    def tearDown(self):
        self.store._db.close()
        self._dir.cleanup()

    def test_totals_sum_per_device_busiest_first_with_latest_name(self):
        self.store.add(100, [UsageDelta("aa", "old name", 10, 1), UsageDelta("bb", "tv", 500, 5)])
        self.store.add(101, [UsageDelta("aa", "Redmi", 20, 2)])
        self.store.add(101, [UsageDelta("aa", None, 5, 0)])  # same minute adds up
        self.assertEqual(self.store.totals(since_minute=0), [
            {"mac": "bb", "name": "tv", "downloaded_bytes": 500, "uploaded_bytes": 5},
            {"mac": "aa", "name": "Redmi", "downloaded_bytes": 35, "uploaded_bytes": 3},
        ])
        self.assertEqual(self.store.totals(since_minute=101)[0]["downloaded_bytes"], 25)

    def test_timeline_buckets_and_filters_by_device(self):
        self.store.add(60, [UsageDelta("aa", None, 1, 0), UsageDelta("bb", None, 100, 0)])
        self.store.add(61, [UsageDelta("aa", None, 2, 0)])
        self.store.add(62, [UsageDelta("aa", None, 4, 0)])
        everyone = self.store.timeline(since_minute=0, bucket_minutes=2)
        self.assertEqual([(p["minute"], p["downloaded_bytes"]) for p in everyone], [(60, 103), (62, 4)])
        only_aa = self.store.timeline(since_minute=0, bucket_minutes=2, mac="aa")
        self.assertEqual([p["downloaded_bytes"] for p in only_aa], [3, 4])


class UsageHistoryTest(unittest.TestCase):
    def setUp(self):
        self._dir = tempfile.TemporaryDirectory()
        self.store = UsageStore(Path(self._dir.name) / "usage.sqlite3")
        self.now = 1_000 * MINUTE
        self.current: RouterStatus | None = status(usage("aa", 100, 10))
        self.history = UsageHistory(self.store, lambda: self.current, clock=lambda: self.now)

    def tearDown(self):
        self.store._db.close()
        self._dir.cleanup()

    def test_samples_are_recorded_and_queried_by_range(self):
        self.history.sample()
        self.current = status(usage("aa", 400, 40))
        self.now += MINUTE
        self.history.sample()
        result = self.history.query("1h")
        self.assertEqual(result["devices"], [{"mac": "aa", "name": "phone", "downloaded_bytes": 300, "uploaded_bytes": 30}])
        self.assertEqual(result["recording_since"], 1_001 * MINUTE)
        self.assertEqual(sum(point["downloaded_bytes"] for point in result["timeline"]), 300)

    def test_logging_out_does_not_turn_the_gap_into_a_spike(self):
        self.history.sample()
        self.current = None
        self.history.sample()
        self.current = status(usage("aa", 9_000_000, 10))
        self.history.sample()
        self.assertEqual(self.history.query("24h")["devices"], [])

    def test_unknown_range_is_rejected(self):
        with self.assertRaises(InvalidRequest):
            self.history.query("forever")


if __name__ == "__main__":
    unittest.main()

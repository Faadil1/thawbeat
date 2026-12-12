"""Offline tests for relay classification and guards (no network). Run: python3 relay/test_relay.py"""
import datetime as dt, os, sys, unittest
sys.path.insert(0, os.path.dirname(__file__))
import relay as R

UTC = dt.timezone.utc
SAT = dt.datetime(2026, 12, 12, 15, 0, tzinfo=UTC)  # Sat 10:00 ET
FRI_CLOSE_UPDATE = int(dt.datetime(2026, 12, 11, 21, 10, 28, tzinfo=UTC).timestamp())  # real anchor 2514


def snap(updated, eff=0):
    return {"latestRound": {"updatedAt": updated}, "tokenPendingMultiplierEffectiveAt": eff}


class Classify(unittest.TestCase):
    def test_real_weekend_anchor_is_scheduled_closure(self):
        self.assertEqual(R.classify(snap(FRI_CLOSE_UPDATE), SAT)[0], "FROZEN_SCHEDULED_CLOSURE")

    def test_week_old_outage_on_saturday_is_not_a_closure(self):
        self.assertEqual(R.classify(snap(int(SAT.timestamp()) - 7 * 86400), SAT)[0], "STALE_UNEXPECTED")

    def test_friday_noon_stale_is_unexpected(self):
        fri = dt.datetime(2026, 12, 11, 17, 0, tzinfo=UTC)  # Fri 12:00 ET
        self.assertEqual(R.classify(snap(int(fri.timestamp()) - 3600), fri)[0], "STALE_UNEXPECTED")

    def test_future_timestamp_is_never_live(self):
        self.assertEqual(R.classify(snap(int(SAT.timestamp()) + 600), SAT)[0], "STALE_UNEXPECTED")

    def test_irrelevant_multiplier_time_is_ignored(self):
        self.assertEqual(R.classify(snap(FRI_CLOSE_UPDATE, eff=1), SAT)[0], "FROZEN_SCHEDULED_CLOSURE")

    def test_nearby_multiplier_change_is_corporate_action(self):
        self.assertEqual(R.classify(snap(FRI_CLOSE_UPDATE, eff=int(SAT.timestamp()) + 86400), SAT)[0], "FROZEN_CORPORATE_ACTION")

    def test_fresh_feed_is_live(self):
        self.assertEqual(R.classify(snap(int(SAT.timestamp()) - 60), SAT)[0], "LIVE")

    def test_thanksgiving_holiday_closure(self):
        thu = dt.datetime(2026, 11, 26, 17, 0, tzinfo=UTC)
        wed_evening = int(dt.datetime(2026, 11, 26, 0, 30, tzinfo=UTC).timestamp())  # Wed 19:30 ET
        self.assertEqual(R.classify(snap(wed_evening), thu)[0], "FROZEN_SCHEDULED_CLOSURE")


class Windows(unittest.TestCase):
    def test_settled_window_end_is_sunday_18_et(self):
        end = R.settled_window_end(dt.datetime.fromtimestamp(FRI_CLOSE_UPDATE, UTC))
        self.assertEqual(end.astimezone(UTC), dt.datetime(2026, 12, 13, 23, 0, tzinfo=UTC))

    def test_closure_start_is_friday_16_et(self):
        self.assertEqual(R.closure_start(SAT).astimezone(UTC), dt.datetime(2026, 12, 11, 21, 0, tzinfo=UTC))


if __name__ == "__main__":
    unittest.main()

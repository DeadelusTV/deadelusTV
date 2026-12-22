"""Tests hors réseau pour les vidéos de l'accueil."""
import importlib.util
import json
import os
import subprocess
from contextlib import nullcontext
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch


ROOT = Path(__file__).resolve().parents[1]


def load_script(name):
    spec = importlib.util.spec_from_file_location(name, ROOT / "scripts" / (name + ".py"))
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


youtube = load_script("update-youtube")


def video(identifier="ABCDEFGHIJK", **fields):
    recording = {"videoId": identifier, "title": {"simpleText": "Dernier épisode"},
                 "lengthText": {"simpleText": "4:02"},
                 "thumbnail": {"thumbnails": [{"url": "https://i.ytimg.com/vi/ABCDEFGHIJK/hqdefault.jpg"}]}}
    return {"richItemRenderer": {"content": {"videoRenderer": {**recording, **fields}}}}


def channel(items):
    grid = {"header": {"chipBarViewModel": {"chips": [
        {"chipViewModel": {"selected": True, "text": "Les plus récentes"}}]}}, "contents": items}
    tab = {"selected": True, "content": {"richGridRenderer": grid},
           "endpoint": {"commandMetadata": {"webCommandMetadata": {"url": "/@deadelustv/videos"}}}}
    return {"metadata": {"channelMetadataRenderer": {"externalId": youtube.CHANNEL_ID}},
            "contents": {"twoColumnBrowseResultsRenderer": {"tabs": [{"tabRenderer": tab}]}}}


class YoutubeTests(unittest.TestCase):
    def test_select_latest_recording_skip_live_and_upcoming(self):
        data = channel([video("AAAAAAAAAAA", upcomingEventData={"startTime": 1}),
                        video("BBBBBBBBBBB", thumbnailOverlays=[
                            {"thumbnailOverlayTimeStatusRenderer": {"style": "LIVE"}}]), video()])
        self.assertEqual(youtube.select_video(data)["videoId"], "ABCDEFGHIJK")

    def test_other_channel_and_empty_response_rejected(self):
        with self.assertRaises(ValueError):
            youtube.select_video(channel([]))
        data = channel([video()])
        data["metadata"]["channelMetadataRenderer"]["externalId"] = "elsewhere"
        with self.assertRaises(ValueError):
            youtube.select_video(data)

    def test_preserve_last_good_file_on_error(self):
        with tempfile.TemporaryDirectory() as tmp:
            out = Path(tmp) / "latest-youtube.json"
            original = youtube.select_video(channel([video()]))
            youtube.write_metadata(out, original)
            with patch.object(youtube, "fetch_video", side_effect=ValueError("test")) as fetch, \
                    patch.object(youtube.time, "sleep"), \
                    patch.object(youtube.sys, "argv", ["update-youtube", "--output", str(out)]):
                self.assertEqual(youtube.main(), 1)
                self.assertEqual(fetch.call_count, 2)
            self.assertEqual(json.loads(out.read_text("utf-8")), original)

    def test_no_rewrite_for_unchanged_data(self):
        with tempfile.TemporaryDirectory() as tmp:
            out = Path(tmp) / "latest-youtube.json"
            data = youtube.select_video(channel([video()]))
            youtube.write_metadata(out, data)
            with patch.object(youtube.os, "replace") as replace:
                youtube.write_metadata(out, data)
                replace.assert_not_called()


ops = load_script("home_videos")


class TimerTests(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.base = Path(tmp.name)
        self.ops = self.base / ".home-videos"
        self.here = self.ops / ("a" * 40 + "-1-1")
        self.here.mkdir(parents=True)
        for name, value in (("BASE", self.base), ("OPS", self.ops), ("HERE", self.here)):
            change = patch.object(ops, name, value)
            change.start()
            self.addCleanup(change.stop)
        self.existing = b"# autres taches\n17 7 * * * /bin/true\n"

    def test_hourly_keep_existing_no_duplicates_then_disable(self):
        job = ops.cron_line(self.here)
        written = ops.edit_cron(self.existing, job)
        self.assertIn(b"17 * * * * /usr/bin/timeout 150 /usr/bin/python3 -I -B ", written)
        self.assertEqual(ops.edit_cron(written, job), written)
        self.assertEqual(ops.edit_cron(written, None), self.existing)
        self.assertNotIn(b"trial", written)

    def test_preserve_unrecognized_and_duplicate_entries(self):
        with self.assertRaises(RuntimeError):
            ops.edit_cron(b"another # deadelustv-home-videos\n", None)
        with self.assertRaises(RuntimeError):
            ops.edit_cron((ops.cron_line(self.here) + b"\n") * 2, None)

    def test_cron_read_denied_does_not_mean_empty(self):
        result = subprocess.CompletedProcess("crontab", 1, b"", b"permission denied")
        with patch.object(ops.subprocess, "run", return_value=result) as run:
            with self.assertRaises(RuntimeError):
                ops.read_cron()
            self.assertEqual(run.call_count, 1)
            result.stderr = b"no crontab for deploy-web\n"
            self.assertEqual(ops.read_cron(), b"")

    def test_changed_cron_blocks_install(self):
        with patch.object(ops, "read_cron", return_value=self.existing), patch.object(ops.subprocess, "run") as run:
            with self.assertRaises(RuntimeError):
                ops.replace_cron(b"", b"test")
            run.assert_not_called()

    def test_failure_does_not_change_last_good_stamp_or_file(self):
        result = self.base / "latest-youtube.json"
        result.write_bytes(b"previous")
        ops.record(self.ops / "youtube.ok", 500)
        with patch.object(ops, "lock", return_value=nullcontext()), \
                patch.object(ops, "active_data", return_value=self.base), \
                patch.object(ops, "fetch_youtube", side_effect=RuntimeError("test")):
            with self.assertRaises(RuntimeError):
                ops.tick()
        self.assertEqual(result.read_bytes(), b"previous")
        self.assertEqual(ops.stamp(self.ops / "youtube.ok"), 500)

    def test_update_and_heartbeat_even_without_change(self):
        def fake(folder, output):
            output.write_bytes(b"new")
            return "ABCDEFGHIJK"
        with patch.object(ops, "lock", side_effect=lambda path: nullcontext()), \
                patch.object(ops, "active_data", return_value=self.base), \
                patch.object(ops, "fetch_youtube", side_effect=fake) as collect, \
                patch.object(ops, "now", return_value=1000):
            ops.tick(True)
            ops.tick(True)
            self.assertEqual(collect.call_count, 1)
            dest = self.base / "latest-youtube.json"
            self.assertEqual(dest.read_bytes(), b"new")
            stamp = dest.stat().st_mtime_ns
            with patch.object(ops, "now", return_value=4600):
                ops.tick()
            self.assertEqual(dest.stat().st_mtime_ns, stamp)
            self.assertEqual(ops.stamp(self.ops / "youtube.ok"), 4600)

    def test_watchdog_stale_or_missing_task(self):
        ops.record(self.ops / "youtube.ok", 100)
        with patch.object(ops, "daemon_running", return_value=True), \
                patch.object(ops, "read_cron", return_value=ops.cron_line(self.here)) as tab, \
                patch.object(ops, "now", return_value=100 + ops.MAX_AGE) as clock:
            ops.health()
            clock.return_value += 1
            with self.assertRaises(RuntimeError):
                ops.health()
            clock.return_value = 120
            tab.return_value = self.existing
            with self.assertRaises(RuntimeError):
                ops.health()

    def simulate_install(self, succeed):
        self.table = self.existing
        def put(args, input, **kwargs):
            self.table = input
            return subprocess.CompletedProcess(args, 0)
        def cron(_):
            self.assertIn(b"home_videos.py trial ", self.table)
            ops.record(self.here / ("trial.ok" if succeed else "trial.failed"), 500)
        with patch.object(ops, "audit"), patch.object(ops, "read_cron", side_effect=lambda: self.table), \
                patch.object(ops.subprocess, "run", side_effect=put), patch.object(ops.time, "sleep", side_effect=cron):
            ops.install()

    def test_hourly_only_after_real_scheduler_receipt(self):
        self.simulate_install(True)
        self.assertEqual(self.table, self.existing + ops.cron_line(self.here) + b"\n")
        self.assertTrue(ops.stamp(self.ops / "enabled"))

    def test_restore_previous_schedule_on_failed_trial(self):
        with self.assertRaises(RuntimeError):
            self.simulate_install(False)
        self.assertEqual(self.table, self.existing)
        self.assertFalse((self.ops / "enabled").exists())

    @unittest.skipIf(os.name != "posix", "Vérification Linux dans la PR")
    def test_actual_lock_and_deployment_path(self):
        release = self.base / "releases" / "1-1"
        (release / "data").mkdir(parents=True)
        (release / "index.html").write_text("ok")
        (self.base / "current").symlink_to(release)
        with ops.lock(self.base):
            self.assertEqual(ops.active_data(self.base), release / "data")
            proc = subprocess.run(["flock", "-n", str(self.base), "true"])
            self.assertEqual(proc.returncode, 1)
        (self.base / "current").unlink()
        (self.base / "current").symlink_to(self.here)
        with self.assertRaises(RuntimeError):
            ops.active_data(self.base)

    def test_platform_scope(self):
        task = (ROOT / ".github/workflows/refresh-youtube.yml").read_text("utf-8")
        self.assertIn("github.ref == 'refs/heads/main'", task)
        self.assertIn("47 * * * *", task)
        self.assertIn("steps.timer.outputs.alert", task)
        self.assertNotIn("TIKTOK", task)
        self.assertNotIn("phasmo-shorts", task)
        self.assertNotIn("VPS_GITHUB_TOKEN", task)

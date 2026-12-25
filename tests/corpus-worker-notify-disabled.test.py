"""Regression: the disabled Symphony notifier cannot send or mark a run delivered."""
import contextlib
import io
import json
import os
from pathlib import Path
import runpy
import tempfile
import unittest
from unittest.mock import patch

class DisabledNotifierTest(unittest.TestCase):
    def test_owner_disabled(self):
        notifier = Path(__file__).resolve().parents[1] / "scripts/corpus-worker-notify.py"
        with tempfile.TemporaryDirectory() as temp:
            state = Path(temp)
            run = {"id": "test", "samples": [{"title": "test", "text": "test", "url": "https://example.test"}]}
            (state / "last-run.json").write_text(json.dumps(run))
            output = io.StringIO()
            with patch.dict(os.environ, {"SYMPHONY_WORKER_STATE": temp}), patch("subprocess.run") as send, contextlib.redirect_stdout(output):
                with self.assertRaises(SystemExit) as stopped:
                    runpy.run_path(str(notifier), run_name="__main__")
                self.assertEqual(stopped.exception.code, 0)
                send.assert_not_called()
            self.assertEqual(json.loads(output.getvalue())["notification"], "DISABLED_BY_OWNER")
            self.assertEqual([p.name for p in state.iterdir()], ["last-run.json"])

if __name__ == "__main__":
    unittest.main()

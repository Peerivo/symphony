import importlib.util
import json
import struct
import subprocess
import tempfile
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
spec = importlib.util.spec_from_file_location("benchmark", ROOT / "scripts/embedding_benchmark.py")
bench = importlib.util.module_from_spec(spec)
spec.loader.exec_module(bench)

class BenchmarkTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.rows, cls.data = bench.load_inputs(ROOT)

    def test_pinned_corpus_and_frozen_baseline(self):
        self.assertEqual(len(self.rows), 31169)
        cases = self.data["cases"]
        result = bench.report(cases, [c["baseline"] for c in cases])
        self.assertEqual(result["development"]["hitAt5"], 30)
        self.assertEqual(result["challenge"]["hitAt5"], 8)
        self.assertEqual(len(cases), 50)
        for case in cases:
            self.assertEqual(bench.hybrid_rank(case, []), case["baseline"])

    def test_bge_uses_fixed_safe_revision(self):
        self.assertEqual(bench.SAFE_REVISIONS["bge-m3"], "9a0624b896d81da7492a910ffa53731274b6cf3d")

    def test_metrics_and_exact_reference(self):
        rows = [{"expected": ["a"]}, {"expected": ["c"]}, {"expected": ["z"]}]
        m = bench.metrics(rows, [["a"], ["x", "c"], ["x"]])
        self.assertEqual((m["hitAt1"], m["hitAt5"], m["mrrAt10"]), (1, 2, .5))
        with self.assertRaises(ValueError):
            bench.metrics(rows, [["a"]])
        case = next(c for c in self.data["cases"] if c["exact"])
        self.assertEqual(bench.hybrid_rank(case, ["Luke.6.26"]), case["baseline"])

    def test_binary_contract_with_actual_typescript_reader(self):
        # Synthetic, not an embedding-quality test. No numpy or network required.
        payload = b"".join(struct.pack("<ff", *( (1, 0) if a == "John.5.4" else (0, 1)))
                           for a, _ in self.rows)
        class SyntheticMatrix:
            def __len__(self): return len(payload) // 8
            def astype(self, dtype, copy=False):
                assert dtype == "<f4"
                return self
            def tobytes(self, order="C"): return payload
        with tempfile.TemporaryDirectory() as tmp:
            out = Path(tmp) / "index"
            identity = {"modelId": "synthetic-cross-language", "revision": "test", "dimensions": 2}
            manifest = bench.write_index(out, SyntheticMatrix(), identity)
            self.assertEqual(manifest["count"], 31169)
            self.assertEqual(manifest["vectorsSha256"], bench.sha(payload))
            with self.assertRaises(FileExistsError):
                bench.write_index(out, SyntheticMatrix(), identity)
            js = 'import {searchDenseIndex} from "./lib/dense-scripture-index.ts"; const r=searchDenseIndex(process.argv[1],JSON.parse(process.argv[2])); console.log(JSON.stringify(r.candidates[0]));'
            r = subprocess.run(["node","--import","tsx","--input-type=module","-e",js,
                                str(out),json.dumps({**identity,"vector":[1,0]})],
                               cwd=ROOT, capture_output=True, text=True, check=True, timeout=60)
            self.assertEqual(json.loads(r.stdout)["osis"], "John.5.4")

if __name__ == "__main__":
    unittest.main()

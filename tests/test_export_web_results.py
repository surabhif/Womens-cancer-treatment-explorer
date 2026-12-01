"""Unit tests for scripts/export_web_results.py — no fabricated metrics."""

from __future__ import annotations

import json
import sys
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "scripts"))

import export_web_results as export  # noqa: E402


class TestExportWebResults(unittest.TestCase):
    def test_pending_bundle_has_required_stamps(self) -> None:
        bundle = export.build_pending_bundle(run_id="run_test_pending")
        self.assertEqual(set(bundle), {
            "manifest.json",
            "cell_lines.json",
            "drugs.json",
            "predictions.json",
            "validation.json",
            "failures.json",
        })
        for name, payload in bundle.items():
            with self.subTest(name=name):
                self.assertEqual(payload["schema_version"], export.SCHEMA_VERSION)
                self.assertEqual(payload["run_id"], "run_test_pending")
                self.assertEqual(payload["status"], "pending_precompute")
                self.assertEqual(payload["disclaimer"], export.DISCLAIMER)

    def test_pending_has_real_metadata_no_fake_predictions(self) -> None:
        bundle = export.build_pending_bundle(run_id="run_test_meta")
        lines = {c["id"] for c in bundle["cell_lines.json"]["cell_lines"]}
        self.assertIn("BT-474", lines)
        self.assertIn("HS-578T", lines)
        self.assertIn("HEC-1-A", lines)
        self.assertIn("C-33 A", lines)
        unavailable = {c["id"] for c in bundle["cell_lines.json"]["unavailable"]}
        self.assertIn("TOV-21G", unavailable)
        self.assertIn("MCF-7", unavailable)
        self.assertEqual(bundle["predictions.json"]["conditions"], [])
        self.assertEqual(bundle["validation.json"]["metrics"], [])
        self.assertEqual(bundle["failures.json"]["cases"], [])
        self.assertNotIn("pearson", json.dumps(bundle["validation.json"]))

    def test_write_pending_bundle(self) -> None:
        import tempfile

        with tempfile.TemporaryDirectory() as tmp:
            out = Path(tmp)
            rid = export.write_pending_bundle(out, run_id="run_disk")
            self.assertEqual(rid, "run_disk")
            manifest = json.loads((out / "manifest.json").read_text())
            self.assertEqual(manifest["status"], "pending_precompute")

    def test_completed_bundle_validates_conditions(self) -> None:
        import tempfile

        bad = {"cell_line": "BT-474", "drug": "Fulvestrant", "dose_um": 0.5}
        with tempfile.TemporaryDirectory() as tmp:
            with self.assertRaises(ValueError):
                export.write_completed_bundle(Path(tmp), conditions=[bad])

        good = {
            "cell_line": "BT-474",
            "drug": "Fulvestrant",
            "dose_um": 0.5,
            "top_up": [{"gene": "ESR1", "score": 1.2}],
            "top_down": [{"gene": "MKI67", "score": -0.8}],
            "lfc": {"ESR1": 1.2, "MKI67": -0.8},
            "status": "ok",
        }
        with tempfile.TemporaryDirectory() as tmp:
            out = Path(tmp)
            rid = export.write_completed_bundle(
                out, run_id="run_ready", conditions=[good]
            )
            self.assertEqual(rid, "run_ready")
            preds = json.loads((out / "predictions.json").read_text())
            self.assertEqual(preds["status"], "ready")
            self.assertEqual(len(preds["conditions"]), 1)

    def test_cli_pending(self) -> None:
        import tempfile

        with tempfile.TemporaryDirectory() as tmp:
            code = export.main(["--out-dir", tmp, "--pending", "--run-id", "cli_pending"])
            self.assertEqual(code, 0)
            data = json.loads((Path(tmp) / "drugs.json").read_text())
            self.assertEqual(data["default_grid"]["n_conditions"], 96)
            names = {d["name"] for d in data["drugs"]}
            self.assertIn("Olaparib", names)
            self.assertTrue(any(d["name"] == "Tamoxifen" for d in data["not_in_tahoe"]))


class TestPipelineHelpers(unittest.TestCase):
    def test_prompt_order_and_wrappers(self) -> None:
        sys.path.insert(0, str(ROOT / "scripts"))
        import cellgemma_pipeline as pipe

        body = pipe.build_cellgemma_prompt(
            drug_name="Fulvestrant",
            smiles="CCO",
            dose_um=0.5,
            source_genes=["GAPDH", "ACTB"],
            mean_global_genes=["GAPDH", "TP53"],
        )
        self.assertTrue(body.startswith(pipe.CELLGEMMA_INSTRUCTION))
        self.assertIn("Drug name: Fulvestrant", body)
        self.assertIn("Drug SMILES: CCO", body)
        self.assertIn("Concentration: 0.5 uM", body)
        self.assertIn("Source: GAPDH ACTB", body)
        self.assertIn("Mean Global prediction: GAPDH TP53", body)
        self.assertTrue(body.rstrip().endswith("Target:"))
        self.assertNotIn("You are a biologist specializing", body)
        wrapped = pipe.wrap_turn_prompt(body)
        self.assertTrue(wrapped.startswith("<bos><|turn>user\n"))
        self.assertIn("<turn|>\n<|turn>model\n", wrapped)
        self.assertNotIn("<|think|>", wrapped)

    def test_mean_global_and_overlap(self) -> None:
        import cellgemma_pipeline as pipe

        ctrl = {"A": 2.0, "B": 1.0, "C": 0.0}
        delta = {"A": -0.5, "B": 3.0, "C": 1.0}
        genes = pipe.mean_global_prediction_genes(ctrl, delta, top_k=2)
        # max(0, ctrl+delta): A=1.5, B=4.0, C=1.0 → B, A
        self.assertEqual(genes, ["B", "A"])
        self.assertGreater(
            pipe.top_gene_overlap(["A", "B", "C"], ["A", "B", "D"], k=3),
            0.4,
        )

    def test_checkpoint_resume(self) -> None:
        import tempfile
        import cellgemma_pipeline as pipe

        with tempfile.TemporaryDirectory() as tmp:
            d = Path(tmp)
            payload = {
                "cell_line": "BT-474",
                "drug": "Fulvestrant",
                "dose_um": 0.5,
                "status": "ok",
                "top_up": [],
                "top_down": [],
                "lfc": {},
            }
            path = pipe.save_condition_checkpoint(d, payload)
            self.assertTrue(path.exists())
            loaded = pipe.load_condition_checkpoint(d, "BT-474", "Fulvestrant", 0.5)
            self.assertEqual(loaded["status"], "ok")
            grid = pipe.default_lean_grid()
            self.assertEqual(len(grid), 96)
            pending = pipe.list_pending_conditions(grid, d)
            self.assertEqual(len(pending), 95)


if __name__ == "__main__":
    unittest.main()

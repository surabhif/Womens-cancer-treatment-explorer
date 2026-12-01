"""Unit tests for official ExpressionDecoder + Stage-2 helpers."""

from __future__ import annotations

import json
import sys
import tempfile
import unittest
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "scripts"))

import cellgemma_decoder as dec  # noqa: E402


TAHOE_CONFIG = {"input_dim": 12, "hidden_dims": [32, 32, 32]}


class TestExpressionDecoder(unittest.TestCase):
    @classmethod
    def setUpClass(cls) -> None:
        try:
            import torch  # noqa: F401
        except ImportError as exc:  # pragma: no cover
            raise unittest.SkipTest(f"torch required: {exc}") from exc

    def test_instantiate_matches_tahoe_config_shapes(self) -> None:
        decoder = dec.instantiate_expression_decoder(TAHOE_CONFIG)
        self.assertEqual(decoder.input_dim, 12)
        state = decoder.state_dict()
        expected = dec.expected_tahoe_state_dict_shapes()
        for key, shape in expected.items():
            self.assertIn(key, state)
            self.assertEqual(tuple(state[key].shape), shape, msg=key)

    def test_forward_pass_positive_and_negative(self) -> None:
        import torch

        decoder = dec.instantiate_expression_decoder(TAHOE_CONFIG)
        # input_dim=12 features; BatchNorm needs batch>1 in train, ok in eval
        features = torch.zeros((4, 12), dtype=torch.float32)
        # direction, rank, n_up, n_down + 8-dim task one-hot
        features[:, 0] = torch.tensor([1.0, 1.0, 0.0, 0.0])
        features[:, 1] = torch.tensor([0.0, 1.0, 0.0, 1.0])
        features[:, 2] = 2.0
        features[:, 3] = 2.0
        features[:, -1] = 1.0  # mean_global task bit
        ctrl = torch.tensor([1.0, 2.0, 0.5, 3.0], dtype=torch.float32)
        with torch.no_grad():
            out = decoder(features, ctrl)
        self.assertEqual(tuple(out.shape), (4, 1))
        # Soft clamp guarantees baseline + delta conceptually >= 0; deltas finite
        self.assertTrue(torch.isfinite(out).all())

    def test_load_real_tahoe_weights_if_reachable(self) -> None:
        try:
            from huggingface_hub import hf_hub_download
        except ImportError:
            self.skipTest("huggingface_hub not installed")
        try:
            cfg = hf_hub_download("google/cellgemma-e4b", "decoders/tahoe/config.json")
            weights = hf_hub_download(
                "google/cellgemma-e4b", "decoders/tahoe/model.safetensors"
            )
        except Exception as exc:  # network
            self.skipTest(f"Hub download unavailable: {exc}")
        cfg_data = json.loads(Path(cfg).read_text())
        self.assertEqual(cfg_data["input_dim"], 12)
        self.assertEqual(cfg_data["hidden_dims"], [32, 32, 32])
        decoder = dec.instantiate_expression_decoder(cfg, weights_path=weights)
        import torch

        features = torch.zeros((2, 12), dtype=torch.float32)
        features[:, -1] = 1.0
        ctrl = torch.tensor([1.0, 1.0])
        with torch.no_grad():
            out = decoder(features, ctrl)
        self.assertEqual(tuple(out.shape), (2, 1))

    def test_parse_output_sentence_preserves_order(self) -> None:
        gene_to_idx = {"AAA": 0, "BBB": 1, "CCC": 2, "DDD": 3}
        up, down = dec.parse_output_sentence("+CCC +AAA -BBB -ZZZ -DDD", gene_to_idx)
        self.assertEqual(up, ["CCC", "AAA"])
        self.assertEqual(down, ["BBB", "DDD"])  # ZZZ discarded

    def test_reconstruct_expression(self) -> None:
        decoder = dec.instantiate_expression_decoder(TAHOE_CONFIG)
        genes = ["AAA", "BBB", "CCC", "DDD"]
        ctrl = np.array([1.0, 1.0, 1.0, 1.0], dtype=np.float32)
        baseline = np.array([1.2, 1.1, 0.9, 1.0], dtype=np.float32)
        pred, lfc = dec.reconstruct_expression(
            "+AAA -CCC",
            genes,
            ctrl,
            baseline,
            decoder,
        )
        self.assertEqual(pred.shape, (4,))
        self.assertEqual(lfc.shape, (4,))
        # Genes mentioned should get non-zero residual in typical random init,
        # but with untrained weights just check finite + baseline identity for untouched.
        self.assertTrue(np.isfinite(pred).all())
        # BBB and DDD untouched => residual 0 => pred == baseline
        self.assertAlmostEqual(float(pred[1]), float(baseline[1]), places=5)
        self.assertAlmostEqual(float(pred[3]), float(baseline[3]), places=5)


class TestPromptAndWrappers(unittest.TestCase):
    def test_official_prompt_and_turn_wrapper(self) -> None:
        import cellgemma_pipeline as pipe

        body = pipe.build_cellgemma_prompt(
            drug_name="Fulvestrant",
            smiles="CCO",
            dose_um=0.5,
            source_genes=["GAPDH", "ACTB"],
            mean_global_genes=["GAPDH", "TP53"],
        )
        self.assertTrue(body.startswith(pipe.CELLGEMMA_INSTRUCTION))
        self.assertIn("\n\nDrug name: Fulvestrant\n", body)
        self.assertIn("Drug SMILES: CCO\n", body)
        self.assertIn("Concentration: 0.5 uM\n\n", body)
        self.assertIn("Source: GAPDH ACTB\n\n", body)
        self.assertIn("Mean Global prediction: GAPDH TP53\n", body)
        self.assertTrue(body.rstrip().endswith("Target:"))
        # No reworded stub instruction
        self.assertNotIn("You are a biologist specializing", body)
        wrapped = pipe.wrap_turn_prompt(body)
        self.assertTrue(wrapped.startswith("<bos><|turn>user\n"))
        self.assertTrue(wrapped.endswith("<turn|>\n<|turn>model\n") or "<turn|>\n<|turn>model\n" in wrapped)
        self.assertNotIn("<|think|>", wrapped)

    def test_vector_prompt_matches_official_builder(self) -> None:
        import cellgemma_pipeline as pipe

        genes = ["A", "B", "C"]
        ctrl = np.array([3.0, 1.0, 0.0], dtype=np.float32)
        baseline = np.array([2.0, 4.0, 0.5], dtype=np.float32)
        body = pipe.build_cellgemma_prompt(
            drug_name="X",
            smiles="C",
            dose_um=5.0,
            gene_names=genes,
            ctrl_expr=ctrl,
            baseline=baseline,
        )
        # Source ranks positive ctrl: A then B
        self.assertIn("Source: A B\n\n", body)
        # Mean global ranks baseline: B, A, C
        self.assertIn("Mean Global prediction: B A C\n", body)


class TestCheckpointsAndZip(unittest.TestCase):
    def test_checkpoint_resume_and_zip_export(self) -> None:
        import cellgemma_pipeline as pipe
        import export_web_results as export

        with tempfile.TemporaryDirectory() as tmp:
            d = Path(tmp)
            ckpt = d / "checkpoints"
            out = d / "results"
            payload = {
                "cell_line": "BT-474",
                "drug": "Fulvestrant",
                "dose_um": 0.5,
                "status": "ok",
                "top_up": [{"gene": "ESR1", "score": 1.2}],
                "top_down": [{"gene": "MKI67", "score": -0.8}],
                "lfc": {"ESR1": 1.2, "MKI67": -0.8},
                "pearson_delta": 0.05,
                "top_gene_overlap": 0.02,
            }
            pipe.save_condition_checkpoint(ckpt, payload)
            grid = pipe.default_lean_grid(
                smiles_by_drug={"Fulvestrant": "C", "Palbociclib": "C", "Olaparib": "C",
                                "Lapatinib": "C", "Neratinib": "C", "Alpelisib": "C",
                                "Paclitaxel": "C", "Doxorubicin": "C"},
                require_real_smiles=True,
            )
            self.assertEqual(len(grid), 96)
            self.assertTrue(all(c.smiles != "PLACEHOLDER_SMILES" for c in grid))
            pending = pipe.list_pending_conditions(grid, ckpt)
            self.assertEqual(len(pending), 95)

            conditions = export.load_checkpoint_dir(ckpt)
            rid = export.write_completed_bundle(
                out,
                run_id="run_test_ready",
                conditions=[export.compact_condition_for_web(c) for c in conditions],
                metrics=[{"cell_line": "BT-474", "drug": "Fulvestrant", "dose_um": 0.5,
                          "pearson_delta": 0.05, "top_gene_overlap": 0.02}],
                failure_cases=[{"cell_line": "BT-474", "drug": "Fulvestrant", "dose_um": 0.5,
                                "note": "low pearson"}],
            )
            self.assertEqual(rid, "run_test_ready")
            preds = json.loads((out / "predictions.json").read_text())
            self.assertEqual(preds["status"], "ready")
            self.assertEqual(preds["conditions"][0]["cell_line"], "BT-474")
            # TypeScript schema fields present
            for key in ("schema_version", "run_id", "status", "disclaimer"):
                self.assertIn(key, preds)

            zpath = pipe.zip_web_results(out, d / "bundle.zip")
            self.assertTrue(zpath.exists())
            import zipfile

            with zipfile.ZipFile(zpath) as zf:
                names = set(zf.namelist())
            self.assertEqual(
                names,
                {
                    "manifest.json",
                    "cell_lines.json",
                    "drugs.json",
                    "predictions.json",
                    "validation.json",
                    "failures.json",
                },
            )


class TestNotebookIntegrity(unittest.TestCase):
    def test_notebook_has_no_stubs(self) -> None:
        import nbformat
        import re

        path = ROOT / "notebooks" / "01_cellgemma_precompute.ipynb"
        nb = nbformat.read(path, as_version=4)
        nbformat.validate(nb)
        text = path.read_text(encoding="utf-8")
        self.assertNotIn("NotImplementedError", text)
        self.assertNotIn("control_profiles = {}", text)
        self.assertIsNone(re.search(r"(?<![=!])=\s*['\"]PLACEHOLDER_SMILES['\"]", text))
        self.assertIn("ExpressionDecoder", text)
        self.assertIn("AUTO_DISCONNECT", text)
        self.assertIn("RUN_FULL_GRID", text)
        self.assertIn("web_results_bundle.zip", text)


class TestTahoeDrugResolutionOffline(unittest.TestCase):
    def test_alias_table_covers_curated_panel(self) -> None:
        import cellgemma_pipeline as pipe

        expected = {
            "Fulvestrant",
            "Palbociclib",
            "Olaparib",
            "Lapatinib",
            "Neratinib",
            "Alpelisib",
            "Paclitaxel",
            "Doxorubicin",
            "Anastrozole",
        }
        self.assertEqual(set(pipe.CURATED_DRUG_ALIASES), expected)
        # Lapatinib / Doxorubicin must prefer salt forms present in Tahoe today
        self.assertEqual(pipe.CURATED_DRUG_ALIASES["Lapatinib"][0], "Lapatinib ditosylate")
        self.assertEqual(
            pipe.CURATED_DRUG_ALIASES["Doxorubicin"][0], "Doxorubicin (hydrochloride)"
        )


if __name__ == "__main__":
    unittest.main()

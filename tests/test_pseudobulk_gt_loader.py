"""Regression tests for Tahoe pseudobulk GT loading (PR #3 fixes)."""

from __future__ import annotations

import json
import sys
import tempfile
import unittest
from pathlib import Path

import pandas as pd

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "scripts"))

import cellgemma_pipeline as pipe  # noqa: E402


def _raw_tahoe_rows() -> list[dict]:
    """Multi-drug / multi-dose / multi-plate rows mimicking raw Tahoe shards."""
    rows = []
    # Target condition: BT-474 × olaparib @ 0.05 on plate 13 (good) and plate 1 (noisy).
    for gene, lfc_good, lfc_noisy in (("TP53", 1.5, 9.0), ("BRCA1", -0.8, -5.0), ("GAPDH", 0.1, 3.0)):
        rows.append(
            {
                "Cell_Name_Vevo": "BT-474",
                "drug": "olaparib",
                "concentration": 0.05,
                "gene_name": gene,
                "log2FoldChange": lfc_good,
                "padj": 0.01,
                "plate": 13,
                "n_cells_trt": 120,
                "n_cells_ctrl": 200,
            }
        )
        rows.append(
            {
                "Cell_Name_Vevo": "BT-474",
                "drug": "olaparib",
                "concentration": 0.05,
                "gene_name": gene,
                "log2FoldChange": lfc_noisy,
                "padj": 0.5,
                "plate": 1,
                "n_cells_trt": 2,
                "n_cells_ctrl": 200,
            }
        )
    # Same drug, wrong dose — must NOT match.
    rows.append(
        {
            "Cell_Name_Vevo": "BT-474",
            "drug": "olaparib",
            "concentration": 0.5,
            "gene_name": "TP53",
            "log2FoldChange": 99.0,
            "padj": 0.01,
            "plate": 13,
            "n_cells_trt": 100,
            "n_cells_ctrl": 200,
        }
    )
    # Wrong drug, same dose.
    rows.append(
        {
            "Cell_Name_Vevo": "BT-474",
            "drug": "Palbociclib",
            "concentration": 0.05,
            "gene_name": "TP53",
            "log2FoldChange": 88.0,
            "padj": 0.01,
            "plate": 13,
            "n_cells_trt": 100,
            "n_cells_ctrl": 200,
        }
    )
    # Wrong cell line.
    rows.append(
        {
            "Cell_Name_Vevo": "HS-578T",
            "drug": "olaparib",
            "concentration": 0.05,
            "gene_name": "TP53",
            "log2FoldChange": 77.0,
            "padj": 0.01,
            "plate": 13,
            "n_cells_trt": 100,
            "n_cells_ctrl": 200,
        }
    )
    return rows


def _drive_gt_rows() -> list[dict]:
    """Drive pre-sliced schema with exact uploaded column names."""
    rows = []
    for gene, lfc_best, lfc_noisy in (("TP53", 1.5, 9.0), ("BRCA1", -0.8, -5.0)):
        rows.append(
            {
                "cell_line": "BT-474",
                "display_drug": "Olaparib",
                "tahoe_drug": "olaparib",
                "dose_um": 0.05,
                "plate": 13,
                "n_cells_trt": 120,
                "n_cells_ctrl": 200,
                "gene": gene,
                "baseMean": 10.0,
                "log2FoldChange": lfc_best,
                "lfcSE": 0.1,
                "stat": 2.0,
                "pvalue": 0.001,
                "padj": 0.01,
                "is_best_plate": True,
            }
        )
        rows.append(
            {
                "cell_line": "BT-474",
                "display_drug": "Olaparib",
                "tahoe_drug": "olaparib",
                "dose_um": 0.05,
                "plate": 1,
                "n_cells_trt": 2,
                "n_cells_ctrl": 200,
                "gene": gene,
                "baseMean": 1.0,
                "log2FoldChange": lfc_noisy,
                "lfcSE": 1.0,
                "stat": 0.1,
                "pvalue": 0.8,
                "padj": 0.9,
                "is_best_plate": False,
            }
        )
    # Distractors
    rows.append(
        {
            "cell_line": "BT-474",
            "display_drug": "Olaparib",
            "tahoe_drug": "olaparib",
            "dose_um": 5.0,
            "plate": 13,
            "n_cells_trt": 100,
            "n_cells_ctrl": 200,
            "gene": "TP53",
            "baseMean": 10.0,
            "log2FoldChange": 42.0,
            "lfcSE": 0.1,
            "stat": 2.0,
            "pvalue": 0.001,
            "padj": 0.01,
            "is_best_plate": True,
        }
    )
    rows.append(
        {
            "cell_line": "HEC-1-A",
            "display_drug": "Olaparib",
            "tahoe_drug": "olaparib",
            "dose_um": 0.05,
            "plate": 13,
            "n_cells_trt": 100,
            "n_cells_ctrl": 200,
            "gene": "TP53",
            "baseMean": 10.0,
            "log2FoldChange": 55.0,
            "lfcSE": 0.1,
            "stat": 2.0,
            "pvalue": 0.001,
            "padj": 0.01,
            "is_best_plate": True,
        }
    )
    return rows


class TestDoseFilterOperatorPrecedence(unittest.TestCase):
    def test_mask_matches_only_exact_cell_drug_dose(self) -> None:
        df = pd.DataFrame(_raw_tahoe_rows())
        mask = pipe._condition_mask(
            df, cell_line="BT-474", tahoe_drug="olaparib", dose_um=0.05
        )
        matched = df.loc[mask]
        self.assertEqual(len(matched), 6)  # 3 genes × 2 plates
        self.assertTrue((matched["Cell_Name_Vevo"] == "BT-474").all())
        self.assertTrue((matched["drug"] == "olaparib").all())
        self.assertTrue((matched["concentration"].astype(float) - 0.05).abs().lt(1e-6).all())
        # Regression: broken precedence matched nearly all rows.
        self.assertLess(len(matched), len(df))
        self.assertNotIn(99.0, set(matched["log2FoldChange"]))
        self.assertNotIn(88.0, set(matched["log2FoldChange"]))
        self.assertNotIn(77.0, set(matched["log2FoldChange"]))

    def test_lfc_dict_excludes_other_doses_and_drugs(self) -> None:
        df = pd.DataFrame(_raw_tahoe_rows())
        out = pipe.lfc_dict_from_pseudobulk_df(
            df, cell_line="BT-474", tahoe_drug="olaparib", dose_um=0.05
        )
        self.assertEqual(set(out), {"TP53", "BRCA1", "GAPDH"})
        self.assertAlmostEqual(out["TP53"], 1.5)
        self.assertAlmostEqual(out["BRCA1"], -0.8)
        self.assertNotIn(99.0, out.values())


class TestBestPlateSelection(unittest.TestCase):
    def test_selects_high_cell_count_plate_not_average(self) -> None:
        df = pd.DataFrame(_raw_tahoe_rows())
        out = pipe.lfc_dict_from_pseudobulk_df(
            df, cell_line="BT-474", tahoe_drug="olaparib", dose_um=0.05
        )
        # Must pick plate 13 (n_cells_trt=120), not average with plate 1 (2 cells).
        self.assertAlmostEqual(out["TP53"], 1.5)
        self.assertNotAlmostEqual(out["TP53"], (1.5 + 9.0) / 2.0)

    def test_is_best_plate_true_wins(self) -> None:
        df = pd.DataFrame(_drive_gt_rows())
        selected = pipe.select_best_plate_rows(
            df.loc[
                (df["cell_line"] == "BT-474")
                & (df["tahoe_drug"] == "olaparib")
                & ((df["dose_um"].astype(float) - 0.05).abs() < 1e-6)
            ]
        )
        self.assertTrue(bool(selected["is_best_plate"].all()))
        self.assertTrue((selected["plate"] == 13).all())
        out = pipe.lfc_dict_from_pseudobulk_df(
            df,
            cell_line="BT-474",
            tahoe_drug="olaparib",
            dose_um=0.05,
            display_drug="Olaparib",
        )
        self.assertAlmostEqual(out["TP53"], 1.5)
        self.assertAlmostEqual(out["BRCA1"], -0.8)


class TestLocalGroundTruthParquet(unittest.TestCase):
    def test_load_from_drive_schema_parquet_path(self) -> None:
        df = pd.DataFrame(_drive_gt_rows())
        with tempfile.TemporaryDirectory() as tmp:
            path = Path(tmp) / "tahoe_ground_truth.parquet"
            df.to_parquet(path, index=False)
            out = pipe.load_pseudobulk_lfc(
                "BT-474",
                "olaparib",
                0.05,
                ground_truth_path=path,
                display_drug="Olaparib",
            )
        self.assertEqual(set(out), {"TP53", "BRCA1"})
        self.assertAlmostEqual(out["TP53"], 1.5)
        self.assertAlmostEqual(out["BRCA1"], -0.8)

    def test_load_matches_display_drug_column(self) -> None:
        df = pd.DataFrame(_drive_gt_rows())
        with tempfile.TemporaryDirectory() as tmp:
            path = Path(tmp) / "tahoe_ground_truth.parquet"
            df.to_parquet(path, index=False)
            # Match via display_drug when tahoe_drug arg is the display name.
            out = pipe.load_pseudobulk_lfc(
                "BT-474",
                "Olaparib",
                0.05,
                ground_truth_path=path,
            )
        self.assertAlmostEqual(out["TP53"], 1.5)

    def test_load_from_raw_shard_local_path(self) -> None:
        df = pd.DataFrame(_raw_tahoe_rows())
        with tempfile.TemporaryDirectory() as tmp:
            path = Path(tmp) / "shard.parquet"
            df.to_parquet(path, index=False)
            out = pipe.load_pseudobulk_lfc(
                "BT-474",
                "olaparib",
                0.05,
                shard_files=[str(path)],
            )
        self.assertAlmostEqual(out["TP53"], 1.5)
        self.assertAlmostEqual(out["GAPDH"], 0.1)


class TestHardcodedShardRanges(unittest.TestCase):
    def test_verified_ranges_cover_womens_lines(self) -> None:
        expected = {
            "HS-578T": (82, 102),
            "BT-474": (328, 349),
            "HEC-1-A": (492, 512),
            "C-33 A": (513, 533),
            "AN3 CA": (841, 861),
        }
        self.assertEqual(pipe.PSEUDOBULK_SHARD_RANGES, expected)
        shards = pipe.hardcoded_pseudobulk_shards_for_cell_line("BT-474")
        assert shards is not None
        self.assertEqual(len(shards), 349 - 328 + 1)
        self.assertTrue(shards[0].endswith("train-00328-of-01026.parquet"))
        self.assertTrue(shards[-1].endswith("train-00349-of-01026.parquet"))
        self.assertIsNone(pipe.hardcoded_pseudobulk_shards_for_cell_line("A549"))

    def test_discover_uses_hardcoded_without_hub(self) -> None:
        shards = pipe.discover_pseudobulk_shards_for_cell_line("HEC-1-A")
        self.assertEqual(len(shards), 512 - 492 + 1)
        self.assertIn("train-00492-of-01026.parquet", shards[0])


class TestNotebookRepoBranch(unittest.TestCase):
    def test_notebook_repo_branch_main_and_valid_nbformat(self) -> None:
        import nbformat

        path = ROOT / "notebooks" / "01_cellgemma_precompute.ipynb"
        nb = nbformat.read(path, as_version=4)
        sources = "\n".join("".join(c.source) for c in nb.cells if c.cell_type == "code")
        self.assertIn("REPO_BRANCH = 'main'", sources)
        self.assertNotIn(
            "REPO_BRANCH = 'cursor/cellgemma-colab-precompute-pipeline-5a10'",
            sources,
        )
        self.assertIn("GROUND_TRUTH_CACHE", sources)
        self.assertIn("control_profiles.json Drive cache", sources)
        self.assertIn("tahoe_ground_truth.parquet Drive cache", sources)
        # Round-trip JSON validity.
        parsed = json.loads(path.read_text(encoding="utf-8"))
        self.assertEqual(parsed["nbformat"], 4)


if __name__ == "__main__":
    unittest.main()

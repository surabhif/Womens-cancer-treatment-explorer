#!/usr/bin/env python3
"""Build a deterministic 3D PCA embedding of CellGemma predicted LFC vectors.

Reads the 32 split prediction JSON files under ``web/public/results/predictions/``
(4 cell lines × 8 drugs × 3 doses = 96 conditions), takes the sorted intersection
of common predicted ``lfc`` genes, mean-centers across conditions, and projects
onto the first three principal components via SVD.

Sign convention (deterministic re-runs): for each PC, flip so the loading with
the largest absolute magnitude is positive.

Output: ``web/public/results/embedding_3d.json`` (~15–25 KB).
"""

from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path
from typing import Any

import numpy as np

SCHEMA_VERSION = "1.0.0"
REPO_ROOT = Path(__file__).resolve().parents[1]
DEFAULT_PRED_DIR = REPO_ROOT / "web" / "public" / "results" / "predictions"
DEFAULT_OUT = REPO_ROOT / "web" / "public" / "results" / "embedding_3d.json"
EXPECTED_N_CONDITIONS = 96


def _load_conditions(pred_dir: Path) -> tuple[str, list[dict[str, Any]]]:
    files = sorted(pred_dir.glob("*.json"))
    if not files:
        raise FileNotFoundError(f"No prediction JSON files in {pred_dir}")

    run_id: str | None = None
    conditions: list[dict[str, Any]] = []

    for path in files:
        with path.open(encoding="utf-8") as fh:
            payload = json.load(fh)
        if run_id is None:
            run_id = str(payload.get("run_id") or "unknown")
        for cond in payload.get("conditions") or []:
            lfc = cond.get("lfc")
            if not isinstance(lfc, dict) or not lfc:
                raise ValueError(f"Missing lfc map in {path.name}")
            conditions.append(
                {
                    "cell_line": str(cond["cell_line"]),
                    "drug": str(cond["drug"]),
                    "dose_um": float(cond["dose_um"]),
                    "pearson_delta": float(cond.get("pearson_delta") or 0.0),
                    "top_gene_overlap": float(cond.get("top_gene_overlap") or 0.0),
                    "lfc": lfc,
                }
            )

    # Stable order: cell line, drug, dose
    conditions.sort(
        key=lambda c: (c["cell_line"], c["drug"], c["dose_um"]),
    )
    assert run_id is not None
    return run_id, conditions


def _common_genes(conditions: list[dict[str, Any]]) -> list[str]:
    gene_sets = [set(c["lfc"].keys()) for c in conditions]
    common = set.intersection(*gene_sets) if gene_sets else set()
    return sorted(common)


def _build_matrix(
    conditions: list[dict[str, Any]], genes: list[str]
) -> np.ndarray:
    n = len(conditions)
    g = len(genes)
    x = np.empty((n, g), dtype=np.float64)
    for i, cond in enumerate(conditions):
        lfc = cond["lfc"]
        x[i, :] = [float(lfc[gene]) for gene in genes]
    # Mean-center across conditions (columns)
    x -= x.mean(axis=0, keepdims=True)
    return x


def _pca_3d(x: np.ndarray) -> tuple[np.ndarray, np.ndarray, np.ndarray]:
    """Return (scores_n×3, variance_explained_3, loadings_3×g) with fixed signs."""
    # Economy SVD; X = U @ diag(S) @ Vt
    u, s, vt = np.linalg.svd(x, full_matrices=False)
    k = min(3, s.shape[0])
    scores = u[:, :k] * s[:k]
    loadings = vt[:k, :]

    # Fix sign: largest-magnitude loading per PC must be positive
    for pc in range(k):
        loading = loadings[pc]
        idx = int(np.argmax(np.abs(loading)))
        if loading[idx] < 0:
            loadings[pc] *= -1
            scores[:, pc] *= -1

    total_var = float(np.sum(s**2))
    if total_var <= 0:
        ve = np.zeros(k, dtype=np.float64)
    else:
        ve = (s[:k] ** 2) / total_var

    # Pad to exactly 3 if somehow fewer singular values (degenerate)
    if k < 3:
        pad_scores = np.zeros((x.shape[0], 3), dtype=np.float64)
        pad_scores[:, :k] = scores
        pad_ve = np.zeros(3, dtype=np.float64)
        pad_ve[:k] = ve
        pad_load = np.zeros((3, x.shape[1]), dtype=np.float64)
        pad_load[:k] = loadings
        return pad_scores, pad_ve, pad_load

    return scores, ve, loadings


def build_embedding(pred_dir: Path) -> dict[str, Any]:
    run_id, conditions = _load_conditions(pred_dir)
    if len(conditions) != EXPECTED_N_CONDITIONS:
        raise ValueError(
            f"Expected {EXPECTED_N_CONDITIONS} conditions, found {len(conditions)}"
        )

    genes = _common_genes(conditions)
    if not genes:
        raise ValueError("No common genes across conditions")

    x = _build_matrix(conditions, genes)
    scores, ve, _loadings = _pca_3d(x)

    points = []
    for i, cond in enumerate(conditions):
        points.append(
            {
                "cell_line": cond["cell_line"],
                "drug": cond["drug"],
                "dose_um": cond["dose_um"],
                "pearson_delta": round(float(cond["pearson_delta"]), 8),
                "top_gene_overlap": round(float(cond["top_gene_overlap"]), 8),
                "xyz": [
                    round(float(scores[i, 0]), 8),
                    round(float(scores[i, 1]), 8),
                    round(float(scores[i, 2]), 8),
                ],
            }
        )

    ve_list = [round(float(v), 8) for v in ve]
    return {
        "schema_version": SCHEMA_VERSION,
        "run_id": run_id,
        "n_conditions": len(points),
        "n_common_genes": len(genes),
        "variance_explained": {
            "pc1": ve_list[0],
            "pc2": ve_list[1],
            "pc3": ve_list[2],
            "total": round(sum(ve_list), 8),
        },
        "points": points,
    }


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--predictions-dir",
        type=Path,
        default=DEFAULT_PRED_DIR,
        help="Directory of split prediction JSON files",
    )
    parser.add_argument(
        "--out",
        type=Path,
        default=DEFAULT_OUT,
        help="Output embedding_3d.json path",
    )
    args = parser.parse_args(argv)

    embedding = build_embedding(args.predictions_dir)
    args.out.parent.mkdir(parents=True, exist_ok=True)
    # Compact but readable enough; stable key order via construction
    text = json.dumps(embedding, indent=2, ensure_ascii=False) + "\n"
    args.out.write_text(text, encoding="utf-8")

    ve = embedding["variance_explained"]
    print(
        f"Wrote {args.out} · {embedding['n_conditions']} conditions · "
        f"{embedding['n_common_genes']} genes · "
        f"VE pc1={ve['pc1']:.4f} pc2={ve['pc2']:.4f} pc3={ve['pc3']:.4f} "
        f"total={ve['total']:.4f}",
        file=sys.stderr,
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())

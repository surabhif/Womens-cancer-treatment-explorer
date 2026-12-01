#!/usr/bin/env python3
"""Export CellGemma precompute outputs into compact JSON for the web demo.

Every exported file is stamped with schema_version, run_id, status, and a
research-only disclaimer. Until a real Colab BF16 run completes, call
``write_pending_bundle`` so the app stays honest (no fabricated predictions).
"""

from __future__ import annotations

import argparse
import json
import uuid
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Mapping, MutableMapping, Sequence

SCHEMA_VERSION = "1.0.0"
DISCLAIMER = (
    "Research demo on cell lines, not for clinical use or personal treatment advice."
)

DEFAULT_CELL_LINES: list[dict[str, Any]] = [
    {
        "id": "HEC-1-A",
        "tissue": "Uterus / endometrial",
        "approx_cells": 2_770_000,
        "in_default_grid": True,
        "has_tahoe_cells": True,
    },
    {
        "id": "AN3 CA",
        "tissue": "Uterus / endometrial",
        "approx_cells": 630_000,
        "in_default_grid": False,
        "has_tahoe_cells": True,
    },
    {
        "id": "C-33 A",
        "tissue": "Cervix",
        "approx_cells": 1_600_000,
        "in_default_grid": True,
        "has_tahoe_cells": True,
    },
    {
        "id": "BT-474",
        "tissue": "Breast (HER2+/ER+)",
        "approx_cells": 1_320_000,
        "in_default_grid": True,
        "has_tahoe_cells": True,
    },
    {
        "id": "HS-578T",
        "tissue": "Breast (triple-negative)",
        "approx_cells": 1_770_000,
        "in_default_grid": True,
        "has_tahoe_cells": True,
    },
]

UNAVAILABLE_LINES: list[dict[str, Any]] = [
    {
        "id": "TOV-21G",
        "tissue": "Ovary",
        "approx_cells": 0,
        "has_tahoe_cells": False,
        "note": "Listed in Tahoe metadata but 0 cells — no ovarian coverage in this demo.",
    },
    {
        "id": "KLE",
        "tissue": "Uterus",
        "approx_cells": 0,
        "has_tahoe_cells": False,
        "note": "0 cells in Tahoe-100M metadata — excluded.",
    },
    {
        "id": "MCF-7",
        "tissue": "Breast",
        "approx_cells": 0,
        "has_tahoe_cells": False,
        "note": "Not present in Tahoe-100M — never claim MCF-7 coverage.",
    },
]

DEFAULT_DRUGS: list[dict[str, Any]] = [
    {"name": "Fulvestrant", "in_default_grid": True, "in_tahoe": True},
    {"name": "Palbociclib", "in_default_grid": True, "in_tahoe": True},
    {"name": "Olaparib", "in_default_grid": True, "in_tahoe": True},
    {"name": "Lapatinib", "in_default_grid": True, "in_tahoe": True},
    {"name": "Neratinib", "in_default_grid": True, "in_tahoe": True},
    {"name": "Alpelisib", "in_default_grid": True, "in_tahoe": True},
    {"name": "Paclitaxel", "in_default_grid": True, "in_tahoe": True},
    {"name": "Doxorubicin", "in_default_grid": True, "in_tahoe": True},
    {"name": "Anastrozole", "in_default_grid": False, "in_tahoe": True},
]

NOT_IN_TAHOE_DRUGS: list[dict[str, Any]] = [
    {
        "name": "Tamoxifen",
        "in_tahoe": False,
        "note": "Tamoxifen is not in Tahoe-100M and is excluded from this panel.",
    }
]

DEFAULT_DOSES_UM = [0.05, 0.5, 5.0]


def new_run_id() -> str:
    return f"run_{datetime.now(timezone.utc).strftime('%Y%m%dT%H%M%SZ')}_{uuid.uuid4().hex[:8]}"


def stamp(
    payload: MutableMapping[str, Any],
    *,
    run_id: str,
    status: str,
) -> dict[str, Any]:
    """Return a copy with required provenance fields."""
    out = dict(payload)
    out["schema_version"] = SCHEMA_VERSION
    out["run_id"] = run_id
    out["status"] = status
    out["disclaimer"] = DISCLAIMER
    out["generated_at"] = datetime.now(timezone.utc).isoformat()
    return out


def write_json(path: Path, payload: Mapping[str, Any]) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(payload, indent=2, sort_keys=False) + "\n", encoding="utf-8")


def build_pending_bundle(run_id: str | None = None) -> dict[str, dict[str, Any]]:
    """Honest pending schema: real Tahoe metadata, no fake predictions/metrics."""
    rid = run_id or new_run_id()
    status = "pending_precompute"

    cell_lines = stamp(
        {
            "cell_lines": DEFAULT_CELL_LINES,
            "unavailable": UNAVAILABLE_LINES,
            "coverage_notes": [
                "Tahoe-100M has no ovarian line with data (TOV-21G and KLE have 0 cells).",
                "MCF-7 is not in Tahoe-100M.",
                "Never claim ovarian coverage or cross-assay generalization.",
            ],
        },
        run_id=rid,
        status=status,
    )

    drugs = stamp(
        {
            "drugs": DEFAULT_DRUGS,
            "not_in_tahoe": NOT_IN_TAHOE_DRUGS,
            "doses_um": DEFAULT_DOSES_UM,
            "default_grid": {
                "cell_lines": [c["id"] for c in DEFAULT_CELL_LINES if c["in_default_grid"]],
                "drugs": [d["name"] for d in DEFAULT_DRUGS if d["in_default_grid"]],
                "doses_um": DEFAULT_DOSES_UM,
                "n_conditions": 4 * 8 * 3,
            },
        },
        run_id=rid,
        status=status,
    )

    predictions = stamp(
        {
            "conditions": [],
            "message": (
                "Awaiting Colab BF16 precompute run. Predictions will appear after "
                "notebooks/01_cellgemma_precompute.ipynb exports this file."
            ),
        },
        run_id=rid,
        status=status,
    )

    validation = stamp(
        {
            "metrics": [],
            "message": (
                "No Pearson Delta / top-gene overlap scores yet — those require a "
                "completed Colab BF16 run compared to Tahoe-100M "
                "pseudobulk_differential_expression."
            ),
        },
        run_id=rid,
        status=status,
    )

    failures = stamp(
        {
            "cases": [],
            "message": (
                "Failure cases (low correlation / mismatched top genes) will be "
                "listed after ground-truth validation against Tahoe-100M."
            ),
        },
        run_id=rid,
        status=status,
    )

    manifest = stamp(
        {
            "model_id": "google/cellgemma-e4b",
            "dataset_id": "tahoebio/Tahoe-100M",
            "precision": "bfloat16",
            "target_hardware": "Google Colab Pay-As-You-Go L4 24GB",
            "files": [
                "manifest.json",
                "cell_lines.json",
                "drugs.json",
                "predictions.json",
                "validation.json",
                "failures.json",
            ],
            "awaiting": "notebooks/01_cellgemma_precompute.ipynb Colab L4 BF16 export",
        },
        run_id=rid,
        status=status,
    )

    return {
        "manifest.json": manifest,
        "cell_lines.json": cell_lines,
        "drugs.json": drugs,
        "predictions.json": predictions,
        "validation.json": validation,
        "failures.json": failures,
    }


def write_pending_bundle(out_dir: Path, run_id: str | None = None) -> str:
    bundle = build_pending_bundle(run_id=run_id)
    rid = bundle["manifest.json"]["run_id"]
    for name, payload in bundle.items():
        write_json(out_dir / name, payload)
    return rid


def validate_condition(condition: Mapping[str, Any]) -> None:
    required = {"cell_line", "drug", "dose_um", "top_up", "top_down", "lfc"}
    missing = required - set(condition)
    if missing:
        raise ValueError(f"condition missing keys: {sorted(missing)}")
    if not isinstance(condition["top_up"], list) or not isinstance(condition["top_down"], list):
        raise ValueError("top_up and top_down must be lists")
    if not isinstance(condition["lfc"], Mapping):
        raise ValueError("lfc must be a mapping of gene -> float")


def write_completed_bundle(
    out_dir: Path,
    *,
    run_id: str | None = None,
    conditions: Sequence[Mapping[str, Any]] | None = None,
    metrics: Sequence[Mapping[str, Any]] | None = None,
    failure_cases: Sequence[Mapping[str, Any]] | None = None,
    cell_lines: Sequence[Mapping[str, Any]] | None = None,
    drugs: Sequence[Mapping[str, Any]] | None = None,
    doses_um: Sequence[float] | None = None,
) -> str:
    """Write a completed (or partial) results bundle from real pipeline outputs."""
    rid = run_id or new_run_id()
    status = "ready"
    conditions = list(conditions or [])
    metrics = list(metrics or [])
    failure_cases = list(failure_cases or [])
    for c in conditions:
        validate_condition(c)

    write_json(
        out_dir / "manifest.json",
        stamp(
            {
                "model_id": "google/cellgemma-e4b",
                "dataset_id": "tahoebio/Tahoe-100M",
                "precision": "bfloat16",
                "target_hardware": "Google Colab Pay-As-You-Go L4 24GB",
                "n_conditions": len(conditions),
                "files": [
                    "manifest.json",
                    "cell_lines.json",
                    "drugs.json",
                    "predictions.json",
                    "validation.json",
                    "failures.json",
                ],
            },
            run_id=rid,
            status=status,
        ),
    )
    write_json(
        out_dir / "cell_lines.json",
        stamp(
            {
                "cell_lines": list(cell_lines or DEFAULT_CELL_LINES),
                "unavailable": UNAVAILABLE_LINES,
            },
            run_id=rid,
            status=status,
        ),
    )
    write_json(
        out_dir / "drugs.json",
        stamp(
            {
                "drugs": list(drugs or DEFAULT_DRUGS),
                "not_in_tahoe": NOT_IN_TAHOE_DRUGS,
                "doses_um": list(doses_um or DEFAULT_DOSES_UM),
            },
            run_id=rid,
            status=status,
        ),
    )
    write_json(
        out_dir / "predictions.json",
        stamp({"conditions": conditions}, run_id=rid, status=status),
    )
    write_json(
        out_dir / "validation.json",
        stamp({"metrics": metrics}, run_id=rid, status=status),
    )
    write_json(
        out_dir / "failures.json",
        stamp({"cases": failure_cases}, run_id=rid, status=status),
    )
    return rid


def load_checkpoint_dir(checkpoint_dir: Path) -> list[dict[str, Any]]:
    """Load per-condition JSON checkpoints written by the Colab pipeline."""
    if not checkpoint_dir.exists():
        return []
    conditions: list[dict[str, Any]] = []
    for path in sorted(checkpoint_dir.glob("*.json")):
        data = json.loads(path.read_text(encoding="utf-8"))
        if isinstance(data, dict) and data.get("status") == "ok":
            conditions.append(data)
    return conditions


def compact_condition_for_web(condition: Mapping[str, Any]) -> dict[str, Any]:
    """Keep web-facing fields; drop bulky response_text when exporting."""
    keep = {
        "cell_line",
        "drug",
        "tahoe_drug",
        "dose_um",
        "smiles",
        "top_up",
        "top_down",
        "lfc",
        "status",
        "elapsed_s",
        "pearson_delta",
        "top_gene_overlap",
    }
    return {k: condition[k] for k in keep if k in condition}


def main(argv: Sequence[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--out-dir",
        type=Path,
        default=Path("web/public/results"),
        help="Directory for web JSON exports",
    )
    parser.add_argument(
        "--pending",
        action="store_true",
        help="Write honest pending_precompute schema (default if no checkpoints)",
    )
    parser.add_argument(
        "--from-checkpoints",
        type=Path,
        default=None,
        help="Directory of per-condition checkpoint JSON files",
    )
    parser.add_argument("--run-id", type=str, default=None)
    args = parser.parse_args(argv)

    if args.pending or args.from_checkpoints is None:
        rid = write_pending_bundle(args.out_dir, run_id=args.run_id)
        print(f"Wrote pending_precompute bundle to {args.out_dir} (run_id={rid})")
        return 0

    conditions = load_checkpoint_dir(args.from_checkpoints)
    if not conditions:
        rid = write_pending_bundle(args.out_dir, run_id=args.run_id)
        print(
            f"No completed checkpoints in {args.from_checkpoints}; "
            f"wrote pending bundle (run_id={rid})"
        )
        return 0

    web_conditions = [compact_condition_for_web(c) for c in conditions]
    metrics = [
        {
            "cell_line": c.get("cell_line"),
            "drug": c.get("drug"),
            "dose_um": c.get("dose_um"),
            "pearson_delta": c.get("pearson_delta"),
            "top_gene_overlap": c.get("top_gene_overlap"),
        }
        for c in conditions
        if c.get("pearson_delta") is not None or c.get("top_gene_overlap") is not None
    ]
    failure_cases = [
        {
            "cell_line": m.get("cell_line"),
            "drug": m.get("drug"),
            "dose_um": m.get("dose_um"),
            "pearson_delta": m.get("pearson_delta"),
            "top_gene_overlap": m.get("top_gene_overlap"),
            "note": "Low Pearson delta and/or top-gene overlap vs Tahoe ground truth",
        }
        for m in metrics
        if (m.get("pearson_delta") is not None and float(m["pearson_delta"]) < 0.2)
        or (m.get("top_gene_overlap") is not None and float(m["top_gene_overlap"]) < 0.1)
    ]

    rid = write_completed_bundle(
        args.out_dir,
        run_id=args.run_id,
        conditions=web_conditions,
        metrics=metrics,
        failure_cases=failure_cases,
    )
    print(f"Wrote completed bundle ({len(conditions)} conditions) run_id={rid}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())

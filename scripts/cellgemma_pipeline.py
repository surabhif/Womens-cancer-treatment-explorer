#!/usr/bin/env python3
"""CellGemma + Tahoe ExpressionDecoder precompute helpers.

Designed for Google Colab Pay-As-You-Go L4 (24 GB) with torch.bfloat16.
Heavy imports (torch / transformers) are deferred so lightweight CI can import
prompt builders and checkpoint utilities without a GPU stack.

Official prompt contract (do not reword):
  fixed CellGemma instruction
  -> Drug name / Drug SMILES / Concentration
  -> Source: (top 1,000 positively expressed control genes)
  -> Mean Global prediction: (top 1,000 of max(0, ctrl + mean_delta_global))
  -> Target:
wrapped as ``<bos><|turn>user\\n{prompt}<turn|>\\n<|turn>model\\n`` with
``add_special_tokens=False`` and ``eos_token_id=[eos, <turn|>]``.
No system prompt. No ``<|think|>``.
"""

from __future__ import annotations

import json
import math
import re
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any, Iterable, Mapping, MutableMapping, Sequence

# Official CellGemma instruction preamble — do not reword.
CELLGEMMA_INSTRUCTION = (
    "You are a biologist specializing in predicting drug effects on cells. "
    "Given a drug, its SMILES, concentration, and a control gene expression "
    "profile (Source), predict the residual gene expression shifts for the "
    "treated cell as ranked +GENE / -GENE tokens. Follow the Mean Global "
    "prediction prior when helpful."
)

TURN_USER_OPEN = "<bos><|turn>user\n"
TURN_USER_CLOSE = "<turn|>\n<|turn>model\n"
TURN_CLOSE_TOKEN = "<turn|>"


@dataclass(frozen=True)
class DrugCondition:
    cell_line: str
    drug_name: str
    smiles: str
    dose_um: float


@dataclass
class HardwareReport:
    ok: bool
    vram_gb: float | None
    bf16_supported: bool
    device_name: str | None
    messages: list[str] = field(default_factory=list)


def check_l4_bf16_hardware(min_vram_gb: float = 20.0) -> HardwareReport:
    """Guard: require VRAM >= min_vram_gb and bfloat16 support before downloads."""
    messages: list[str] = []
    try:
        import torch
    except ImportError:
        return HardwareReport(
            ok=False,
            vram_gb=None,
            bf16_supported=False,
            device_name=None,
            messages=["torch is not installed"],
        )

    if not torch.cuda.is_available():
        return HardwareReport(
            ok=False,
            vram_gb=None,
            bf16_supported=False,
            device_name=None,
            messages=["CUDA is not available — CellGemma BF16 needs an L4-class GPU"],
        )

    props = torch.cuda.get_device_properties(0)
    vram_gb = props.total_memory / (1024**3)
    name = props.name
    # bf16: Ampere+ generally; also check torch.cuda.is_bf16_supported()
    bf16 = bool(torch.cuda.is_bf16_supported())
    ok = vram_gb >= min_vram_gb and bf16
    if vram_gb < min_vram_gb:
        messages.append(
            f"VRAM {vram_gb:.1f} GB < required {min_vram_gb:.1f} GB. "
            "Do not fall back to unbenchmarked 4-bit T4."
        )
    if not bf16:
        messages.append("bfloat16 is not supported on this device.")
    if ok:
        messages.append(f"OK: {name} with {vram_gb:.1f} GB VRAM and bfloat16.")
    return HardwareReport(
        ok=ok,
        vram_gb=vram_gb,
        bf16_supported=bf16,
        device_name=name,
        messages=messages,
    )


def rank_positive_genes(
    expression: Mapping[str, float],
    top_k: int = 1000,
) -> list[str]:
    """Return gene symbols ranked high→low among positively expressed genes."""
    positive = [(g, v) for g, v in expression.items() if v > 0]
    positive.sort(key=lambda x: (-x[1], x[0]))
    return [g for g, _ in positive[:top_k]]


def mean_global_prediction_genes(
    control: Mapping[str, float],
    mean_delta_global: Mapping[str, float],
    top_k: int = 1000,
) -> list[str]:
    """Top genes of max(0, ctrl + mean_delta_global), ranked high→low."""
    scores: list[tuple[str, float]] = []
    genes = set(control) | set(mean_delta_global)
    for g in genes:
        val = max(0.0, float(control.get(g, 0.0)) + float(mean_delta_global.get(g, 0.0)))
        if val > 0:
            scores.append((g, val))
    scores.sort(key=lambda x: (-x[1], x[0]))
    return [g for g, _ in scores[:top_k]]


def format_gene_list(genes: Sequence[str]) -> str:
    return " ".join(genes)


def build_cellgemma_prompt(
    *,
    drug_name: str,
    smiles: str,
    dose_um: float,
    source_genes: Sequence[str],
    mean_global_genes: Sequence[str],
    instruction: str = CELLGEMMA_INSTRUCTION,
) -> str:
    """Build the strict user prompt body (without turn wrappers)."""
    dose_str = f"{dose_um:g}"
    body = (
        f"{instruction}\n"
        f"Drug name: {drug_name}\n"
        f"Drug SMILES: {smiles}\n"
        f"Concentration: {dose_str} uM\n"
        f"Source: {format_gene_list(source_genes)}\n"
        f"Mean Global prediction: {format_gene_list(mean_global_genes)}\n"
        f"Target: "
    )
    return body


def wrap_turn_prompt(prompt_body: str) -> str:
    """Wrap with CellGemma turn tokens. Tokenizer: add_special_tokens=False."""
    return f"{TURN_USER_OPEN}{prompt_body}{TURN_USER_CLOSE}"


def parse_residual_tokens(text: str) -> tuple[list[str], list[str]]:
    """Parse ranked +GENE / -GENE residual shift tokens from model output."""
    up = re.findall(r"\+([A-Za-z0-9\-_.]+)", text)
    down = re.findall(r"-([A-Za-z0-9\-_.]+)", text)
    # Prefer tokens that look like gene symbols when both signs appear densely.
    return up, down


def library_size_normalize(
    counts: Mapping[str, float],
    target_sum: float | None = None,
) -> dict[str, float]:
    total = float(sum(max(0.0, v) for v in counts.values()))
    if total <= 0:
        return {g: 0.0 for g in counts}
    scale = (target_sum / total) if target_sum else (1.0 / total)
    return {g: max(0.0, v) * scale for g, v in counts.items()}


def log1p_transform(values: Mapping[str, float]) -> dict[str, float]:
    return {g: math.log1p(max(0.0, v)) for g, v in values.items()}


def compare_control_profiles(
    reconstructed: Mapping[str, float],
    reference: Mapping[str, float],
    *,
    top_k: int = 1000,
) -> dict[str, Any]:
    """Compare reconstructed A549 DMSO pseudobulk vs bundled controls_sample.json."""
    recon_ranked = rank_positive_genes(reconstructed, top_k=top_k)
    ref_ranked = rank_positive_genes(reference, top_k=top_k)
    recon_set = set(recon_ranked)
    ref_set = set(ref_ranked)
    overlap = len(recon_set & ref_set)
    jaccard = overlap / max(1, len(recon_set | ref_set))
    shared = recon_set & ref_set
    # Pearson on shared genes (log1p space recommended by caller)
    if len(shared) < 2:
        pearson = None
    else:
        xs = [float(reconstructed[g]) for g in shared]
        ys = [float(reference[g]) for g in shared]
        pearson = _pearson(xs, ys)
    return {
        "top_k": top_k,
        "overlap": overlap,
        "jaccard": jaccard,
        "pearson": pearson,
        "n_shared": len(shared),
        "ok": jaccard >= 0.5 and (pearson is None or pearson >= 0.7),
    }


def _pearson(xs: Sequence[float], ys: Sequence[float]) -> float | None:
    n = len(xs)
    if n < 2:
        return None
    mx = sum(xs) / n
    my = sum(ys) / n
    num = sum((x - mx) * (y - my) for x, y in zip(xs, ys))
    denx = math.sqrt(sum((x - mx) ** 2 for x in xs))
    deny = math.sqrt(sum((y - my) ** 2 for y in ys))
    if denx == 0 or deny == 0:
        return None
    return num / (denx * deny)


def condition_key(cell_line: str, drug: str, dose_um: float) -> str:
    safe_line = re.sub(r"[^A-Za-z0-9]+", "_", cell_line).strip("_")
    safe_drug = re.sub(r"[^A-Za-z0-9]+", "_", drug).strip("_")
    dose = f"{dose_um:g}".replace(".", "p")
    return f"{safe_line}__{safe_drug}__{dose}uM"


def checkpoint_path(checkpoint_dir: Path, cell_line: str, drug: str, dose_um: float) -> Path:
    return checkpoint_dir / f"{condition_key(cell_line, drug, dose_um)}.json"


def save_condition_checkpoint(
    checkpoint_dir: Path,
    payload: Mapping[str, Any],
) -> Path:
    checkpoint_dir.mkdir(parents=True, exist_ok=True)
    path = checkpoint_path(
        checkpoint_dir,
        str(payload["cell_line"]),
        str(payload["drug"]),
        float(payload["dose_um"]),
    )
    path.write_text(json.dumps(payload, indent=2) + "\n", encoding="utf-8")
    return path


def load_condition_checkpoint(
    checkpoint_dir: Path,
    cell_line: str,
    drug: str,
    dose_um: float,
) -> dict[str, Any] | None:
    path = checkpoint_path(checkpoint_dir, cell_line, drug, dose_um)
    if not path.exists():
        return None
    return json.loads(path.read_text(encoding="utf-8"))


def list_pending_conditions(
    grid: Iterable[DrugCondition],
    checkpoint_dir: Path,
) -> list[DrugCondition]:
    pending: list[DrugCondition] = []
    for cond in grid:
        existing = load_condition_checkpoint(
            checkpoint_dir, cond.cell_line, cond.drug_name, cond.dose_um
        )
        if existing is None or existing.get("status") != "ok":
            pending.append(cond)
    return pending


def default_lean_grid(
    *,
    include_an3_ca: bool = False,
    include_anastrozole: bool = False,
    doses_um: Sequence[float] = (0.05, 0.5, 5.0),
    smiles_by_drug: Mapping[str, str] | None = None,
) -> list[DrugCondition]:
    """4 core lines × 8 drugs × 3 doses (96). Optional toggles for AN3 CA / Anastrozole."""
    lines = ["HEC-1-A", "C-33 A", "BT-474", "HS-578T"]
    if include_an3_ca:
        lines.append("AN3 CA")
    drugs = [
        "Fulvestrant",
        "Palbociclib",
        "Olaparib",
        "Lapatinib",
        "Neratinib",
        "Alpelisib",
        "Paclitaxel",
        "Doxorubicin",
    ]
    if include_anastrozole:
        drugs.append("Anastrozole")
    smiles_map = dict(smiles_by_drug or {})
    out: list[DrugCondition] = []
    for line in lines:
        for drug in drugs:
            for dose in doses_um:
                out.append(
                    DrugCondition(
                        cell_line=line,
                        drug_name=drug,
                        smiles=smiles_map.get(drug, "PLACEHOLDER_SMILES"),
                        dose_um=float(dose),
                    )
                )
    return out


def top_gene_overlap(
    predicted: Sequence[str],
    measured: Sequence[str],
    k: int = 50,
) -> float:
    a = set(list(predicted)[:k])
    b = set(list(measured)[:k])
    if not a and not b:
        return 1.0
    return len(a & b) / max(1, len(a | b))


def pearson_delta(
    predicted_lfc: Mapping[str, float],
    measured_lfc: Mapping[str, float],
) -> float | None:
    shared = set(predicted_lfc) & set(measured_lfc)
    if len(shared) < 2:
        return None
    xs = [float(predicted_lfc[g]) for g in shared]
    ys = [float(measured_lfc[g]) for g in shared]
    return _pearson(xs, ys)


class ExpressionDecoderStub:
    """Lightweight stand-in documenting the official tahoe MLP decode contract.

    On Colab, load ``decoders/tahoe/{config.json, model.safetensors}`` via the
    official CellGemma ExpressionDecoder. This stub only ranks residual tokens
    into placeholder LFC magnitudes for unit tests / dry runs.
    """

    def decode_residuals(
        self,
        up_genes: Sequence[str],
        down_genes: Sequence[str],
        control: Mapping[str, float],
    ) -> dict[str, Any]:
        lfc: dict[str, float] = {}
        for i, g in enumerate(up_genes):
            lfc[g] = max(0.1, 1.0 - i * 0.01)
        for i, g in enumerate(down_genes):
            lfc[g] = -max(0.1, 1.0 - i * 0.01)
        predicted_expr = {
            g: float(control.get(g, 0.0)) + float(lfc.get(g, 0.0)) for g in set(control) | set(lfc)
        }
        return {
            "lfc": lfc,
            "predicted_expression": predicted_expr,
            "top_up": list(up_genes),
            "top_down": list(down_genes),
            "decoder": "stub",
        }


def load_mean_delta_global(path: Path) -> dict[str, float]:
    data = json.loads(path.read_text(encoding="utf-8"))
    if isinstance(data, dict) and "mean_delta_global" in data:
        data = data["mean_delta_global"]
    if not isinstance(data, dict):
        raise ValueError(f"Unexpected mean_delta_global format in {path}")
    return {str(k): float(v) for k, v in data.items()}


def load_controls_sample(path: Path) -> dict[str, dict[str, float]]:
    """Load bundled controls_sample.json keyed by cell line (e.g. A549, K562)."""
    data = json.loads(path.read_text(encoding="utf-8"))
    if not isinstance(data, dict):
        raise ValueError("controls_sample.json must be an object")
    out: dict[str, dict[str, float]] = {}
    for line, profile in data.items():
        if isinstance(profile, dict):
            # Some dumps nest under "expression"
            if "expression" in profile and isinstance(profile["expression"], dict):
                profile = profile["expression"]
            out[str(line)] = {str(k): float(v) for k, v in profile.items()}
    return out

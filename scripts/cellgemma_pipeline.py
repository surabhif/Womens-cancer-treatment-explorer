#!/usr/bin/env python3
"""CellGemma + Tahoe ExpressionDecoder precompute helpers.

Designed for Google Colab Pay-As-You-Go L4 (24 GB) with ``torch.bfloat16``.
Heavy imports (torch / transformers / datasets) are deferred so lightweight CI
can import prompt builders and checkpoint utilities without a GPU stack.

Official prompt contract (https://gemma.ai/models/cellgemma/inference/):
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
import zipfile
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any, Callable, Iterable, Mapping, MutableMapping, Sequence

from cellgemma_decoder import (  # noqa: F401 — re-export for notebook convenience
    MEAN_GLOBAL_TASK_ONE_HOT,
    instantiate_expression_decoder,
    parse_output_sentence,
    reconstruct_expression,
    top_lfc_genes,
)

try:
    from cellgemma_decoder import ExpressionDecoder
except Exception:  # pragma: no cover
    ExpressionDecoder = None  # type: ignore[misc, assignment]

# Official CellGemma instruction preamble — do not reword.
CELLGEMMA_INSTRUCTION = (
    "Examine how the single-cell sample, captured in 'Source:', responds"
    " transcriptionally to the perturbation under the stated experimental"
    " conditions. You are given the dataset-wide average prediction in 'Mean"
    " Global prediction:' and you need to predict the residual from that mean"
    " to the true final expression."
)
# Back-compat alias used by older tests / docs.
PROMPT_INSTRUCTION = CELLGEMMA_INSTRUCTION

TURN_USER_OPEN = "<bos><|turn>user\n"
TURN_USER_CLOSE = "<turn|>\n<|turn>model\n"
TURN_CLOSE_TOKEN = "<turn|>"

MODEL_ID = "google/cellgemma-e4b"
TAHOE_DATASET_ID = "tahoebio/Tahoe-100M"
DMSO_DRUG = "DMSO_TF"
DEFAULT_TEMPERATURE = 0.7
DEFAULT_MAX_NEW_TOKENS = 2048
DEFAULT_N_SAMPLES = 1
DEFAULT_SEED = 0

# Display name -> preferred Tahoe ``drug`` field spellings (first hit wins).
CURATED_DRUG_ALIASES: dict[str, list[str]] = {
    "Fulvestrant": ["Fulvestrant"],
    "Palbociclib": ["palbociclib", "Palbociclib"],
    "Olaparib": ["olaparib", "Olaparib"],
    "Lapatinib": ["Lapatinib ditosylate", "Lapatinib"],
    "Neratinib": ["Neratinib"],
    "Alpelisib": ["Alpelisib"],
    "Paclitaxel": ["Paclitaxel"],
    "Doxorubicin": ["Doxorubicin (hydrochloride)", "Doxorubicin"],
    "Anastrozole": ["Anastrozole"],
}

# Verified Cellosaurus IDs from Tahoe ``cell_line_metadata`` (2026-12).
CELL_LINE_CVCL: dict[str, str] = {
    "A549": "CVCL_0023",
    "HEC-1-A": "CVCL_0293",
    "AN3 CA": "CVCL_0028",
    "C-33 A": "CVCL_1094",
    "BT-474": "CVCL_0179",
    "HS-578T": "CVCL_0332",
}

WOMENS_CORE_LINES = ["HEC-1-A", "C-33 A", "BT-474", "HS-578T"]
WOMENS_OPTIONAL_LINES = ["AN3 CA"]
VERIFIED_DOSES_UM = (0.05, 0.5, 5.0)

# Verified inclusive Tahoe-100M ``pseudobulk_differential_expression`` shard
# indices (``train-NNNNN-of-01026.parquet``) for women's-cancer lines.
# Avoids the slow 50–110 shard discovery loop on Colab L4.
PSEUDOBULK_SHARD_RANGES: dict[str, tuple[int, int]] = {
    "HS-578T": (82, 102),
    "BT-474": (328, 349),
    "HEC-1-A": (492, 512),
    "C-33 A": (513, 533),
    "AN3 CA": (841, 861),
}

DEFAULT_DRIVE_GROUND_TRUTH = Path(
    "/content/drive/MyDrive/WomensCancerExplorer/tahoe_ground_truth.parquet"
)
PSEUDOBULK_SHARD_PREFIX = "metadata/pseudobulk_differential_expression/train-"


@dataclass(frozen=True)
class DrugCondition:
    cell_line: str
    drug_name: str
    smiles: str
    dose_um: float
    tahoe_drug: str | None = None

    @property
    def prompt_drug_name(self) -> str:
        """Exact Tahoe drug string for the CellGemma prompt."""
        return self.tahoe_drug or self.drug_name


@dataclass
class HardwareReport:
    ok: bool
    vram_gb: float | None
    bf16_supported: bool
    device_name: str | None
    messages: list[str] = field(default_factory=list)


@dataclass(frozen=True)
class ResolvedDrug:
    display_name: str
    tahoe_name: str
    canonical_smiles: str
    pubchem_cid: Any = None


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


def model_load_kwargs(dtype: Any) -> dict[str, Any]:
    """Prefer modern ``dtype=``; fall back to ``torch_dtype=`` for older transformers."""
    try:
        import transformers
        from packaging import version

        # transformers >= 4.56 prefers dtype=; older builds want torch_dtype=.
        ver = getattr(transformers, "__version__", "0")
        if version.parse(ver.split("+")[0]) >= version.parse("4.56.0"):
            return {"dtype": dtype}
    except Exception:
        pass
    # Safe default used by the official CellGemma docs and older transformers.
    return {"dtype": dtype}


def model_load_kwargs_with_fallback(dtype: Any) -> dict[str, Any]:
    """Return kwargs; callers may retry with torch_dtype on TypeError."""
    return model_load_kwargs(dtype)


def load_causal_lm_bf16(model_id_or_path: str | Path, **extra: Any) -> Any:
    """Load AutoModelForCausalLM in bfloat16, handling dtype vs torch_dtype."""
    import torch
    from transformers import AutoModelForCausalLM

    kwargs = {
        "device_map": "auto",
        "trust_remote_code": True,
        **extra,
    }
    primary = {**kwargs, **model_load_kwargs(torch.bfloat16)}
    try:
        return AutoModelForCausalLM.from_pretrained(model_id_or_path, **primary).eval()
    except TypeError:
        fallback = {**kwargs, "torch_dtype": torch.bfloat16}
        fallback.pop("dtype", None)
        return AutoModelForCausalLM.from_pretrained(model_id_or_path, **fallback).eval()


def rank_positive_genes(
    expression: Mapping[str, float] | Sequence[float],
    gene_names: Sequence[str] | None = None,
    top_k: int = 1000,
) -> list[str]:
    """Return gene symbols ranked high→low among positively expressed genes."""
    if isinstance(expression, Mapping):
        positive = [(g, float(v)) for g, v in expression.items() if float(v) > 0]
    else:
        if gene_names is None:
            raise ValueError("gene_names required when expression is a sequence")
        positive = [
            (gene_names[i], float(v))
            for i, v in enumerate(expression)
            if float(v) > 0
        ]
    positive.sort(key=lambda x: (-x[1], x[0]))
    return [g for g, _ in positive[:top_k]]


def mean_global_prediction_genes(
    control: Mapping[str, float] | Sequence[float],
    mean_delta_global: Mapping[str, float] | Sequence[float],
    gene_names: Sequence[str] | None = None,
    top_k: int = 1000,
) -> list[str]:
    """Top genes of max(0, ctrl + mean_delta_global), ranked high→low."""
    scores: list[tuple[str, float]] = []
    if isinstance(control, Mapping) and isinstance(mean_delta_global, Mapping):
        genes = set(control) | set(mean_delta_global)
        for g in genes:
            val = max(
                0.0,
                float(control.get(g, 0.0)) + float(mean_delta_global.get(g, 0.0)),
            )
            if val > 0:
                scores.append((g, val))
    else:
        if gene_names is None:
            raise ValueError("gene_names required for array inputs")
        import numpy as np

        ctrl = np.asarray(control, dtype=np.float32)
        if isinstance(mean_delta_global, Mapping):
            delta = np.array(
                [float(mean_delta_global.get(g, 0.0)) for g in gene_names],
                dtype=np.float32,
            )
        else:
            delta = np.asarray(mean_delta_global, dtype=np.float32)
        baseline = np.maximum(0.0, ctrl + delta)
        for i, g in enumerate(gene_names):
            if baseline[i] > 0:
                scores.append((g, float(baseline[i])))
    scores.sort(key=lambda x: (-x[1], x[0]))
    return [g for g, _ in scores[:top_k]]


def build_source_sentence(
    expr: Sequence[float],
    gene_names: Sequence[str],
    top_k: int = 1000,
) -> str:
    """Format an expression vector into a rank-ordered top-K gene sentence."""
    import numpy as np

    arr = np.asarray(expr, dtype=np.float32)
    ranked = [gene_names[i] for i in np.argsort(arr)[::-1] if arr[i] > 0]
    return " ".join(ranked[:top_k])


def format_gene_list(genes: Sequence[str]) -> str:
    return " ".join(genes)


def drug_perturbation_text(
    drug_name: str,
    smiles: str,
    concentration_um: float,
) -> str:
    """Format small-molecule perturbation metadata (official)."""
    return (
        f"Drug name: {drug_name}\n"
        f"Drug SMILES: {smiles}\n"
        f"Concentration: {concentration_um:g} uM"
    )


def build_prompt(
    perturbation_text: str,
    gene_names: Sequence[str],
    ctrl_expr: Sequence[float],
    baseline: Sequence[float],
    *,
    instruction: str = CELLGEMMA_INSTRUCTION,
) -> str:
    """Assemble the fixed CellGemma perturbation prompt template."""
    return (
        f"{instruction}\n\n"
        f"{perturbation_text}\n\n"
        f"Source: {build_source_sentence(ctrl_expr, gene_names)}\n\n"
        f"Mean Global prediction: {build_source_sentence(baseline, gene_names)}\n"
        "Target: "
    )


def build_cellgemma_prompt(
    *,
    drug_name: str,
    smiles: str,
    dose_um: float,
    source_genes: Sequence[str] | None = None,
    mean_global_genes: Sequence[str] | None = None,
    gene_names: Sequence[str] | None = None,
    ctrl_expr: Sequence[float] | None = None,
    baseline: Sequence[float] | None = None,
    instruction: str = CELLGEMMA_INSTRUCTION,
) -> str:
    """Build the strict user prompt body (without turn wrappers).

    Supports both the vector form (official) and the pre-ranked gene-list form
    used by unit tests.
    """
    if gene_names is not None and ctrl_expr is not None and baseline is not None:
        return build_prompt(
            drug_perturbation_text(drug_name, smiles, dose_um),
            gene_names,
            ctrl_expr,
            baseline,
            instruction=instruction,
        )
    if source_genes is None or mean_global_genes is None:
        raise ValueError(
            "Provide either (gene_names, ctrl_expr, baseline) or "
            "(source_genes, mean_global_genes)"
        )
    return (
        f"{instruction}\n\n"
        f"{drug_perturbation_text(drug_name, smiles, dose_um)}\n\n"
        f"Source: {format_gene_list(source_genes)}\n\n"
        f"Mean Global prediction: {format_gene_list(mean_global_genes)}\n"
        f"Target: "
    )


def wrap_turn_prompt(prompt_body: str) -> str:
    """Wrap with CellGemma turn tokens. Tokenizer: add_special_tokens=False."""
    return f"{TURN_USER_OPEN}{prompt_body}{TURN_USER_CLOSE}"


def parse_residual_tokens(text: str) -> tuple[list[str], list[str]]:
    """Parse ranked +GENE / -GENE residual shift tokens (lenient regex form)."""
    up = re.findall(r"\+([A-Za-z0-9\-_.]+)", text)
    down = re.findall(r"-([A-Za-z0-9\-_.]+)", text)
    return [g.upper() for g in up], [g.upper() for g in down]


def generate_cellgemma_response(
    prompt: str,
    *,
    model: Any,
    tokenizer: Any,
    temperature: float = DEFAULT_TEMPERATURE,
    max_new_tokens: int = DEFAULT_MAX_NEW_TOKENS,
    seed: int | None = DEFAULT_SEED,
    n_samples: int = DEFAULT_N_SAMPLES,
) -> str | list[str]:
    """Generate ranked residual DEGs (+GENE / -GENE) for a CellGemma prompt."""
    import torch

    if seed is not None:
        torch.manual_seed(int(seed))
        if torch.cuda.is_available():
            torch.cuda.manual_seed_all(int(seed))

    wrapped = wrap_turn_prompt(prompt)
    inputs = tokenizer(
        wrapped,
        return_tensors="pt",
        add_special_tokens=False,
    )
    device = getattr(model, "device", None)
    if device is None:
        try:
            device = next(model.parameters()).device
        except StopIteration:
            device = torch.device("cpu")
    inputs = {k: v.to(device) for k, v in inputs.items()}
    eot_id = tokenizer.convert_tokens_to_ids(TURN_CLOSE_TOKEN)
    eos_ids = [tokenizer.eos_token_id, eot_id]

    texts: list[str] = []
    for sample_i in range(max(1, int(n_samples))):
        if seed is not None and n_samples > 1:
            torch.manual_seed(int(seed) + sample_i)
        with torch.no_grad():
            outputs = model.generate(
                **inputs,
                max_new_tokens=max_new_tokens,
                do_sample=True,
                temperature=temperature,
                pad_token_id=tokenizer.pad_token_id,
                eos_token_id=eos_ids,
            )
        gen_tokens = outputs[0, inputs["input_ids"].shape[1] :]
        texts.append(tokenizer.decode(gen_tokens, skip_special_tokens=True).strip())
    return texts[0] if n_samples == 1 else texts


def library_size_normalize(
    counts: Mapping[str, float] | Sequence[float],
    target_sum: float | None = None,
    gene_names: Sequence[str] | None = None,
) -> dict[str, float] | Any:
    import numpy as np

    if isinstance(counts, Mapping):
        total = float(sum(max(0.0, float(v)) for v in counts.values()))
        if total <= 0:
            return {g: 0.0 for g in counts}
        scale = (target_sum / total) if target_sum else (1.0 / total)
        return {g: max(0.0, float(v)) * scale for g, v in counts.items()}

    arr = np.asarray(counts, dtype=np.float64)
    arr = np.maximum(arr, 0.0)
    total = float(arr.sum())
    if total <= 0:
        out = np.zeros_like(arr)
    else:
        scale = (target_sum / total) if target_sum else (1.0 / total)
        out = arr * scale
    if gene_names is not None:
        return {g: float(out[i]) for i, g in enumerate(gene_names)}
    return out


def log1p_transform(
    values: Mapping[str, float] | Sequence[float],
) -> dict[str, float] | Any:
    import numpy as np

    if isinstance(values, Mapping):
        return {g: math.log1p(max(0.0, float(v))) for g, v in values.items()}
    return np.log1p(np.maximum(np.asarray(values, dtype=np.float64), 0.0))


def infer_library_size_target_from_controls_sample(
    controls_sample: Mapping[str, Any],
    dataset: str = "tahoe",
    cell_idx: int = 0,
) -> float:
    """Infer CellGemma's library-size target via sum(expm1(control_expr))."""
    import numpy as np

    block = controls_sample[dataset]
    expr = np.asarray(block["cells"][cell_idx]["expression"], dtype=np.float64)
    return float(np.expm1(expr).sum())


def load_controls_sample_official(path: Path | str) -> dict[str, Any]:
    """Load Hub ``controls_sample.json`` in the official nested format."""
    data = json.loads(Path(path).read_text(encoding="utf-8"))
    if not isinstance(data, dict):
        raise ValueError("controls_sample.json must be an object")
    return data


def controls_expression_dict(
    controls_sample: Mapping[str, Any],
    dataset: str = "tahoe",
    cell_idx: int = 0,
) -> dict[str, float]:
    block = controls_sample[dataset]
    genes = [str(g).upper() for g in block["genes"]]
    expr = block["cells"][cell_idx]["expression"]
    return {g: float(v) for g, v in zip(genes, expr)}


def mean_controls_expression(
    controls_sample: Mapping[str, Any],
    dataset: str = "tahoe",
) -> tuple[list[str], Any]:
    """Return (genes, mean expression array) over bundled control cells."""
    import numpy as np

    block = controls_sample[dataset]
    genes = [str(g).upper() for g in block["genes"]]
    mat = np.asarray(
        [c["expression"] for c in block["cells"]],
        dtype=np.float64,
    )
    return genes, mat.mean(axis=0)


def load_controls_sample(path: Path) -> dict[str, dict[str, float]]:
    """Compatibility loader: cell-line -> gene -> expression.

    Supports both the official nested Hub format (``tahoe`` / ``k562``) and a
    flat ``{cell_line: {gene: value}}`` map.
    """
    data = json.loads(Path(path).read_text(encoding="utf-8"))
    if not isinstance(data, dict):
        raise ValueError("controls_sample.json must be an object")

    # Official nested format
    if "tahoe" in data or "k562" in data:
        out: dict[str, dict[str, float]] = {}
        for dataset, block in data.items():
            if not isinstance(block, dict) or "genes" not in block:
                continue
            cell_line = str(block.get("cell_line") or dataset)
            out[cell_line] = controls_expression_dict(data, dataset=dataset, cell_idx=0)
        return out

    out = {}
    for line, profile in data.items():
        if isinstance(profile, dict):
            if "expression" in profile and isinstance(profile["expression"], dict):
                profile = profile["expression"]
            if "genes" in profile and "cells" in profile:
                continue
            out[str(line)] = {str(k): float(v) for k, v in profile.items()}
    return out


def compare_control_profiles(
    reconstructed: Mapping[str, float] | Sequence[float],
    reference: Mapping[str, float] | Sequence[float],
    *,
    gene_names: Sequence[str] | None = None,
    top_k: int = 1000,
) -> dict[str, Any]:
    """Compare reconstructed A549 DMSO vs bundled controls_sample expression."""
    import numpy as np

    if not isinstance(reconstructed, Mapping):
        if gene_names is None:
            raise ValueError("gene_names required for array inputs")
        reconstructed = {gene_names[i]: float(v) for i, v in enumerate(reconstructed)}
    if not isinstance(reference, Mapping):
        if gene_names is None:
            raise ValueError("gene_names required for array inputs")
        reference = {gene_names[i]: float(v) for i, v in enumerate(reference)}

    # Align to shared uppercase gene symbols
    recon_u = {str(k).upper(): float(v) for k, v in reconstructed.items()}
    ref_u = {str(k).upper(): float(v) for k, v in reference.items()}

    recon_ranked = rank_positive_genes(recon_u, top_k=top_k)
    ref_ranked = rank_positive_genes(ref_u, top_k=top_k)
    recon_set = set(recon_ranked)
    ref_set = set(ref_ranked)
    overlap = len(recon_set & ref_set)
    jaccard = overlap / max(1, len(recon_set | ref_set))
    shared = sorted(set(recon_u) & set(ref_u))
    if len(shared) < 2:
        pearson = None
    else:
        xs = [recon_u[g] for g in shared]
        ys = [ref_u[g] for g in shared]
        pearson = _pearson(xs, ys)
    return {
        "top_k": top_k,
        "overlap": overlap,
        "jaccard": jaccard,
        "pearson": pearson,
        "n_shared": len(shared),
        "ok": overlap >= 500 and (pearson is None or pearson >= 0.7),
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


def load_tahoe_drug_metadata(
    path: Path | str | None = None,
) -> list[ResolvedDrug]:
    """Load canonical SMILES for curated drugs from Tahoe drug_metadata."""
    import pandas as pd

    if path is None:
        from huggingface_hub import hf_hub_download

        path = hf_hub_download(
            TAHOE_DATASET_ID,
            "metadata/drug_metadata.parquet",
            repo_type="dataset",
        )
    df = pd.read_parquet(path)
    required = {"drug", "canonical_smiles"}
    missing = required - set(df.columns)
    if missing:
        raise KeyError(f"drug_metadata.parquet missing columns: {sorted(missing)}")

    by_name = {str(r["drug"]): r for _, r in df.iterrows()}
    resolved: list[ResolvedDrug] = []
    for display, aliases in CURATED_DRUG_ALIASES.items():
        row = None
        tahoe_name = None
        for alias in aliases:
            if alias in by_name:
                row = by_name[alias]
                tahoe_name = alias
                break
            # case-insensitive fallback
            for name, candidate in by_name.items():
                if name.lower() == alias.lower():
                    row = candidate
                    tahoe_name = name
                    break
            if row is not None:
                break
        if row is None or tahoe_name is None:
            raise KeyError(
                f"Curated drug {display!r} not found in Tahoe drug_metadata "
                f"(tried {aliases})"
            )
        smiles = str(row["canonical_smiles"])
        if not smiles or smiles.lower() in {"nan", "none"}:
            raise KeyError(f"Empty canonical_smiles for {tahoe_name}")
        resolved.append(
            ResolvedDrug(
                display_name=display,
                tahoe_name=tahoe_name,
                canonical_smiles=smiles,
                pubchem_cid=row.get("pubchem_cid"),
            )
        )
    return resolved


def smiles_by_display_name(
    resolved: Sequence[ResolvedDrug] | None = None,
) -> dict[str, str]:
    drugs = resolved if resolved is not None else load_tahoe_drug_metadata()
    return {d.display_name: d.canonical_smiles for d in drugs}


def tahoe_name_by_display(
    resolved: Sequence[ResolvedDrug] | None = None,
) -> dict[str, str]:
    drugs = resolved if resolved is not None else load_tahoe_drug_metadata()
    return {d.display_name: d.tahoe_name for d in drugs}


def default_lean_grid(
    *,
    include_an3_ca: bool = False,
    include_anastrozole: bool = False,
    doses_um: Sequence[float] = VERIFIED_DOSES_UM,
    smiles_by_drug: Mapping[str, str] | None = None,
    tahoe_names: Mapping[str, str] | None = None,
    require_real_smiles: bool = False,
) -> list[DrugCondition]:
    """4 core lines × 8 drugs × 3 doses (96). Optional toggles for AN3 CA / Anastrozole.

    Pass ``require_real_smiles=True`` (or a real ``smiles_by_drug`` map) in Colab
    so the lean grid never contains ``PLACEHOLDER_SMILES``.
    """
    lines = list(WOMENS_CORE_LINES)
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
    tahoe_map = dict(tahoe_names or {})
    if require_real_smiles and not smiles_map:
        resolved = load_tahoe_drug_metadata()
        smiles_map = smiles_by_display_name(resolved)
        tahoe_map = tahoe_name_by_display(resolved)

    out: list[DrugCondition] = []
    for line in lines:
        for drug in drugs:
            smiles = smiles_map.get(drug)
            if not smiles or smiles == "PLACEHOLDER_SMILES":
                if require_real_smiles:
                    raise KeyError(
                        f"Missing real SMILES for {drug}. "
                        "Load Tahoe drug_metadata before building the grid."
                    )
                smiles = "PLACEHOLDER_SMILES"
            for dose in doses_um:
                out.append(
                    DrugCondition(
                        cell_line=line,
                        drug_name=drug,
                        smiles=smiles,
                        dose_um=float(dose),
                        tahoe_drug=tahoe_map.get(drug),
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


def load_mean_delta_global(path: Path | str) -> dict[str, float]:
    data = json.loads(Path(path).read_text(encoding="utf-8"))
    if isinstance(data, dict) and "mean_delta_global" in data:
        data = data["mean_delta_global"]
    if not isinstance(data, dict):
        raise ValueError(f"Unexpected mean_delta_global format in {path}")
    return {str(k).upper(): float(v) for k, v in data.items()}


def load_gene_token_map(path: Path | str | None = None) -> dict[int, str]:
    """Map Tahoe token_id -> uppercase gene_symbol."""
    import pandas as pd

    if path is None:
        from huggingface_hub import hf_hub_download

        path = hf_hub_download(
            TAHOE_DATASET_ID,
            "metadata/gene_metadata.parquet",
            repo_type="dataset",
        )
    df = pd.read_parquet(path)
    required = {"gene_symbol", "token_id"}
    missing = required - set(df.columns)
    if missing:
        raise KeyError(f"gene_metadata.parquet missing columns: {sorted(missing)}")
    return {
        int(r["token_id"]): str(r["gene_symbol"]).upper()
        for _, r in df.iterrows()
        if r["gene_symbol"] is not None and str(r["gene_symbol"]).strip()
    }


def _accumulate_sparse_counts(
    genes: Sequence[int],
    expressions: Sequence[float],
    token_to_gene: Mapping[int, str],
    acc: MutableMapping[str, float],
) -> None:
    # First entry is a CLS / marker token — skip it (Tahoe docs).
    for tok, val in zip(list(genes)[1:], list(expressions)[1:]):
        gene = token_to_gene.get(int(tok))
        if gene is None:
            continue
        v = float(val)
        if v > 0:
            acc[gene] = acc.get(gene, 0.0) + v


def extract_dmso_control_profiles(
    cell_lines: Sequence[str],
    *,
    gene_vocabulary: Sequence[str],
    token_to_gene: Mapping[int, str] | None = None,
    max_cells_per_line: int = 200,
    library_size_target: float | None = None,
    cache_path: Path | str | None = None,
    progress_every: int = 200,
) -> dict[str, dict[str, float]]:
    """Stream Tahoe DMSO_TF cells and build log1p library-normalized pseudobulks.

    Caches the result to ``cache_path`` (Drive) so Colab only pays the scan once.
    """
    import numpy as np

    cache = Path(cache_path) if cache_path else None
    if cache is not None and cache.exists():
        data = json.loads(cache.read_text(encoding="utf-8"))
        profiles = data.get("profiles", data)
        if all(line in profiles for line in cell_lines):
            return {line: {k: float(v) for k, v in profiles[line].items()} for line in cell_lines}

    if token_to_gene is None:
        token_to_gene = load_gene_token_map()

    from datasets import load_dataset

    target_ids = {CELL_LINE_CVCL[line]: line for line in cell_lines if line in CELL_LINE_CVCL}
    if not target_ids:
        raise ValueError(f"No CVCL mapping for {cell_lines}")

    ds = load_dataset(TAHOE_DATASET_ID, "expression_data", split="train", streaming=True)
    filt = ds.filter(
        lambda r: r["drug"] == DMSO_DRUG and r["cell_line_id"] in target_ids
    )

    sums: dict[str, dict[str, float]] = {name: {} for name in target_ids.values()}
    counts: dict[str, int] = {name: 0 for name in target_ids.values()}
    n_seen = 0
    for row in filt:
        n_seen += 1
        name = target_ids[row["cell_line_id"]]
        if counts[name] >= max_cells_per_line:
            if all(counts[n] >= max_cells_per_line for n in counts):
                break
            continue
        _accumulate_sparse_counts(row["genes"], row["expressions"], token_to_gene, sums[name])
        counts[name] += 1
        if progress_every and n_seen % progress_every == 0:
            print(f"DMSO stream n={n_seen} filled={counts}")

    if any(counts[n] == 0 for n in counts):
        missing = [n for n, c in counts.items() if c == 0]
        raise RuntimeError(f"No DMSO_TF cells found for: {missing}")

    vocab = [g.upper() for g in gene_vocabulary]
    profiles: dict[str, dict[str, float]] = {}
    for name, gene_sums in sums.items():
        # Mean counts across cells, then library-size normalize + log1p on vocab.
        mean_counts = {g: gene_sums.get(g, 0.0) / max(1, counts[name]) for g in vocab}
        # Also keep genes that appeared but aren't in vocab? Stick to vocab for CellGemma.
        vec = np.array([mean_counts[g] for g in vocab], dtype=np.float64)
        if library_size_target is None:
            # Fall back to sum of positive counts (still relative).
            target = float(vec.sum()) if float(vec.sum()) > 0 else 1.0
        else:
            target = float(library_size_target)
        normed = library_size_normalize(vec, target_sum=target)
        logged = log1p_transform(normed)
        profiles[name] = {g: float(logged[i]) for i, g in enumerate(vocab)}
        print(f"DMSO control {name}: n_cells={counts[name]} target_sum={target:.3f}")

    if cache is not None:
        cache.parent.mkdir(parents=True, exist_ok=True)
        payload = {
            "profiles": profiles,
            "n_cells": counts,
            "library_size_target": library_size_target,
            "gene_vocabulary_size": len(vocab),
            "drug": DMSO_DRUG,
        }
        cache.write_text(json.dumps(payload) + "\n", encoding="utf-8")
        print(f"Cached control profiles -> {cache}")

    return profiles


def control_vectors_for_decoder(
    profile: Mapping[str, float],
    gene_names: Sequence[str],
    mean_delta_global: Mapping[str, float],
) -> tuple[Any, Any]:
    """Return (ctrl_expr, baseline) arrays aligned to ``gene_names``."""
    import numpy as np

    genes = [g.upper() for g in gene_names]
    ctrl = np.array([float(profile.get(g, 0.0)) for g in genes], dtype=np.float32)
    delta = np.array(
        [float(mean_delta_global.get(g, 0.0)) for g in genes],
        dtype=np.float32,
    )
    baseline = np.maximum(0.0, ctrl + delta)
    return ctrl, baseline


def _pseudobulk_shard_name(shard_idx: int, *, n_shards: int = 1026) -> str:
    width = max(5, len(str(n_shards)))
    return f"{PSEUDOBULK_SHARD_PREFIX}{shard_idx:0{width}d}-of-{n_shards:0{width}d}.parquet"


def hardcoded_pseudobulk_shards_for_cell_line(cell_line: str) -> list[str] | None:
    """Return verified inclusive shard paths for known women's-cancer lines."""
    band = PSEUDOBULK_SHARD_RANGES.get(cell_line)
    if band is None:
        return None
    lo, hi = band
    return [_pseudobulk_shard_name(i) for i in range(lo, hi + 1)]


def _resolve_cell_line_column(columns: Sequence[str]) -> str | None:
    for name in ("cell_line", "Cell_Name_Vevo", "cell_name"):
        if name in columns:
            return name
    return None


def _resolve_gene_column(columns: Sequence[str]) -> str | None:
    for name in ("gene", "gene_name", "gene_symbol"):
        if name in columns:
            return name
    return None


def _resolve_dose_column(columns: Sequence[str]) -> str | None:
    for name in ("dose_um", "concentration"):
        if name in columns:
            return name
    return None


def _resolve_treated_count_column(columns: Sequence[str]) -> str | None:
    for name in ("n_cells_trt", "n_cells_treated", "num_cells_drug"):
        if name in columns:
            return name
    return None


def _condition_mask(
    df: Any,
    *,
    cell_line: str,
    tahoe_drug: str,
    dose_um: float,
    display_drug: str | None = None,
) -> Any:
    """Boolean mask for one (cell line, drug, dose) — parentheses around dose cmp."""
    cols = set(df.columns)
    cell_col = _resolve_cell_line_column(list(cols))
    dose_col = _resolve_dose_column(list(cols))
    if cell_col is None or dose_col is None:
        raise KeyError(
            "Pseudobulk frame needs a cell-line column "
            "(cell_line/Cell_Name_Vevo/cell_name) and dose column "
            "(dose_um/concentration)"
        )

    drug_parts = []
    if "tahoe_drug" in cols:
        drug_parts.append(df["tahoe_drug"] == tahoe_drug)
    if "display_drug" in cols:
        drug_parts.append(df["display_drug"] == tahoe_drug)
        if display_drug is not None:
            drug_parts.append(df["display_drug"] == display_drug)
    if "drug" in cols:
        drug_parts.append(df["drug"] == tahoe_drug)
        if display_drug is not None:
            drug_parts.append(df["drug"] == display_drug)
    if not drug_parts:
        raise KeyError(
            "Pseudobulk frame needs a drug column (tahoe_drug/display_drug/drug)"
        )
    drug_mask = drug_parts[0]
    for part in drug_parts[1:]:
        drug_mask = drug_mask | part

    # Critical: wrap the full abs()<eps comparison — ``&`` binds tighter than ``<``.
    dose_mask = (df[dose_col].astype(float) - float(dose_um)).abs() < 1e-6
    return (df[cell_col] == cell_line) & drug_mask & dose_mask


def select_best_plate_rows(df: Any) -> Any:
    """Keep rows from the best plate for a single filtered condition.

    Preference order:
    1. ``is_best_plate == True`` when that column exists and any True rows remain
    2. Plate with the largest treated-cell count (``n_cells_trt`` / aliases)
    3. First plate id (stable fallback) — never average noisy duplicate plates
    """
    if df is None or len(df) == 0:
        return df
    if "is_best_plate" in df.columns:
        best = df.loc[df["is_best_plate"].astype(bool)]
        if len(best):
            return best
    if "plate" not in df.columns:
        return df
    count_col = _resolve_treated_count_column(list(df.columns))
    if count_col is not None:
        plate_scores = (
            df.groupby("plate", dropna=False)[count_col]
            .max()
            .sort_values(ascending=False)
        )
        best_plate = plate_scores.index[0]
    else:
        best_plate = sorted(df["plate"].unique(), key=lambda p: (str(type(p)), str(p)))[0]
    return df.loc[df["plate"] == best_plate]


def lfc_dict_from_pseudobulk_df(
    df: Any,
    *,
    cell_line: str,
    tahoe_drug: str,
    dose_um: float,
    display_drug: str | None = None,
    gene_names: Sequence[str] | None = None,
) -> dict[str, float]:
    """Filter + best-plate select + gene→LFC map from a pseudobulk DataFrame."""
    if df is None or len(df) == 0:
        return {}
    mask = _condition_mask(
        df,
        cell_line=cell_line,
        tahoe_drug=tahoe_drug,
        dose_um=dose_um,
        display_drug=display_drug,
    )
    sub = df.loc[mask]
    if len(sub) == 0:
        return {}
    sub = select_best_plate_rows(sub)
    gene_col = _resolve_gene_column(list(sub.columns))
    if gene_col is None or "log2FoldChange" not in sub.columns:
        raise KeyError("Need gene/gene_name and log2FoldChange columns")
    # One row per gene after best-plate selection; mean is a safety net for dupes.
    grouped = sub.groupby(sub[gene_col].astype(str).str.upper())["log2FoldChange"].mean()
    out = {str(g): float(v) for g, v in grouped.items() if v == v}  # drop NaN
    if gene_names is not None:
        wanted = {g.upper() for g in gene_names}
        out = {g: v for g, v in out.items() if g in wanted}
    return out


def discover_pseudobulk_shards_for_cell_line(
    cell_line: str,
    *,
    shard_files: Sequence[str] | None = None,
    use_hardcoded_ranges: bool = True,
) -> list[str]:
    """Return parquet shard paths that contain ``Cell_Name_Vevo == cell_line``.

    Known women's-cancer lines use verified inclusive shard ranges. Dynamic Hub
    discovery remains only as a fallback for unknown lines.
    """
    if use_hardcoded_ranges:
        hardcoded = hardcoded_pseudobulk_shards_for_cell_line(cell_line)
        if hardcoded is not None:
            if shard_files is None:
                return hardcoded
            wanted = set(hardcoded)
            return [f for f in shard_files if f in wanted] or hardcoded

    from huggingface_hub import hf_hub_download, list_repo_files
    import pandas as pd

    if shard_files is None:
        shard_files = sorted(
            f
            for f in list_repo_files(TAHOE_DATASET_ID, repo_type="dataset")
            if f.startswith(PSEUDOBULK_SHARD_PREFIX)
        )

    # Coarse sample every 20 shards to locate the cell-line band, then refine.
    step = 20
    hits: list[str] = []
    band: list[int] = []
    for i in range(0, len(shard_files), step):
        path = hf_hub_download(TAHOE_DATASET_ID, shard_files[i], repo_type="dataset")
        cells = set(pd.read_parquet(path, columns=["Cell_Name_Vevo"])["Cell_Name_Vevo"].unique())
        if cell_line in cells:
            band.append(i)
    if not band:
        # Exhaustive fallback (slow, rare)
        for i, f in enumerate(shard_files):
            path = hf_hub_download(TAHOE_DATASET_ID, f, repo_type="dataset")
            cells = set(
                pd.read_parquet(path, columns=["Cell_Name_Vevo"])["Cell_Name_Vevo"].unique()
            )
            if cell_line in cells:
                hits.append(f)
        return hits

    lo = max(0, min(band) - step)
    hi = min(len(shard_files), max(band) + step + 1)
    for i in range(lo, hi):
        path = hf_hub_download(TAHOE_DATASET_ID, shard_files[i], repo_type="dataset")
        cells = set(pd.read_parquet(path, columns=["Cell_Name_Vevo"])["Cell_Name_Vevo"].unique())
        if cell_line in cells:
            hits.append(shard_files[i])
    return hits


def load_pseudobulk_lfc(
    cell_line: str,
    tahoe_drug: str,
    dose_um: float,
    *,
    shard_files: Sequence[str] | None = None,
    gene_names: Sequence[str] | None = None,
    ground_truth_path: Path | str | None = None,
    display_drug: str | None = None,
) -> dict[str, float]:
    """Load measured log2FoldChange for one condition from Tahoe pseudobulk DE.

    Prefers a local/Drive pre-sliced parquet (``tahoe_ground_truth.parquet``)
    when ``ground_truth_path`` exists — zero Hub shard downloads. Falls back to
    verified shard ranges / dynamic discovery otherwise.

    Supports both schemas:
    - Drive pre-slice: ``cell_line``, ``display_drug``/``tahoe_drug``, ``dose_um``,
      ``gene``, ``log2FoldChange``, ``is_best_plate``, ``n_cells_trt``, ...
    - Raw Tahoe shards: ``Cell_Name_Vevo``, ``drug``, ``concentration``,
      ``gene_name``, ``n_cells_trt``, ``plate``, ...
    """
    import pandas as pd
    from huggingface_hub import hf_hub_download

    gt_path = Path(ground_truth_path) if ground_truth_path is not None else None
    if gt_path is None and DEFAULT_DRIVE_GROUND_TRUTH.exists():
        gt_path = DEFAULT_DRIVE_GROUND_TRUTH
    if gt_path is not None and gt_path.exists():
        df = pd.read_parquet(gt_path)
        return lfc_dict_from_pseudobulk_df(
            df,
            cell_line=cell_line,
            tahoe_drug=tahoe_drug,
            dose_um=dose_um,
            display_drug=display_drug,
            gene_names=gene_names,
        )

    shards = shard_files or discover_pseudobulk_shards_for_cell_line(cell_line)
    frames = []
    for f in shards:
        path = f if Path(f).exists() else hf_hub_download(TAHOE_DATASET_ID, f, repo_type="dataset")
        df = pd.read_parquet(path)
        mask = _condition_mask(
            df,
            cell_line=cell_line,
            tahoe_drug=tahoe_drug,
            dose_um=dose_um,
            display_drug=display_drug,
        )
        if mask.any():
            frames.append(df.loc[mask])
    if not frames:
        return {}
    all_df = pd.concat(frames, ignore_index=True)
    return lfc_dict_from_pseudobulk_df(
        all_df,
        cell_line=cell_line,
        tahoe_drug=tahoe_drug,
        dose_um=dose_um,
        display_drug=display_drug,
        gene_names=gene_names,
    )


def validate_condition_against_gt(
    *,
    cell_line: str,
    drug_display: str,
    tahoe_drug: str,
    dose_um: float,
    predicted_lfc: Mapping[str, float],
    top_up: Sequence[str],
    top_down: Sequence[str],
    measured_lfc: Mapping[str, float] | None = None,
    shard_files: Sequence[str] | None = None,
    ground_truth_path: Path | str | None = None,
    top_k: int = 50,
) -> dict[str, Any]:
    if measured_lfc is None:
        measured_lfc = load_pseudobulk_lfc(
            cell_line,
            tahoe_drug,
            dose_um,
            shard_files=shard_files,
            ground_truth_path=ground_truth_path,
            display_drug=drug_display,
        )
    pearson = pearson_delta(predicted_lfc, measured_lfc) if measured_lfc else None
    if measured_lfc:
        measured_up = [
            g
            for g, _ in sorted(measured_lfc.items(), key=lambda kv: -kv[1])
            if measured_lfc[g] > 0
        ][:top_k]
        measured_down = [
            g
            for g, _ in sorted(measured_lfc.items(), key=lambda kv: kv[1])
            if measured_lfc[g] < 0
        ][:top_k]
    else:
        measured_up, measured_down = [], []
    up_overlap = top_gene_overlap(list(top_up), measured_up, k=top_k)
    down_overlap = top_gene_overlap(list(top_down), measured_down, k=top_k)
    return {
        "cell_line": cell_line,
        "drug": drug_display,
        "tahoe_drug": tahoe_drug,
        "dose_um": dose_um,
        "pearson_delta": pearson,
        "top_gene_overlap_up": up_overlap,
        "top_gene_overlap_down": down_overlap,
        "top_gene_overlap": (up_overlap + down_overlap) / 2.0,
        "n_measured_genes": len(measured_lfc or {}),
        "missing_gt": not bool(measured_lfc),
    }


def estimate_grid_runtime_seconds(
    smoke_elapsed: Sequence[float],
    n_remaining: int,
) -> dict[str, float]:
    if not smoke_elapsed:
        return {"mean_s": 0.0, "estimated_total_s": 0.0, "estimated_total_h": 0.0}
    mean_s = sum(smoke_elapsed) / len(smoke_elapsed)
    total = mean_s * n_remaining
    return {
        "mean_s": mean_s,
        "estimated_total_s": total,
        "estimated_total_h": total / 3600.0,
    }


def zip_web_results(
    results_dir: Path | str,
    zip_path: Path | str,
) -> Path:
    results_dir = Path(results_dir)
    zip_path = Path(zip_path)
    zip_path.parent.mkdir(parents=True, exist_ok=True)
    names = [
        "manifest.json",
        "cell_lines.json",
        "drugs.json",
        "predictions.json",
        "validation.json",
        "failures.json",
    ]
    with zipfile.ZipFile(zip_path, "w", compression=zipfile.ZIP_DEFLATED) as zf:
        for name in names:
            path = results_dir / name
            if not path.exists():
                raise FileNotFoundError(f"Missing export file: {path}")
            zf.write(path, arcname=name)
    return zip_path


def run_condition_inference(
    *,
    cell_line: str,
    drug_display: str,
    tahoe_drug: str,
    smiles: str,
    dose_um: float,
    ctrl_expr: Any,
    baseline: Any,
    gene_names: Sequence[str],
    model: Any,
    tokenizer: Any,
    decoder: Any,
    temperature: float = DEFAULT_TEMPERATURE,
    max_new_tokens: int = DEFAULT_MAX_NEW_TOKENS,
    n_samples: int = DEFAULT_N_SAMPLES,
    seed: int = DEFAULT_SEED,
    top_n: int = 50,
) -> dict[str, Any]:
    """Full Stage-1 + Stage-2 for one condition → checkpoint payload."""
    import time

    import numpy as np

    prompt = build_cellgemma_prompt(
        drug_name=tahoe_drug,
        smiles=smiles,
        dose_um=dose_um,
        gene_names=gene_names,
        ctrl_expr=ctrl_expr,
        baseline=baseline,
    )
    t0 = time.time()
    response = generate_cellgemma_response(
        prompt,
        model=model,
        tokenizer=tokenizer,
        temperature=temperature,
        max_new_tokens=max_new_tokens,
        seed=seed,
        n_samples=n_samples,
    )
    if isinstance(response, list):
        # Average LFCs across samples when n_samples > 1.
        lfcs = []
        texts = response
        for text in texts:
            _, lfc = reconstruct_expression(
                text, list(gene_names), np.asarray(ctrl_expr), np.asarray(baseline), decoder
            )
            lfcs.append(lfc)
        lfc_vec = np.mean(np.stack(lfcs, axis=0), axis=0)
        response_text = texts[0]
    else:
        response_text = response
        _, lfc_vec = reconstruct_expression(
            response_text,
            list(gene_names),
            np.asarray(ctrl_expr),
            np.asarray(baseline),
            decoder,
        )
    elapsed = time.time() - t0
    gene_to_idx = {g: i for i, g in enumerate(gene_names)}
    up, down = parse_output_sentence(response_text, gene_to_idx)
    top_up, top_down = top_lfc_genes(list(gene_names), lfc_vec, k=top_n)
    lfc_map = {
        gene_names[i]: float(lfc_vec[i])
        for i in range(len(gene_names))
        if abs(float(lfc_vec[i])) > 1e-8
    }
    return {
        "cell_line": cell_line,
        "drug": drug_display,
        "tahoe_drug": tahoe_drug,
        "dose_um": float(dose_um),
        "smiles": smiles,
        "status": "ok",
        "elapsed_s": elapsed,
        "response_text": response_text,
        "token_up": up,
        "token_down": down,
        "top_up": top_up,
        "top_down": top_down,
        "lfc": lfc_map,
        "precision": "bfloat16",
        "model_id": MODEL_ID,
        "n_samples": n_samples,
        "temperature": temperature,
        "max_new_tokens": max_new_tokens,
        "seed": seed,
    }

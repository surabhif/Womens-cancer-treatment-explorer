#!/usr/bin/env python3
"""Official CellGemma ExpressionDecoder + Stage-2 reconstruction helpers.

Matches Google DeepMind's reference implementation from
https://gemma.ai/models/cellgemma/inference/ and the Tahoe decoder config:

    {"input_dim": 12, "hidden_dims": [32, 32, 32]}

Tensor names in ``decoders/tahoe/model.safetensors`` follow the Sequential
layout produced below (``bn0.*`` plus ``mlp.{0,1,3,5,7}.*``).
"""

from __future__ import annotations

import json
from pathlib import Path
from typing import Any, Mapping, Sequence

import numpy as np

# Deferred torch import helpers keep ``import cellgemma_decoder`` usable in
# environments that only need parse/reconstruct pure-Python pieces — but the
# ExpressionDecoder class itself requires torch at class-definition time for
# nn.Module. Import torch lazily inside factory functions when possible.


# Task one-hot encoding for the ``mean_global`` residual task (official).
MEAN_GLOBAL_TASK_ONE_HOT: list[float] = [0.0] * 7 + [1.0]


def _torch():
    import torch
    from torch import nn

    return torch, nn


def build_expression_decoder_class():
    """Return the official ExpressionDecoder nn.Module class."""
    torch, nn = _torch()

    class ExpressionDecoder(nn.Module):
        """MLP that reconstructs expression deltas from rank features + baseline.

        Concatenates the baseline ``control_expression`` to the feature vector
        (``input_dim + 1``), applies ``BatchNorm1d``, passes the result through
        the MLP, and softly clamps negative deltas so ``baseline + delta >= 0``.
        """

        def __init__(
            self,
            input_dim: int,
            hidden_dims: list[int],
            max_exp_arg: float = 88.0,
        ):
            super().__init__()
            self.input_dim = input_dim
            self.max_exp_arg = max_exp_arg
            self.bn0 = nn.BatchNorm1d(input_dim + 1)
            layers: list[Any]
            layers, d = [self.bn0], input_dim + 1
            for h in hidden_dims:
                layers += [nn.Linear(d, h), nn.ReLU()]
                d = h
            self.mlp = nn.Sequential(*layers, nn.Linear(d, 1))

        def forward(self, features, control_expression):
            eps, ctrl = 1e-6, control_expression.view(-1, 1)
            x = self.mlp(torch.cat([features, ctrl], dim=1))
            ctrl_safe = ctrl - torch.where(x >= 0, eps, -eps)
            exp_term = (x / ctrl_safe).clamp(max=self.max_exp_arg)
            neg_delta = ctrl_safe * (torch.exp(exp_term) - 1.0)
            return torch.where(x > 0, x, neg_delta) + eps

    return ExpressionDecoder


# Eagerly bind ExpressionDecoder when torch is available so
# ``from cellgemma_decoder import ExpressionDecoder`` works in Colab/tests.
try:
    ExpressionDecoder = build_expression_decoder_class()
except ImportError:  # pragma: no cover - CI without torch uses factory in tests
    ExpressionDecoder = None  # type: ignore[misc, assignment]


def parse_output_sentence(
    sentence: str,
    gene_to_idx: Mapping[str, int],
) -> tuple[list[str], list[str]]:
    """Split model output into known upregulated and downregulated genes.

    Preserves rank order. Discards tokens not present in ``gene_to_idx``.
    """
    tokens = sentence.split()
    up = [t[1:].upper() for t in tokens if t.startswith("+")]
    down = [t[1:].upper() for t in tokens if t.startswith("-")]
    up = [g for g in up if g in gene_to_idx]
    down = [g for g in down if g in gene_to_idx]
    return up, down


def reconstruct_expression(
    response_text: str,
    gene_names: Sequence[str],
    ctrl_expr: np.ndarray,
    baseline: np.ndarray,
    decoder: Any,
) -> tuple[np.ndarray, np.ndarray]:
    """Return ``(predicted_expr, predicted_lfc)`` using ExpressionDecoder."""
    torch, _ = _torch()
    gene_to_idx = {g: i for i, g in enumerate(gene_names)}
    up, down = parse_output_sentence(response_text, gene_to_idx)

    residual_vec = np.zeros_like(baseline)
    if up or down:
        features: list[list[float]] = []
        ctrl_vals: list[float] = []
        indices: list[int] = []
        for is_up, genes in ((1.0, up), (0.0, down)):
            for rank, gene in enumerate(genes):
                idx = gene_to_idx[gene]
                features.append(
                    [is_up, float(rank), float(len(up)), float(len(down))]
                    + MEAN_GLOBAL_TASK_ONE_HOT
                )
                ctrl_vals.append(float(baseline[idx]))
                indices.append(idx)

        with torch.no_grad():
            deltas = decoder(
                torch.tensor(features, dtype=torch.float32),
                torch.tensor(ctrl_vals, dtype=torch.float32),
            )
        residual_vec[indices] = deltas.cpu().numpy().flatten()

    predicted_expr = baseline + residual_vec
    return predicted_expr, predicted_expr - ctrl_expr


def load_decoder_config(path: Path | str) -> dict[str, Any]:
    data = json.loads(Path(path).read_text(encoding="utf-8"))
    if "input_dim" not in data or "hidden_dims" not in data:
        raise ValueError(f"Invalid ExpressionDecoder config at {path}")
    return data


def instantiate_expression_decoder(
    config: Mapping[str, Any] | Path | str,
    *,
    weights_path: Path | str | None = None,
    eval_mode: bool = True,
) -> Any:
    """Build ExpressionDecoder from config.json (+ optional safetensors)."""
    torch, _ = _torch()
    if ExpressionDecoder is None:
        cls = build_expression_decoder_class()
    else:
        cls = ExpressionDecoder

    if isinstance(config, (str, Path)):
        cfg = load_decoder_config(config)
    else:
        cfg = dict(config)

    decoder = cls(int(cfg["input_dim"]), list(cfg["hidden_dims"]))
    if weights_path is not None:
        import safetensors.torch

        state = safetensors.torch.load_file(str(weights_path))
        decoder.load_state_dict(state)
    if eval_mode:
        decoder.eval()
    return decoder


def expected_tahoe_state_dict_shapes(
    input_dim: int = 12,
    hidden_dims: Sequence[int] = (32, 32, 32),
) -> dict[str, tuple[int, ...]]:
    """Document / assert the official tahoe decoder tensor shapes."""
    d0 = input_dim + 1
    shapes: dict[str, tuple[int, ...]] = {
        "bn0.weight": (d0,),
        "bn0.bias": (d0,),
        "bn0.running_mean": (d0,),
        "bn0.running_var": (d0,),
        "bn0.num_batches_tracked": (),
        "mlp.0.weight": (d0,),
        "mlp.0.bias": (d0,),
        "mlp.0.running_mean": (d0,),
        "mlp.0.running_var": (d0,),
        "mlp.0.num_batches_tracked": (),
        "mlp.1.weight": (hidden_dims[0], d0),
        "mlp.1.bias": (hidden_dims[0],),
        "mlp.3.weight": (hidden_dims[1], hidden_dims[0]),
        "mlp.3.bias": (hidden_dims[1],),
        "mlp.5.weight": (hidden_dims[2], hidden_dims[1]),
        "mlp.5.bias": (hidden_dims[2],),
        "mlp.7.weight": (1, hidden_dims[2]),
        "mlp.7.bias": (1,),
    }
    return shapes


def top_lfc_genes(
    gene_names: Sequence[str],
    lfc: np.ndarray,
    k: int = 50,
) -> tuple[list[dict[str, float | str]], list[dict[str, float | str]]]:
    """Return top-K up/down gene score dicts for web export."""
    order = np.argsort(lfc)
    down_idx = order[:k]
    up_idx = order[::-1][:k]
    top_up = [{"gene": gene_names[i], "score": float(lfc[i])} for i in up_idx if lfc[i] > 0]
    top_down = [
        {"gene": gene_names[i], "score": float(lfc[i])} for i in down_idx if lfc[i] < 0
    ]
    return top_up, top_down

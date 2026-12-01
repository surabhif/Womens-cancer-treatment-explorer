# Women's Cancer Virtual Treatment Explorer

> **Research demo on cell lines, not for clinical use or personal treatment advice.**

[![Open In Colab](https://colab.research.google.com/assets/colab-badge.svg)](https://colab.research.google.com/github/surabhif/Womens-cancer-treatment-explorer/blob/main/notebooks/01_cellgemma_precompute.ipynb)

Educational high-school ML research project by **Surabhi Fadnavis**. It explores Google DeepMind’s open-source **CellGemma** model (`google/cellgemma-e4b`, Apache 2.0) on curated **women’s-cancer cell lines** from the public **Tahoe-100M** perturbation dataset (`tahoebio/Tahoe-100M`, CC0).

Live demo (GitHub Pages): https://surabhif.github.io/Womens-cancer-treatment-explorer/

Sister projects: [Lymph-node metastasis detector](https://github.com/surabhif/Lymph-node-metastasis-detector) · [Breast ultrasound lesion segmentation](https://github.com/surabhif/Breast-ultrasound-lesion-segmentation)

---

## What this is / is not

| Is | Is not |
| --- | --- |
| A research demo of predicted gene expression shifts on **cell lines** | A clinical decision tool |
| Honest about Tahoe coverage gaps (no ovarian data; no MCF-7) | A claim of ovarian coverage or cross-assay generalization |
| Spend-controlled Colab **L4 BF16** precompute → static JSON for the web app | An in-browser LLM (the site never loads CellGemma weights) |

---

## Repo map

```
configs/precompute.yaml          # lean 96-condition grid + toggles
notebooks/01_cellgemma_precompute.ipynb  # Colab L4 BF16 pipeline
scripts/cellgemma_pipeline.py    # prompt builders, hardware guard, checkpoints
scripts/export_web_results.py    # pending/ready JSON exporter (unit-tested)
web/                             # React 19 + Vite 8 + GitHub Pages app
web/public/results/              # schema-stamped JSON (pending until Colab run)
docs/WALKTHROUGH_FOR_SURABHI.md  # plain-language walkthrough
```

---

## Honest results status

Until the Colab BF16 notebook finishes and exports, `web/public/results/*.json` uses:

- `status: "pending_precompute"`
- Real Tahoe cell-line / drug metadata
- **Empty** `predictions.conditions`, `validation.metrics`, and `failures.cases`

No fabricated gene shifts or Pearson scores ship in `public/`.

---

## Tahoe women’s-cancer coverage (verified)

**Lines with cells:** `HEC-1-A`, `AN3 CA`, `C-33 A`, `BT-474`, `HS-578T`

**Explicitly no data / excluded:** `TOV-21G` and `KLE` (0 cells — **no ovarian coverage**), `MCF-7` (not in Tahoe-100M), `Tamoxifen` (not in Tahoe-100M)

Default lean grid: **4 core lines × 8 drugs × 3 doses (0.05 / 0.5 / 5.0 µM) = 96 conditions**. `AN3 CA` and `Anastrozole` are optional toggles in `configs/precompute.yaml`.

---

## Spend-controlled Colab L4 reproduction

1. Buy / use a **100 compute-unit** Colab Pay-As-You-Go pack.
2. Open `notebooks/01_cellgemma_precompute.ipynb` on an **L4 (24 GB)** runtime.
3. Run the **hardware & bfloat16 guard** before any weight download (VRAM ≥ 20 GB; no 4-bit T4 fallback).
4. Verify A549 DMSO normalization against bundled `controls_sample.json`.
5. Build women’s-cancer DMSO controls from Tahoe-100M (library-size + `log1p`).
6. Run the **2-condition smoke test** (`BT-474` × Fulvestrant & Lapatinib @ 0.5 µM).
7. Run the full grid with **per-condition Google Drive checkpoints** (resume-safe).
8. Compare to Tahoe `pseudobulk_differential_expression` (Pearson Delta, top-gene overlap, real failures).
9. Export with `scripts/export_web_results.py` into `web/public/results/`.
10. Final cell calls `runtime.unassign()` so an idle GPU does not drain units.

Official CellGemma docs: [inference](https://gemma.ai/models/cellgemma/inference/) · [model card](https://gemma.ai/models/cellgemma/model-card/)

---

## Web app (local)

```bash
cd web
npm ci
npm test
npm run build   # or: VITE_BASE=/Womens-cancer-treatment-explorer/ npm run build
npm run dev
```

Stack matches the sister repos: React 19, TypeScript, Vite 8, `react-router-dom` 7, hand-written CSS, Space Grotesk + Chivo Mono, accent **plum `#7B3F61`**.

---

## Python export tests

```bash
python3 -m pip install -r scripts/requirements.txt
python3 -m pytest tests/test_export_web_results.py -q
```

---

## Citations

- **CellGemma** (`google/cellgemma-e4b`) — Google DeepMind, Apache 2.0  
- **Tahoe-100M** (`tahoebio/Tahoe-100M`) — CC0  
- This repository — MIT (`LICENSE`, `CITATION.cff`)

---

## [TODO: Surabhi to write in her own words]

Scaffold only — fill these in yourself for the college application / portfolio:

- What surprised you after the first real Colab BF16 export?
- Which failure cases are most interesting scientifically?
- How would you explain “cell line ≠ patient” to a non-scientist?

---

## Cursor-assisted disclosure

Repository scaffolding (pipeline stubs, React app shell, CI, and pending JSON schema) was prepared with Cursor Cloud Agent assistance. Scientific interpretation, Colab runs, and personal write-ups are Surabhi’s responsibility. Narrative sections marked `[TODO: Surabhi to write in her own words]` were intentionally left blank.

# Walkthrough for Surabhi

Plain-language map of every major piece in this repo. Read this before your first Colab L4 run.

**Reminder:** this is a research demo on **cell lines**, not a clinical tool and not personal treatment advice.

---

## 1. The big idea

Cancer drugs change which genes a cell turns up or down. CellGemma is a large open model from Google DeepMind that, given:

1. a drug (name + SMILES + dose), and  
2. a control (“untreated / DMSO”) gene expression profile,

predicts a ranked list of residual gene shifts (`+GENE` / `-GENE`). A second-stage official **ExpressionDecoder** (Tahoe MLP) turns those ranked shifts into predicted expression and **log-fold change (LFC)** vectors you can compare to real Tahoe measurements.

The browser app never downloads the ~7.73B-parameter model. Colab does the heavy work once; the site reads compact JSON.

---

## 2. Two-stage prediction (CellGemma → ExpressionDecoder)

### Stage 1 — residual shifts

CellGemma is prompted in a **fixed order** (do not reword the preamble; no system prompt; no `<|think|>`):

1. Fixed CellGemma instruction text  
2. `Drug name` / `Drug SMILES` / `Concentration: <dose> uM`  
3. `Source:` — top 1,000 positively expressed genes in the control cell (high → low)  
4. `Mean Global prediction:` — top 1,000 genes of `max(0, ctrl + mean_delta_global)` from `decoders/tahoe/mean_delta_global.json`  
5. `Target: `

Wrapped as:

```text
<bos><|turn>user
{prompt}<turn|>
<|turn>model
```

Tokenizer: `add_special_tokens=False`, `eos_token_id=[eos, <turn|>]`.

Hardware: load weights in **`torch.bfloat16`** on Colab **L4 24 GB** (~18 GB VRAM). Do **not** use unbenchmarked 4-bit T4.

### Stage 2 — ExpressionDecoder

The official Tahoe decoder (`decoders/tahoe/{config.json, model.safetensors}`) converts ranked `+GENE`/`-GENE` tokens into predicted expression and LFC.

Helpers live in `scripts/cellgemma_pipeline.py`. The Colab notebook is `notebooks/01_cellgemma_precompute.ipynb`.

---

## 3. What LFC and Pearson Delta mean

- **LFC (log-fold change):** how much a gene’s expression is predicted to rise or fall after treatment versus control, on a log scale. Positive ≈ up; negative ≈ down.
- **Pearson Delta:** correlation between *predicted* LFC and *measured* LFC from Tahoe’s `pseudobulk_differential_expression` table across shared genes. Closer to 1 ≈ better linear agreement; near 0 ≈ little agreement; negative ≈ opposite direction.
- **Top-gene overlap:** how many of the top-N predicted up/down genes match the top-N measured genes (Jaccard-style). Good for “did we get the headline genes right?” even when full-vector correlation is modest.

Honest science includes **failure cases** — conditions where correlation is weak or top genes disagree. The Results page is designed to show those, not hide them.

---

## 4. Why cell-line models are not clinical tools

- Tahoe profiles come from **cultured cell lines**, not biopsied patient tumors.
- Lab doses and media ≠ how drugs behave in a human body.
- Women’s-cancer coverage here is limited to lines that actually have Tahoe cells. There is **no ovarian line with data** (`TOV-21G` / `KLE` have 0 cells). **MCF-7** is not in Tahoe-100M. Never claim ovarian coverage or “this works for all breast cancers.”
- Predictions can be wrong. Ground-truth comparison exists specifically to surface mistakes.

The pink/plum banner on every page exists for this reason.

---

## 5. Dataset & drug panel

Verified women’s-cancer lines with cells: `HEC-1-A`, `AN3 CA`, `C-33 A`, `BT-474`, `HS-578T`.

Default lean grid (96 conditions):

- Lines: `HEC-1-A`, `C-33 A`, `BT-474`, `HS-578T`  
- Drugs: Fulvestrant, Palbociclib, Olaparib, Lapatinib, Neratinib, Alpelisib, Paclitaxel, Doxorubicin  
- Doses: `0.05`, `0.5`, `5.0` µM  

Optional toggles: `AN3 CA`, `Anastrozole`. Tamoxifen is **not** in Tahoe-100M.

Config: `configs/precompute.yaml`.

---

## 6. Important CellGemma control gap

`controls_sample.json` shipped with `google/cellgemma-e4b` only has **A549** (lung) and **K562**. Before inference you must:

1. Reconstruct A549 DMSO pseudobulk and verify library-size + `log1p` against that sample.  
2. Build DMSO control pseudobulks for *your* women’s-cancer lines from Tahoe-100M (or Arc h5ad files).

The notebook has dedicated cells for both steps.

---

## 7. How to run the Colab L4 notebook (spend control)

Goal: finish on a single **100 compute-unit** Pay-As-You-Go pack without wasting GPU idle time.

1. Runtime → **L4 GPU**.  
2. Mount Drive; set `CHECKPOINT_DIR`.  
3. Hardware/BF16 guard — stop if VRAM < 20 GB.  
4. Normalization verification (A549).  
5. Build women’s-cancer DMSO controls.  
6. Load CellGemma + Tahoe decoder in BF16.  
7. **Smoke test** two conditions only.  
8. Full grid with **per-condition checkpoints** (resume after disconnect).  
9. Validate vs Tahoe DE table; export JSON via `scripts/export_web_results.py`.  
10. **Auto-disconnect** (`runtime.unassign()`).

After export, commit updated `web/public/results/*.json` so GitHub Pages lights up charts automatically.

---

## 8. Web app routes

| Route | Purpose |
| --- | --- |
| `/` | Home / brand intro |
| `/explorer` | One cell line × drug × dose |
| `/compare` | Heatmap across lines/drugs |
| `/results` | Validation metrics + failures |
| `/model-card` | Technical card + your TODO narrative |
| `/about` | Citations, disclosure, family |
| `/glossary` | Plain-language terms + tooltips |

Accent color for this project: plum **`#7B3F61`** (pairs with Lymph Node `#9B5654` and Breast Ultrasound `#297373`).

---

## 9. What you still write yourself

Anywhere you see **`[TODO: Surabhi to write in her own words]`** (README + Model card), fill it in yourself. Do not paste AI-written “personal reflection.” Admissions readers can tell.

Useful prompts for *your* notes:

- What did the smoke test get right / wrong on BT-474?  
- Which drug–line pair failed hardest on Pearson Delta, and why might that be?  
- How would you explain residual shifts to a biology teacher?

---

## 10. Local checks before you push

```bash
cd web && npm ci && npm test && npm run build
python3 -m pytest tests/test_export_web_results.py -q
```

CI runs the same checks on every PR (`.github/workflows/ci.yml`). Pages deploy from `main` (`.github/workflows/deploy-pages.yml`).

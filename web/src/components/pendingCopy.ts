/** Shared pending-state copy — keep public JSON and UI messaging aligned. */
export const PENDING_TITLE = 'Awaiting Colab BF16 precompute run'

export const PENDING_MESSAGE =
  'Charts and tables are wired to web/public/results/*.json. They will populate once notebooks/01_cellgemma_precompute.ipynb exports real CellGemma BF16 outputs. Until then, public predictions stay empty on purpose — no invented gene shifts or Pearson scores.'

export const PENDING_AWAITING =
  'notebooks/01_cellgemma_precompute.ipynb Colab L4 BF16 export'

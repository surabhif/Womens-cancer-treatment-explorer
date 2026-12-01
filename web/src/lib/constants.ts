export const SITE = {
  title: "Women's Cancer Virtual Treatment Explorer",
  shortTitle: "Women's Cancer Explorer",
  tagline:
    'Educational CellGemma explorer on curated women\'s-cancer cell lines from Tahoe-100M',
  githubUrl: 'https://github.com/surabhif/Womens-cancer-treatment-explorer',
  pagesUrl: 'https://surabhif.github.io/Womens-cancer-treatment-explorer/',
  linkedinUrl: 'https://www.linkedin.com/in/surabhi-fadnavis-804065329/',
  accent: '#7B3F61',
} as const

export const DISCLAIMER =
  'Research demo on cell lines, not for clinical use or personal treatment advice.'

export const CITATION = {
  author: 'Fadnavis, S.',
  year: 2026,
  title: "Women's Cancer Virtual Treatment Explorer: a CellGemma / Tahoe-100M research demo",
  version: '0.1.0',
  dateReleased: '2026-12-01',
  url: SITE.pagesUrl,
} as const

export const MODEL = {
  id: 'google/cellgemma-e4b',
  datasetId: 'tahoebio/Tahoe-100M',
  precision: 'bfloat16',
  targetHardware: 'Google Colab Pay-As-You-Go L4 24GB',
} as const

export const RESULTS_BASE = `${import.meta.env.BASE_URL}results/`

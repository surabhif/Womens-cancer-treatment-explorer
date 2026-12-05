/** Short plain-language definitions for first-use tooltips and the Glossary page. */
export const GLOSSARY: Record<string, string> = {
  CellGemma:
    'A Google DeepMind model that predicts how gene expression changes when a cell line is treated with a drug.',
  'Tahoe-100M':
    'A large public dataset of drug perturbations measured in many cell lines. This demo only uses lines with real Tahoe coverage.',
  LFC: 'Log fold change — how much a gene goes up or down after treatment, on a log scale.',
  'log fold change':
    'How much a gene goes up or down after treatment, on a log scale (also called LFC).',
  'Pearson Delta':
    'A correlation score comparing predicted expression changes to measured Tahoe ground truth. Higher is better agreement.',
  perturbation:
    'A controlled change to cells — here, adding a drug at a known dose and measuring the response.',
  pseudobulk:
    'Averaging gene expression across many single cells so the result looks like one bulk sample.',
  BF16: 'Bfloat16 — a compact number format used for efficient model runs on GPUs like Colab L4.',
  dose: 'How much drug is applied, usually in micromolar (µM). This demo uses 0.05, 0.5, and 5.0 µM.',
  'differential expression':
    'Which genes rise or fall after a treatment, compared with a control.',
  'cell line':
    'A population of cultured cells grown in a lab. These are not patient samples.',
  'top-gene overlap':
    'Jaccard overlap of the top predicted genes with the top measured genes (separately for up and down, then averaged). Jaccard = |intersection| / |union| of the two top-k gene sets.',
  DMSO: 'A solvent control used so drug effects can be compared against untreated cells.',
}

export type GlossaryTerm = keyof typeof GLOSSARY

export function glossaryEntries(): { term: string; definition: string }[] {
  return Object.entries(GLOSSARY)
    .map(([term, definition]) => ({ term, definition }))
    .sort((a, b) => a.term.localeCompare(b.term))
}

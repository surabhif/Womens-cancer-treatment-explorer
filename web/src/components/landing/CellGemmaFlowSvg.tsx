/** Conceptual 3-box flow: inputs → CellGemma → grade vs Tahoe answer key. */
export default function CellGemmaFlowSvg() {
  return (
    <figure className="landing-figure">
      {/* Desktop / wide: horizontal */}
      <svg
        className="landing-svg landing-svg-flow landing-svg-flow-wide"
        viewBox="0 0 720 200"
        role="img"
        aria-label="Conceptual three-step flow: untreated cell plus drug plus dose goes into CellGemma AI with 96 saved runs, then is graded against the real Tahoe-100M lab answer key"
      >
        <title>
          Conceptual illustration — CellGemma grades predictions against Tahoe-100M lab results
        </title>
        <defs>
          <marker id="flow-arrow" markerWidth="8" markerHeight="8" refX="6" refY="3" orient="auto">
            <path d="M0,0 L6,3 L0,6 Z" fill="var(--ink)" />
          </marker>
        </defs>

        <rect
          x="12"
          y="36"
          width="200"
          height="120"
          rx="2"
          fill="var(--panel)"
          stroke="var(--line-strong)"
          strokeWidth="1.5"
        />
        <text x="112" y="64" textAnchor="middle" fill="var(--accent-ink)" fontFamily="var(--font-mono)" fontSize="11">
          1
        </text>
        <text x="112" y="90" textAnchor="middle" fill="var(--ink)" fontFamily="var(--font-display)" fontSize="14" fontWeight="600">
          Untreated cell
        </text>
        <text x="112" y="112" textAnchor="middle" fill="var(--ink-soft)" fontFamily="var(--font-sans)" fontSize="12">
          + Drug + Dose
        </text>
        <text x="112" y="136" textAnchor="middle" fill="var(--muted)" fontFamily="var(--font-mono)" fontSize="10">
          pick a combo
        </text>

        <path d="M220 96 L248 96" stroke="var(--ink)" strokeWidth="2" markerEnd="url(#flow-arrow)" />

        <rect
          x="256"
          y="36"
          width="200"
          height="120"
          rx="2"
          fill="var(--accent-soft)"
          stroke="var(--accent)"
          strokeWidth="2"
        />
        <text x="356" y="64" textAnchor="middle" fill="var(--accent-ink)" fontFamily="var(--font-mono)" fontSize="11">
          2
        </text>
        <text x="356" y="90" textAnchor="middle" fill="var(--ink)" fontFamily="var(--font-display)" fontSize="14" fontWeight="600">
          CellGemma AI
        </text>
        <text x="356" y="112" textAnchor="middle" fill="var(--ink-soft)" fontFamily="var(--font-sans)" fontSize="12">
          predicts + / − genes
        </text>
        <text x="356" y="136" textAnchor="middle" fill="var(--muted)" fontFamily="var(--font-mono)" fontSize="10">
          96 saved runs
        </text>

        <path d="M464 96 L492 96" stroke="var(--ink)" strokeWidth="2" markerEnd="url(#flow-arrow)" />

        <rect
          x="500"
          y="36"
          width="208"
          height="120"
          rx="2"
          fill="var(--panel)"
          stroke="var(--down)"
          strokeWidth="2"
        />
        <text x="604" y="64" textAnchor="middle" fill="var(--down)" fontFamily="var(--font-mono)" fontSize="11">
          3
        </text>
        <text x="604" y="90" textAnchor="middle" fill="var(--ink)" fontFamily="var(--font-display)" fontSize="14" fontWeight="600">
          Grade the AI
        </text>
        <text x="604" y="112" textAnchor="middle" fill="var(--ink-soft)" fontFamily="var(--font-sans)" fontSize="12">
          vs real Tahoe-100M
        </text>
        <text x="604" y="136" textAnchor="middle" fill="var(--muted)" fontFamily="var(--font-mono)" fontSize="10">
          lab answer key
        </text>
      </svg>

      {/* Narrow: stacked */}
      <svg
        className="landing-svg landing-svg-flow landing-svg-flow-stack"
        viewBox="0 0 320 420"
        role="img"
        aria-hidden="true"
        focusable="false"
      >
        <title>Conceptual illustration — CellGemma flow (stacked)</title>
        <defs>
          <marker id="flow-arrow-stack" markerWidth="8" markerHeight="8" refX="4" refY="6" orient="auto">
            <path d="M0,0 L4,6 L8,0 Z" fill="var(--ink)" />
          </marker>
        </defs>

        <rect x="40" y="12" width="240" height="100" rx="2" fill="var(--panel)" stroke="var(--line-strong)" strokeWidth="1.5" />
        <text x="160" y="40" textAnchor="middle" fill="var(--accent-ink)" fontFamily="var(--font-mono)" fontSize="12">1</text>
        <text x="160" y="66" textAnchor="middle" fill="var(--ink)" fontFamily="var(--font-display)" fontSize="15" fontWeight="600">Untreated cell</text>
        <text x="160" y="90" textAnchor="middle" fill="var(--ink-soft)" fontFamily="var(--font-sans)" fontSize="13">+ Drug + Dose</text>

        <path d="M160 120 L160 148" stroke="var(--ink)" strokeWidth="2" markerEnd="url(#flow-arrow-stack)" />

        <rect x="40" y="156" width="240" height="100" rx="2" fill="var(--accent-soft)" stroke="var(--accent)" strokeWidth="2" />
        <text x="160" y="184" textAnchor="middle" fill="var(--accent-ink)" fontFamily="var(--font-mono)" fontSize="12">2</text>
        <text x="160" y="210" textAnchor="middle" fill="var(--ink)" fontFamily="var(--font-display)" fontSize="15" fontWeight="600">CellGemma AI</text>
        <text x="160" y="234" textAnchor="middle" fill="var(--ink-soft)" fontFamily="var(--font-sans)" fontSize="13">96 saved runs</text>

        <path d="M160 264 L160 292" stroke="var(--ink)" strokeWidth="2" markerEnd="url(#flow-arrow-stack)" />

        <rect x="40" y="300" width="240" height="100" rx="2" fill="var(--panel)" stroke="var(--down)" strokeWidth="2" />
        <text x="160" y="328" textAnchor="middle" fill="var(--down)" fontFamily="var(--font-mono)" fontSize="12">3</text>
        <text x="160" y="354" textAnchor="middle" fill="var(--ink)" fontFamily="var(--font-display)" fontSize="15" fontWeight="600">Grade the AI</text>
        <text x="160" y="378" textAnchor="middle" fill="var(--ink-soft)" fontFamily="var(--font-sans)" fontSize="13">vs Tahoe-100M</text>
      </svg>

      <figcaption className="landing-caption">
        Conceptual illustration — Tahoe-100M is the real lab answer key; CellGemma makes
        predictions; this site shows the validation scores.
      </figcaption>
    </figure>
  )
}

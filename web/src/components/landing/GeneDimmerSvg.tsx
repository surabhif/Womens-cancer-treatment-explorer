/** Conceptual side-by-side: balanced normal cell vs jammed cancer cell dimmers. */
export default function GeneDimmerSvg() {
  return (
    <figure className="landing-figure">
      <svg
        className="landing-svg"
        viewBox="0 0 640 280"
        role="img"
        aria-label="Conceptual illustration: a normal cell with balanced Grow and Stop gene dimmers next to a cancer cell with Grow jammed high and Stop dropped low"
      >
        <title>
          Conceptual illustration — normal cell vs cancer cell gene dimmer switches
        </title>

        {/* Normal cell */}
        <rect
          x="20"
          y="28"
          width="280"
          height="220"
          rx="2"
          fill="var(--panel)"
          stroke="var(--line-strong)"
          strokeWidth="1.5"
        />
        <text
          x="160"
          y="54"
          textAnchor="middle"
          fill="var(--ink)"
          fontFamily="var(--font-display)"
          fontSize="16"
          fontWeight="600"
        >
          Normal cell
        </text>
        <circle
          cx="160"
          cy="118"
          r="42"
          fill="var(--accent-soft)"
          stroke="var(--accent)"
          strokeWidth="2"
        />
        <circle cx="160" cy="118" r="18" fill="var(--panel)" stroke="var(--ink)" strokeWidth="1.5" />

        {/* Grow slider — mid */}
        <text x="48" y="188" fill="var(--muted)" fontFamily="var(--font-mono)" fontSize="11">
          Grow
        </text>
        <line x1="90" y1="184" x2="230" y2="184" stroke="var(--line-strong)" strokeWidth="4" strokeLinecap="square" />
        <rect x="148" y="176" width="14" height="16" rx="1" fill="var(--accent)" stroke="var(--accent-deep)" />
        <text x="48" y="218" fill="var(--muted)" fontFamily="var(--font-mono)" fontSize="11">
          Stop
        </text>
        <line x1="90" y1="214" x2="230" y2="214" stroke="var(--line-strong)" strokeWidth="4" strokeLinecap="square" />
        <rect x="148" y="206" width="14" height="16" rx="1" fill="var(--down)" stroke="var(--ink)" />
        <text
          x="160"
          y="242"
          textAnchor="middle"
          fill="var(--muted)"
          fontFamily="var(--font-mono)"
          fontSize="10"
        >
          Balanced dimmers
        </text>

        {/* Cancer cell */}
        <rect
          x="340"
          y="28"
          width="280"
          height="220"
          rx="2"
          fill="var(--panel)"
          stroke="var(--malignant-border)"
          strokeWidth="1.5"
        />
        <text
          x="480"
          y="54"
          textAnchor="middle"
          fill="var(--ink)"
          fontFamily="var(--font-display)"
          fontSize="16"
          fontWeight="600"
        >
          Cancer cell
        </text>
        <circle
          cx="480"
          cy="118"
          r="42"
          fill="var(--malignant-soft)"
          stroke="var(--malignant)"
          strokeWidth="2"
        />
        <circle cx="480" cy="118" r="18" fill="var(--panel)" stroke="var(--malignant)" strokeWidth="1.5" />
        {/* jagged hint */}
        <path
          d="M468 108 L476 118 L468 128 M492 108 L484 118 L492 128"
          fill="none"
          stroke="var(--malignant)"
          strokeWidth="1.5"
        />

        <text x="368" y="188" fill="var(--muted)" fontFamily="var(--font-mono)" fontSize="11">
          Grow &amp; copy
        </text>
        <line x1="455" y1="184" x2="595" y2="184" stroke="var(--line-strong)" strokeWidth="4" strokeLinecap="square" />
        <rect x="575" y="176" width="14" height="16" rx="1" fill="var(--malignant)" stroke="var(--ink)" />
        <text x="368" y="218" fill="var(--muted)" fontFamily="var(--font-mono)" fontSize="11">
          Stop
        </text>
        <line x1="455" y1="214" x2="595" y2="214" stroke="var(--line-strong)" strokeWidth="4" strokeLinecap="square" />
        <rect x="455" y="206" width="14" height="16" rx="1" fill="var(--muted)" stroke="var(--ink)" />
        <text
          x="480"
          y="242"
          textAnchor="middle"
          fill="var(--muted)"
          fontFamily="var(--font-mono)"
          fontSize="10"
        >
          Grow stuck on · Stop broken
        </text>
      </svg>
      <figcaption className="landing-caption">
        Conceptual illustration — not measured data. Genes act like dimmer switches for cell
        instructions.
      </figcaption>
    </figure>
  )
}

/** Conceptual Dish A (control) vs Dish B (medicine) → illustrative +/- gene bars. */
export default function DishCompareSvg() {
  return (
    <figure className="landing-figure">
      <svg
        className="landing-svg"
        viewBox="0 0 680 260"
        role="img"
        aria-label="Conceptual illustration: Dish A with no medicine compared to Dish B with medicine, then an arrow to illustrative plus and minus gene bars"
      >
        <title>
          Conceptual illustration — Dish A untreated control vs Dish B with medicine, then gene
          turn-up and turn-down bars
        </title>

        {/* Dish A */}
        <g>
          <ellipse
            cx="110"
            cy="120"
            rx="78"
            ry="28"
            fill="var(--accent-soft)"
            stroke="var(--line-strong)"
            strokeWidth="2"
          />
          <ellipse
            cx="110"
            cy="100"
            rx="78"
            ry="40"
            fill="var(--panel)"
            stroke="var(--ink)"
            strokeWidth="2"
          />
          <ellipse
            cx="110"
            cy="100"
            rx="62"
            ry="28"
            fill="var(--accent-pale)"
            stroke="var(--line-strong)"
            strokeWidth="1"
          />
          {/* cells as dots */}
          <circle cx="90" cy="96" r="5" fill="var(--accent)" />
          <circle cx="112" cy="108" r="5" fill="var(--accent-mid)" />
          <circle cx="130" cy="92" r="5" fill="var(--accent)" />
          <circle cx="105" cy="88" r="4" fill="var(--down)" />
          <text
            x="110"
            y="178"
            textAnchor="middle"
            fill="var(--ink)"
            fontFamily="var(--font-display)"
            fontSize="14"
            fontWeight="600"
          >
            Dish A
          </text>
          <text
            x="110"
            y="198"
            textAnchor="middle"
            fill="var(--muted)"
            fontFamily="var(--font-mono)"
            fontSize="11"
          >
            No medicine
          </text>
          <text
            x="110"
            y="216"
            textAnchor="middle"
            fill="var(--muted)"
            fontFamily="var(--font-mono)"
            fontSize="10"
          >
            (untreated control)
          </text>
        </g>

        {/* Dish B */}
        <g>
          <ellipse
            cx="310"
            cy="120"
            rx="78"
            ry="28"
            fill="var(--accent-muted)"
            stroke="var(--line-strong)"
            strokeWidth="2"
          />
          <ellipse
            cx="310"
            cy="100"
            rx="78"
            ry="40"
            fill="var(--panel)"
            stroke="var(--accent-deep)"
            strokeWidth="2"
          />
          <ellipse
            cx="310"
            cy="100"
            rx="62"
            ry="28"
            fill="var(--accent-soft)"
            stroke="var(--accent)"
            strokeWidth="1"
          />
          <circle cx="290" cy="96" r="5" fill="var(--accent)" />
          <circle cx="312" cy="108" r="5" fill="var(--malignant)" />
          <circle cx="330" cy="92" r="5" fill="var(--down)" />
          <circle cx="305" cy="88" r="4" fill="var(--accent-mid)" />
          {/* medicine drop */}
          <path
            d="M348 62 C348 52, 362 52, 362 62 C362 72, 355 78, 355 78 C355 78, 348 72, 348 62 Z"
            fill="var(--accent)"
            stroke="var(--accent-deep)"
            strokeWidth="1"
          />
          <text
            x="310"
            y="178"
            textAnchor="middle"
            fill="var(--ink)"
            fontFamily="var(--font-display)"
            fontSize="14"
            fontWeight="600"
          >
            Dish B
          </text>
          <text
            x="310"
            y="198"
            textAnchor="middle"
            fill="var(--muted)"
            fontFamily="var(--font-mono)"
            fontSize="11"
          >
            + Medicine
          </text>
          <text
            x="310"
            y="216"
            textAnchor="middle"
            fill="var(--muted)"
            fontFamily="var(--font-mono)"
            fontSize="10"
          >
            (low / med / high dose)
          </text>
        </g>

        {/* Arrow */}
        <path
          d="M400 100 L450 100"
          stroke="var(--ink)"
          strokeWidth="2"
          fill="none"
          markerEnd="url(#landing-arrow)"
        />
        <defs>
          <marker id="landing-arrow" markerWidth="8" markerHeight="8" refX="6" refY="3" orient="auto">
            <path d="M0,0 L6,3 L0,6 Z" fill="var(--ink)" />
          </marker>
        </defs>

        {/* Illustrative gene bars — no real gene names or scores */}
        <g>
          <text
            x="560"
            y="48"
            textAnchor="middle"
            fill="var(--ink)"
            fontFamily="var(--font-display)"
            fontSize="13"
            fontWeight="600"
          >
            Gene changes
          </text>
          <text
            x="480"
            y="78"
            fill="var(--up)"
            fontFamily="var(--font-mono)"
            fontSize="16"
            fontWeight="600"
          >
            +
          </text>
          <rect x="500" y="66" width="120" height="16" rx="1" fill="var(--up)" opacity="0.85" />
          <rect x="500" y="90" width="88" height="16" rx="1" fill="var(--up)" opacity="0.65" />
          <rect x="500" y="114" width="56" height="16" rx="1" fill="var(--up)" opacity="0.45" />
          <text
            x="640"
            y="100"
            fill="var(--muted)"
            fontFamily="var(--font-mono)"
            fontSize="10"
            writingMode="tb"
          >
            turned up
          </text>

          <text
            x="480"
            y="168"
            fill="var(--down)"
            fontFamily="var(--font-mono)"
            fontSize="16"
            fontWeight="600"
          >
            −
          </text>
          <rect x="500" y="156" width="100" height="16" rx="1" fill="var(--down)" opacity="0.85" />
          <rect x="500" y="180" width="72" height="16" rx="1" fill="var(--down)" opacity="0.65" />
          <rect x="500" y="204" width="44" height="16" rx="1" fill="var(--down)" opacity="0.45" />
          <text
            x="560"
            y="240"
            textAnchor="middle"
            fill="var(--muted)"
            fontFamily="var(--font-mono)"
            fontSize="10"
          >
            illustrative only
          </text>
        </g>
      </svg>
      <figcaption className="landing-caption">
        Conceptual illustration — bars show the idea of genes turning up (+) or down (−), not
        real measured scores.
      </figcaption>
    </figure>
  )
}

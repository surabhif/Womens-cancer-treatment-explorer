/** Conceptual: plastic lab dish vs real human body complexity. */
export default function DishVsPatientSvg() {
  return (
    <figure className="landing-figure">
      <svg
        className="landing-svg"
        viewBox="0 0 640 240"
        role="img"
        aria-label="Conceptual comparison: a flat plastic lab dish with one cell type versus a real human body with blood vessels, immune system, and organs"
      >
        <title>
          Conceptual illustration — a lab dish is not a real patient
        </title>

        {/* Lab dish side */}
        <rect
          x="16"
          y="24"
          width="280"
          height="192"
          rx="2"
          fill="var(--panel)"
          stroke="var(--line-strong)"
          strokeWidth="1.5"
        />
        <text
          x="156"
          y="52"
          textAnchor="middle"
          fill="var(--ink)"
          fontFamily="var(--font-display)"
          fontSize="15"
          fontWeight="600"
        >
          Plastic lab dish
        </text>
        <ellipse
          cx="156"
          cy="118"
          rx="70"
          ry="22"
          fill="var(--accent-soft)"
          stroke="var(--line-strong)"
          strokeWidth="1.5"
        />
        <ellipse
          cx="156"
          cy="102"
          rx="70"
          ry="34"
          fill="var(--panel)"
          stroke="var(--ink)"
          strokeWidth="2"
        />
        <ellipse
          cx="156"
          cy="102"
          rx="54"
          ry="22"
          fill="var(--accent-pale)"
          stroke="var(--line)"
        />
        {/* single layer of identical cells */}
        <circle cx="130" cy="100" r="6" fill="var(--accent)" />
        <circle cx="148" cy="108" r="6" fill="var(--accent)" />
        <circle cx="166" cy="98" r="6" fill="var(--accent)" />
        <circle cx="182" cy="106" r="6" fill="var(--accent)" />
        <circle cx="156" cy="92" r="5" fill="var(--accent-mid)" />
        <text
          x="156"
          y="178"
          textAnchor="middle"
          fill="var(--muted)"
          fontFamily="var(--font-mono)"
          fontSize="11"
        >
          Flat layer · one cell type
        </text>
        <text
          x="156"
          y="196"
          textAnchor="middle"
          fill="var(--muted)"
          fontFamily="var(--font-mono)"
          fontSize="10"
        >
          grown in plastic
        </text>

        {/* Body side */}
        <rect
          x="344"
          y="24"
          width="280"
          height="192"
          rx="2"
          fill="var(--panel)"
          stroke="var(--accent)"
          strokeWidth="2"
        />
        <text
          x="484"
          y="52"
          textAnchor="middle"
          fill="var(--ink)"
          fontFamily="var(--font-display)"
          fontSize="15"
          fontWeight="600"
        >
          Real human body
        </text>
        {/* simplified body silhouette */}
        <ellipse
          cx="484"
          cy="88"
          rx="18"
          ry="20"
          fill="var(--accent-soft)"
          stroke="var(--accent-mid)"
          strokeWidth="1.5"
        />
        <path
          d="M454 112 C454 100, 514 100, 514 112 L508 168 C508 178, 460 178, 460 168 Z"
          fill="var(--accent-soft)"
          stroke="var(--accent-mid)"
          strokeWidth="1.5"
        />
        {/* vessels */}
        <path
          d="M470 120 C476 132, 480 140, 478 155 M498 120 C492 134, 490 142, 492 156"
          fill="none"
          stroke="var(--malignant)"
          strokeWidth="1.5"
          opacity="0.8"
        />
        {/* immune dots */}
        <circle cx="448" cy="130" r="4" fill="var(--down)" />
        <circle cx="520" cy="140" r="4" fill="var(--down)" />
        <circle cx="456" cy="156" r="3" fill="var(--down)" />
        {/* organ hint */}
        <ellipse
          cx="484"
          cy="138"
          rx="14"
          ry="10"
          fill="var(--accent-muted)"
          stroke="var(--accent)"
          strokeWidth="1"
        />
        <text
          x="484"
          y="188"
          textAnchor="middle"
          fill="var(--muted)"
          fontFamily="var(--font-mono)"
          fontSize="11"
        >
          Vessels · immune · organs
        </text>
        <text
          x="484"
          y="204"
          textAnchor="middle"
          fill="var(--muted)"
          fontFamily="var(--font-mono)"
          fontSize="10"
        >
          far more complex
        </text>
      </svg>
      <figcaption className="landing-caption">
        Conceptual illustration — dish experiments teach science; they are never medical advice
        for a real person.
      </figcaption>
    </figure>
  )
}

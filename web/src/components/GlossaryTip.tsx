import { useId, useState, type ReactNode } from 'react'
import { GLOSSARY } from '../data/glossary'

type Props = {
  term: keyof typeof GLOSSARY | string
  children?: ReactNode
  /** Override definition text if needed. */
  definition?: string
}

/**
 * Accessible hover/focus tooltip for a glossary term.
 * Uses a native button so keyboard users can focus it.
 */
export default function GlossaryTip({ term, children, definition }: Props) {
  const id = useId()
  const tipId = `${id}-tip`
  const [open, setOpen] = useState(false)
  const text = definition ?? GLOSSARY[term] ?? ''
  if (!text) return <>{children ?? term}</>

  return (
    <span className={`glossary-wrap${open ? ' open' : ''}`}>
      <button
        type="button"
        className="glossary-term"
        aria-describedby={open ? tipId : undefined}
        aria-expanded={open}
        onMouseEnter={() => setOpen(true)}
        onMouseLeave={() => setOpen(false)}
        onFocus={() => setOpen(true)}
        onBlur={() => setOpen(false)}
        onKeyDown={(e) => {
          if (e.key === 'Escape') setOpen(false)
        }}
      >
        {children ?? term}
      </button>
      <span id={tipId} role="tooltip" className="glossary-tip" hidden={!open}>
        {text}
      </span>
    </span>
  )
}

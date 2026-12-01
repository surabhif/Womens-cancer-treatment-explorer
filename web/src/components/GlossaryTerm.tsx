import GlossaryTip from './GlossaryTip'
import { GLOSSARY } from '../data/glossary'
import type { ReactNode } from 'react'

type Props = {
  term: keyof typeof GLOSSARY | string
  children?: ReactNode
}

/** Inline glossary term (alias of GlossaryTip for sister-repo naming). */
export default function GlossaryTerm({ term, children }: Props) {
  return <GlossaryTip term={term}>{children ?? term}</GlossaryTip>
}

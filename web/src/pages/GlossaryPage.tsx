import GlossaryTip from '../components/GlossaryTip'
import { glossaryEntries } from '../data/glossary'

export default function GlossaryPage() {
  const entries = glossaryEntries()

  return (
    <div className="fade-in">
      <header className="page-intro">
        <h1>Glossary</h1>
        <p>
          Plain-language terms used across the explorer. Hover or focus underlined terms
          elsewhere for the same tips (example:{' '}
          <GlossaryTip term="CellGemma">CellGemma</GlossaryTip>).
        </p>
      </header>

      <dl className="glossary-list panel">
        {entries.map(({ term, definition }) => (
          <div key={term} className="glossary-item">
            <dt>{term}</dt>
            <dd>{definition}</dd>
          </div>
        ))}
      </dl>
    </div>
  )
}

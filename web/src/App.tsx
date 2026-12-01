import { Suspense, lazy, useEffect, useRef } from 'react'
import { NavLink, Route, Routes, useLocation } from 'react-router-dom'
import ProjectFamily from './components/ProjectFamily'
import ThemeToggle from './components/ThemeToggle'
import HomePage from './pages/HomePage'
import { SITE } from './lib/constants'
import './App.css'

const ExplorerPage = lazy(() => import('./pages/ExplorerPage'))
const ComparePage = lazy(() => import('./pages/ComparePage'))
const ResultsPage = lazy(() => import('./pages/ResultsPage'))
const ModelCardPage = lazy(() => import('./pages/ModelCardPage'))
const AboutPage = lazy(() => import('./pages/AboutPage'))
const GlossaryPage = lazy(() => import('./pages/GlossaryPage'))

const TITLES: Record<string, string> = {
  '/': SITE.title,
  '/explorer': `Explorer | ${SITE.shortTitle}`,
  '/compare': `Compare | ${SITE.shortTitle}`,
  '/results': `Results | ${SITE.shortTitle}`,
  '/about': `About | ${SITE.shortTitle}`,
  '/model-card': `Model card | ${SITE.shortTitle}`,
  '/glossary': `Glossary | ${SITE.shortTitle}`,
}

function RouteFallback() {
  return (
    <div className="panel fade-in" role="status">
      <p className="muted" style={{ margin: 0 }}>
        Loading page…
      </p>
    </div>
  )
}

export default function App() {
  const location = useLocation()
  const mainRef = useRef<HTMLElement>(null)
  const firstNav = useRef(true)

  useEffect(() => {
    document.title = TITLES[location.pathname] ?? SITE.title
    if (firstNav.current) {
      firstNav.current = false
      return
    }
    const heading = mainRef.current?.querySelector('h1') as HTMLElement | null
    if (heading) {
      if (!heading.hasAttribute('tabindex')) heading.tabIndex = -1
      heading.focus({ preventScroll: true, focusVisible: false } as FocusOptions)
    }
  }, [location.pathname])

  return (
    <div className="app-shell">
      <a className="skip-link" href="#main">
        Skip to content
      </a>

      <div className="site-top">
        <div className="site-notice" role="note">
          <p>
            Research demo on cell lines, not for clinical use or personal treatment advice.{' '}
            <NavLink to="/model-card#current-model" className="notice-learn-more">
              Learn more
            </NavLink>
          </p>
        </div>

        <header className="site-header">
          <div className="site-header-inner">
            <div className="brand-block">
              <NavLink to="/" className="brand-title">
                {SITE.title}
              </NavLink>
              <p className="brand-kicker">Surabhi · high-school research project</p>
            </div>
            <nav className="site-nav" aria-label="Primary">
              <NavLink to="/" end>
                Home
              </NavLink>
              <NavLink to="/explorer">Explorer</NavLink>
              <NavLink to="/compare">Compare</NavLink>
              <NavLink to="/results">Results</NavLink>
              <NavLink to="/glossary">Glossary</NavLink>
              <NavLink to="/about">About</NavLink>
              <NavLink to="/model-card">Model card</NavLink>
              <ThemeToggle />
            </nav>
          </div>
        </header>
      </div>

      <main id="main" className="site-main" ref={mainRef} tabIndex={-1}>
        <Suspense fallback={<RouteFallback />}>
          <Routes>
            <Route path="/" element={<HomePage />} />
            <Route path="/explorer" element={<ExplorerPage />} />
            <Route path="/compare" element={<ComparePage />} />
            <Route path="/results" element={<ResultsPage />} />
            <Route path="/about" element={<AboutPage />} />
            <Route path="/model-card" element={<ModelCardPage />} />
            <Route path="/glossary" element={<GlossaryPage />} />
          </Routes>
        </Suspense>
      </main>

      <footer className="site-footer">
        <div className="footer-grid">
          <div>
            <p className="footer-brand">{SITE.title}</p>
            <p>
              CellGemma (<code>google/cellgemma-e4b</code>) on Tahoe-100M women&apos;s-cancer
              cell lines. Predictions are precomputed; nothing clinical is claimed.
            </p>
          </div>
          <div>
            <p className="footer-heading">Links</p>
            <ul className="footer-links">
              <li>
                <a href={SITE.githubUrl} target="_blank" rel="noreferrer">
                  GitHub repository
                </a>
              </li>
              <li>
                <NavLink to="/about#cite">How to cite</NavLink>
              </li>
              <li>
                <NavLink to="/model-card">Model card</NavLink>
              </li>
              <li>
                <NavLink to="/glossary">Glossary</NavLink>
              </li>
            </ul>
          </div>
        </div>
        <ProjectFamily />
        <p className="footer-fine">
          MIT license. Research only. Not for clinical use. Site build {__BUILD_DATE__}{' '}
          (America/New_York).
        </p>
      </footer>
    </div>
  )
}

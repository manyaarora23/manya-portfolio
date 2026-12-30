import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react'
import { constellationInfo, sections } from './scene/sections'
import './App.css'

const SceneCanvas = lazy(() => import('./scene/SceneCanvas'))

function CelestialMark() {
  return <svg className="celestial-mark" viewBox="0 0 48 48" fill="none" aria-hidden="true">
    <circle cx="24" cy="24" r="16" stroke="currentColor" strokeWidth=".8" />
    <ellipse cx="24" cy="24" rx="22" ry="8" transform="rotate(-35 24 24)" stroke="currentColor" strokeWidth=".8" />
    <path d="M24 2 27 20 45 24 28 27 24 46 20 28 3 24 20 20Z" stroke="currentColor" />
    <path d="m24 11 2 11 10 2-10 2-2 11-2-11-10-2 10-2Z" fill="currentColor" />
  </svg>
}

function SectionPanel({ selected, onClose, onNext }) {
  const close = useRef(null)
  useEffect(() => { close.current?.focus() }, [selected])
  return <aside className="section-panel" role="dialog" aria-labelledby="section-title">
    <div className="panel-top">
      <span>{constellationInfo[selected].name} · {String(selected + 1).padStart(2, '0')} / 06</span>
      <button ref={close} type="button" onClick={onClose} aria-label="Close section">×</button>
    </div>
    <h2 id="section-title">{sections[selected]}</h2>
    <div className="fine-rule" />
    <p className="sky-note">{constellationInfo[selected].skyNote}</p>
    <p>{constellationInfo[selected].description}</p>
    <button className="text-action" type="button" onClick={onClose}>Return to the sky <span>↗</span></button>
    <div className="panel-next">
      <button type="button" disabled={selected === 0} onClick={() => onNext(-1)} aria-label="Previous section">←</button>
      <button type="button" onClick={() => onNext(1)} aria-label={selected === sections.length - 1 ? 'Return to starting view' : 'Next section'}>→</button>
    </div>
  </aside>
}

function FallbackScene({ phase, onSelect }) {
  return <div className="fallback-scene">
    <div className="fallback-stars" />
    <div className="fallback-tower" aria-hidden="true">
      <div className="fallback-roof" />
      <div className="fallback-window left" /><div className="fallback-window right" />
      <div className="fallback-door"><div /><div /></div>
    </div>
    {(phase === 'ready' || phase === 'section') && <div className="fallback-links">
      {sections.map((name, i) => <button key={name} onClick={() => onSelect(i)}>✦ {name}</button>)}
    </div>}
    <p className="fallback-notice">3D rendering is unavailable in this browser.</p>
  </div>
}

function App() {
  const [phase, setPhase] = useState('entrance')
  const [selected, setSelected] = useState(null)
  const [failed, setFailed] = useState(false)
  const [indexOpen, setIndexOpen] = useState(false)
  const [returnToOrigin, setReturnToOrigin] = useState(0)
  const [reduced, setReduced] = useState(() => window.matchMedia('(prefers-reduced-motion: reduce)').matches)
  const indexButton = useRef(null)
  const navigation = useRef({ phase, selected, step: null })
  const onFailure = useCallback(() => setFailed(true), [])
  const skip = useCallback(() => {
    setPhase('ready')
    try { localStorage.setItem('manya-visited', 'true') } catch { /* Storage may be unavailable. */ }
  }, [])
  const select = useCallback(index => {
    setSelected(index)
    setIndexOpen(false)
    setPhase('section')
  }, [])
  const closeSection = useCallback(() => {
    setSelected(null)
    setPhase('ready')
    requestAnimationFrame(() => indexButton.current?.focus())
  }, [])
  const finishTraversal = useCallback(() => {
    setReturnToOrigin(value => value + 1)
    closeSection()
  }, [closeSection])
  const step = useCallback(direction => {
    if (phase === 'ready') {
      if (direction > 0) select(0)
    } else if (phase === 'section' && selected !== null) {
      const next = selected + direction
      if (next < 0) closeSection()
      else if (next < sections.length) select(next)
      else finishTraversal()
    }
  }, [phase, selected, select, closeSection, finishTraversal])
  useEffect(() => { navigation.current = { phase, selected, step } }, [phase, selected, step])
  useEffect(() => {
    let total = 0, locked = false, timer
    const wheel = event => {
      if (event.ctrlKey || !['ready', 'section'].includes(navigation.current.phase)) return
      event.preventDefault()
      clearTimeout(timer)
      timer = setTimeout(() => { total = 0; locked = false }, 250)
      if (locked) return
      const delta = event.deltaY * (event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? window.innerHeight : 1)
      if (Math.sign(delta) !== Math.sign(total)) total = 0
      total += delta
      if (Math.abs(total) >= 55) {
        navigation.current.step(Math.sign(total))
        locked = true
        total = 0
      }
    }
    const pages = event => {
      if (!['ready', 'section'].includes(navigation.current.phase)) return
      if (event.key === 'PageDown' || event.key === 'PageUp') {
        event.preventDefault()
        if (!event.repeat) navigation.current.step(event.key === 'PageDown' ? 1 : -1)
      }
    }
    window.addEventListener('wheel', wheel, { passive: false })
    window.addEventListener('keydown', pages)
    return () => {
      clearTimeout(timer)
      window.removeEventListener('wheel', wheel)
      window.removeEventListener('keydown', pages)
    }
  }, [])
  useEffect(() => {
    const media = window.matchMedia('(prefers-reduced-motion: reduce)')
    const change = event => setReduced(event.matches)
    media.addEventListener('change', change)
    return () => media.removeEventListener('change', change)
  }, [])
  useEffect(() => {
    if (phase === 'ready') {
      try { localStorage.setItem('manya-visited', 'true') } catch { /* Storage may be unavailable. */ }
    }
  }, [phase])
  useEffect(() => {
    const key = event => {
      if (event.key === 'Escape') {
        if (phase === 'section') closeSection()
        else if (indexOpen) setIndexOpen(false)
        else if (phase === 'opening' || phase === 'tour') skip()
      }
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [phase, indexOpen, closeSection, skip])

  const enter = () => {
    if (reduced || failed) skip()
    else setPhase('opening')
  }
  const replay = () => {
    setSelected(null)
    setIndexOpen(false)
    setPhase('entrance')
  }
  let returning = false
  try { returning = localStorage.getItem('manya-visited') === 'true' } catch { /* Storage may be unavailable. */ }
  const inside = phase === 'ready' || phase === 'section'
  const chapter = { entrance: 'The entrance', opening: 'Through the doors', tour: 'The panoramic reveal', ready: 'The interactive universe', section: 'The interactive universe' }[phase]

  return <main className={`experience phase-${phase} ${reduced ? 'reduced-motion' : ''}`}>
    {failed ? <FallbackScene phase={phase} onSelect={select} /> :
      <Suspense fallback={<div className="scene-loading" role="status">Preparing the observatory</div>}>
        <SceneCanvas phase={phase} setPhase={setPhase} selected={selected} onSelect={select} onStep={step} returnToOrigin={returnToOrigin} reduced={reduced} onFailure={onFailure} />
      </Suspense>}
    <div className="cinema-shade" aria-hidden="true" />
    <div className="corner-frame" aria-hidden="true"><i /><i /><i /><i /></div>
    <header className="experience-header">
      <div className="identity"><CelestialMark /><span>Manya <small>Portfolio</small></span></div>
      {!inside ? <button className="quiet-button" onClick={skip} type="button">Skip intro <span>↗</span></button> :
        <button className="quiet-button" onClick={replay} type="button">Replay intro <span>↺</span></button>}
    </header>

    {phase === 'entrance' && <section className="entrance-copy">
      <div className="eyebrow"><span /> An interactive portfolio <span /></div>
      <h1>The Universe <em>of Manya</em></h1>
      <button type="button" className="enter-button" onClick={enter}>
        <span className="button-spark" aria-hidden="true">✧</span> Enter the observatory <span aria-hidden="true">→</span>
      </button>
      {returning && <button className="return-link" type="button" onClick={skip}>Continue to the sky</button>}
    </section>}

    {(phase === 'opening' || phase === 'tour') && <div className="tour-caption" aria-live="polite">
      <div className="eyebrow"> {phase === 'opening' ? 'Entering the observatory' : 'Looking around'} </div>
      <div className={`tour-progress ${phase}`}><span /></div>
    </div>}

    {inside && phase === 'ready' && <>
      <div className="look-hint">Scroll to explore · Drag to look</div>
      <div className="index-wrap">
        {indexOpen && <div className="index-menu">
          <div className="eyebrow">Celestial index</div>
          {sections.map((name, i) => <button key={name} onClick={() => select(i)} type="button"><span>✦</span> {constellationInfo[i].name} · {name}</button>)}
        </div>}
        <button ref={indexButton} className="quiet-button" type="button" aria-expanded={indexOpen} onClick={() => setIndexOpen(!indexOpen)}>
          Constellations <span>{indexOpen ? '−' : '+'}</span>
        </button>
      </div>
    </>}
    {phase === 'ready' && <button className="start-exploring" type="button" onClick={() => select(0)}>
      Start exploring <span aria-hidden="true">→</span>
    </button>}
    {phase === 'section' && selected !== null && <SectionPanel selected={selected} onClose={closeSection} onNext={step} />}
    {phase === 'section' && <div className="section-progress" aria-label="Section navigation">
      {sections.map((name, i) => <button key={name} type="button" onClick={() => select(i)}
        aria-label={name} aria-current={selected === i ? 'step' : undefined}><span /></button>)}
      <span className="progress-hint">{selected === sections.length - 1 ? 'Scroll to return' : 'Scroll to continue'}</span>
    </div>}
    <footer className="chapter-footer">
      <span className="chapter-number">{phase === 'entrance' ? '01' : phase === 'opening' ? '02' : phase === 'tour' ? '03' : '04'}</span>
      <span className="chapter-rule" /><span>{chapter}</span>
    </footer>
  </main>
}

export default App

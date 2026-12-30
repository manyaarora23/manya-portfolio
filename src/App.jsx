import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react'
import { constellationInfo, sections } from './scene/sections'
import { ENTRY_DURATION, REVEAL_DURATION, advanceApproach } from './scene/cameraMotion'
import { useObservatoryMusic } from './audio/useObservatoryMusic'
import MusicControls from './components/MusicControls'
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

function SectionPanel({ selected, onClose, onNext, optical = false }) {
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
      <button type="button" disabled={!optical && selected === 0} onClick={() => onNext(-1)} aria-label="Previous section">←</button>
      <button type="button" onClick={() => onNext(1)} aria-label={!optical && selected === sections.length - 1 ? 'Return to starting view' : 'Next section'}>→</button>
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
  const music = useObservatoryMusic()
  const [phase, setPhase] = useState('entrance')
  const [selected, setSelected] = useState(null)
  const [failed, setFailed] = useState(false)
  const [indexOpen, setIndexOpen] = useState(false)
  const [returnToOrigin, setReturnToOrigin] = useState(0)
  const [opticalIndex, setOpticalIndex] = useState(0)
  const [opticalPanel, setOpticalPanel] = useState(false)
  const [scrollProgress, setScrollProgress] = useState(null)
  const progressRef = useRef(null)
  const [reduced, setReduced] = useState(() => window.matchMedia('(prefers-reduced-motion: reduce)').matches)
  const indexButton = useRef(null)
  const telescopeButton = useRef(null)
  const opticalExit = useRef(null)
  const opticalRead = useRef(null)
  const previousMode = useRef('entrance')
  const previousOpticalPanel = useRef(false)
  const navigation = useRef({ phase, selected, step: null })
  useEffect(() => {
    if (phase === 'telescope' && previousMode.current !== 'telescope') opticalExit.current?.focus()
    if (phase === 'ready' && previousMode.current === 'telescope') telescopeButton.current?.focus()
    if (phase === 'telescope' && !opticalPanel && previousOpticalPanel.current) opticalRead.current?.focus()
    previousMode.current = phase
    previousOpticalPanel.current = opticalPanel
  }, [phase, opticalPanel])
  const onFailure = useCallback(() => setFailed(true), [])
  const updateProgress = useCallback(value => {
    progressRef.current = value
    setScrollProgress(value)
  }, [])
  const openTelescope = useCallback(() => {
    updateProgress(null)
    setOpticalIndex(0)
    setIndexOpen(false)
    setOpticalPanel(false)
    setPhase('telescope')
  }, [updateProgress])
  const exitTelescope = useCallback(() => {
    updateProgress(null)
    setOpticalPanel(false)
    setSelected(null)
    setPhase('ready')
  }, [updateProgress])
  const approach = useCallback(distance => {
    const next = advanceApproach(progressRef.current ?? 0, distance)
    updateProgress(next === 0 ? null : next)
    if (next === 1) {
      setOpticalIndex(0)
      setIndexOpen(false)
      setOpticalPanel(false)
      setPhase('telescope')
    }
    return next
  }, [updateProgress])
  const rewind = useCallback(distance => {
    setOpticalPanel(false)
    setSelected(null)
    setPhase('ready')
    const next = advanceApproach(1, -Math.abs(distance))
    updateProgress(next === 0 ? null : next)
  }, [updateProgress])
  const openOpticalPanel = () => {
    setSelected(opticalIndex)
    setOpticalPanel(true)
  }
  const stepOptical = useCallback(direction => {
    setOpticalIndex(index => (index + direction + sections.length) % sections.length)
    if (opticalPanel) setSelected(index => (index + direction + sections.length) % sections.length)
  }, [opticalPanel])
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
      if (direction > 0) {
        if (failed) select(0)
        else openTelescope()
      }
    } else if (phase === 'telescope') {
      const next = opticalIndex + direction
      if (next < 0) rewind(120)
      else if (next >= sections.length) exitTelescope()
      else stepOptical(direction)
    } else if (phase === 'section' && selected !== null) {
      const next = selected + direction
      if (next < 0) closeSection()
      else if (next < sections.length) select(next)
      else finishTraversal()
    }
  }, [phase, selected, select, closeSection, finishTraversal, failed, openTelescope, opticalIndex, rewind, exitTelescope, stepOptical])
  useEffect(() => {
    navigation.current = { phase, selected, step, approach, rewind, failed, opticalIndex }
  }, [phase, selected, step, approach, rewind, failed, opticalIndex])
  useEffect(() => {
    let total = 0, locked = false, timer
    const wheel = event => {
      if (event.target.closest?.('.music-controls')) return
      if (event.ctrlKey || !['ready', 'section', 'telescope'].includes(navigation.current.phase)) return
      event.preventDefault()
      clearTimeout(timer)
      timer = setTimeout(() => { total = 0; locked = false }, 250)
      if (locked) return
      const delta = event.deltaY * (event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? window.innerHeight : 1)
      const nav = navigation.current
      if (nav.phase === 'ready' && !nav.failed) {
        if (nav.approach(delta) === 1) locked = true
        return
      }
      if (Math.sign(delta) !== Math.sign(total)) total = 0
      total += delta
      if (Math.abs(total) >= 55) {
        if (nav.phase === 'telescope' && nav.opticalIndex === 0 && total < 0) nav.rewind(total)
        else nav.step(Math.sign(total))
        locked = true
        total = 0
      }
    }
    const pages = event => {
      if (!['ready', 'section', 'telescope'].includes(navigation.current.phase)) return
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
        if (phase === 'telescope' && opticalPanel) { setOpticalPanel(false); setSelected(null) }
        else if (phase === 'telescope') exitTelescope()
        else if (phase === 'section') closeSection()
        else if (indexOpen) setIndexOpen(false)
        else if (phase === 'opening' || phase === 'tour') skip()
      }
      if (phase === 'telescope' && !opticalPanel && event.target.tagName !== 'SELECT' &&
        ['ArrowLeft', 'ArrowRight'].includes(event.key)) {
        event.preventDefault()
        if (!event.repeat) stepOptical(event.key === 'ArrowLeft' ? -1 : 1)
      }
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [phase, indexOpen, closeSection, skip, opticalPanel, exitTelescope, stepOptical])

  const enter = () => {
    if (!failed) {
      music.prepare()
      if (reduced) music.activate()
    }
    if (reduced || failed) skip()
    else setPhase('opening')
  }
  const replay = () => {
    updateProgress(null)
    setSelected(null)
    setIndexOpen(false)
    setPhase('entrance')
  }
  let returning = false
  try { returning = localStorage.getItem('manya-visited') === 'true' } catch { /* Storage may be unavailable. */ }
  const inside = phase === 'ready' || phase === 'section'
  const chapter = { entrance: 'The corridor', opening: 'Doors and staircase', tour: 'The observatory', ready: 'The interactive universe', section: 'The interactive universe' }[phase]

  return <main className={`experience phase-${phase} ${scrollProgress > .15 && phase === 'ready' ? 'is-approaching' : ''} ${reduced ? 'reduced-motion' : ''}`}>
    {failed ? <FallbackScene phase={phase} onSelect={select} /> :
      <Suspense fallback={<div className="scene-loading" role="status">Preparing the observatory</div>}>
        <SceneCanvas phase={phase} setPhase={setPhase} selected={selected} onSelect={select} onStep={step} returnToOrigin={returnToOrigin} reduced={reduced} onFailure={onFailure} opticalIndex={opticalIndex} onTelescope={openTelescope} scrollProgress={scrollProgress} onApproach={approach} onDoorsOpening={music.activate} />
      </Suspense>}
    <div className="cinema-shade" aria-hidden="true" />
    <div className="corner-frame" aria-hidden="true"><i /><i /><i /><i /></div>
    <MusicControls music={music} />
    {phase !== 'telescope' && <header className="experience-header">
      <div className="identity"><CelestialMark /><span>Manya <small>Portfolio</small></span></div>
      {!inside ? <button className="quiet-button" onClick={skip} type="button">Skip intro <span>↗</span></button> :
        <button className="quiet-button" onClick={replay} type="button">Replay intro <span>↺</span></button>}
    </header>}

    {phase === 'entrance' && <section className="entrance-copy">
      <div className="eyebrow"><span /> An interactive portfolio <span /></div>
      <h1>The Universe <em>of Manya</em></h1>
      <button type="button" className="enter-button" onClick={enter}>
        <span className="button-spark" aria-hidden="true">✧</span> Enter the observatory <span aria-hidden="true">→</span>
      </button>
      {returning && <button className="return-link" type="button" onClick={skip}>Continue to the sky</button>}
    </section>}

    {(phase === 'opening' || phase === 'tour') && <div className="tour-caption" aria-live="polite">
      <div className="eyebrow"> {phase === 'opening' ? 'Through the doors and up the stairs' : 'From the globe to the telescope'} </div>
      <div className={`tour-progress ${phase}`} style={{ '--progress-duration': `${phase === 'opening' ? ENTRY_DURATION : REVEAL_DURATION}s` }}><span /></div>
    </div>}

    {inside && phase === 'ready' && <>
      <div className="look-hint">{scrollProgress !== null ? 'Scroll to continue · Scroll up to return' : 'Scroll toward the telescope · Drag to look'}</div>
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
    {phase === 'ready' && !failed && <button ref={telescopeButton} className="telescope-action quiet-button" type="button" onClick={openTelescope}>
      Look through telescope <span aria-hidden="true">↗</span>
    </button>}
    {phase === 'telescope' && <>
      <div className="optical-header">
        <div><span className="eyebrow">Observatory optics</span><h2>Telescope eyepiece</h2></div>
        <button ref={opticalExit} className="quiet-button" type="button" onClick={exitTelescope}>Return to tower <span>↗</span></button>
      </div>
      {!opticalPanel && <>
        <button className="optical-focal" type="button" onClick={openOpticalPanel}
          aria-label={`Open ${constellationInfo[opticalIndex].name}, ${sections[opticalIndex]}`}>
          <span>Open constellation ↗</span>
        </button>
        <div className="optical-controls">
          <button type="button" onClick={() => stepOptical(-1)} aria-label="Previous constellation">←</button>
          <label>
            <span>{String(opticalIndex + 1).padStart(2, '0')} / 06</span>
            <select value={opticalIndex} onChange={event => setOpticalIndex(Number(event.target.value))} aria-label="Choose constellation">
              {constellationInfo.map((item, i) => <option key={item.name} value={i}>{item.name}</option>)}
            </select>
          </label>
          <button type="button" onClick={() => stepOptical(1)} aria-label="Next constellation">→</button>
          <button ref={opticalRead} className="optical-read" type="button" onClick={openOpticalPanel}>View {sections[opticalIndex]} ↗</button>
        </div>
      </>}
      {!opticalPanel && <div className="optical-scroll-hint">Scroll to adjust the telescope</div>}
      {opticalPanel && selected !== null && <SectionPanel selected={selected} optical
        onClose={() => { setOpticalPanel(false); setSelected(null) }} onNext={stepOptical} />}
    </>}
    {phase === 'section' && selected !== null && <SectionPanel selected={selected} onClose={closeSection} onNext={step} />}
    {phase === 'section' && <div className="section-progress" aria-label="Section navigation">
      {sections.map((name, i) => <button key={name} type="button" onClick={() => select(i)}
        aria-label={name} aria-current={selected === i ? 'step' : undefined}><span /></button>)}
      <span className="progress-hint">{selected === sections.length - 1 ? 'Scroll to return' : 'Scroll to continue'}</span>
    </div>}
    {phase !== 'telescope' && <footer className="chapter-footer">
      <span className="chapter-number">{phase === 'entrance' ? '01' : phase === 'opening' ? '02' : phase === 'tour' ? '03' : '04'}</span>
      <span className="chapter-rule" /><span>{chapter}</span>
    </footer>}
  </main>
}

export default App

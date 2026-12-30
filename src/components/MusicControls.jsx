import { useState } from 'react'
import { musicTracks } from '../audio/useObservatoryMusic'
import './MusicControls.css'

function MusicIcon({ enabled }) {
  return <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
    <path d="M9 17V5l11-2v12M9 8l11-2" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
    <ellipse cx="6.5" cy="17.5" rx="2.5" ry="2" stroke="currentColor" strokeWidth="1.4" />
    <ellipse cx="17.5" cy="15.5" rx="2.5" ry="2" stroke="currentColor" strokeWidth="1.4" />
    {!enabled && <path d="m3 3 18 18" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />}
  </svg>
}

export default function MusicControls({ music }) {
  const [open, setOpen] = useState(false)
  const { preferences, status, toggle, retry, setVolume, setTrack } = music
  const needsAction = status === 'blocked' || status === 'error'
  return <div className="music-controls" onKeyDown={event => {
    if (event.key === 'Escape' && open) setOpen(false)
    if (open || ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'PageUp', 'PageDown'].includes(event.key)) event.stopPropagation()
  }}>
    <div className="music-buttons">
      <button type="button" className="music-toggle" onClick={toggle}
        aria-label="Background music" aria-pressed={preferences.enabled}>
        <MusicIcon enabled={preferences.enabled} />
        <span>{preferences.enabled ? 'Music on' : 'Music off'}</span>
      </button>
      {needsAction && <button type="button" className="music-retry" onClick={retry}>Retry audio</button>}
      <button type="button" className="music-settings" aria-label="Music settings"
        aria-expanded={open} aria-controls="music-settings-panel" onClick={() => setOpen(value => !value)}>≡</button>
    </div>
    {open && <div className="music-panel" id="music-settings-panel">
      <label>Volume <span>{Math.round(preferences.volume * 100)}%</span>
        <input type="range" min="0" max="1" step=".01" value={preferences.volume}
          onChange={event => setVolume(Number(event.target.value))} />
      </label>
      <label>Soundtrack
        <select value={preferences.track} onChange={event => setTrack(event.target.value)}>
          {musicTracks.map(track => <option key={track.id} value={track.id}>{track.label}</option>)}
        </select>
      </label>
      {needsAction && <p role="status">{status === 'blocked' ? 'Playback was blocked. Enable audio to retry.' : 'Audio could not be played. Try again or choose another track.'}</p>}
      {status === 'idle' && preferences.enabled && <p>Music starts when you enter the observatory.</p>}
    </div>}
  </div>
}

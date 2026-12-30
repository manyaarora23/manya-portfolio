import { useCallback, useEffect, useRef, useState } from 'react'

export const musicTracks = [
  { id: 'option-1', label: 'Track 1' },
  { id: 'option-5', label: 'Track 5' },
]
const storageKey = 'manya-observatory-music'
const defaults = { enabled: true, volume: .35, track: 'option-1' }

function readPreferences() {
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey))
    if (!saved) return defaults
    return {
      enabled: typeof saved.enabled === 'boolean' ? saved.enabled : defaults.enabled,
      volume: Number.isFinite(saved.volume) ? Math.max(0, Math.min(1, saved.volume)) : defaults.volume,
      track: musicTracks.some(track => track.id === saved.track) ? saved.track : defaults.track,
    }
  } catch { return defaults }
}

// One player lives with the application, independently of scene and panel changes.
export function useObservatoryMusic() {
  const [preferences, setPreferences] = useState(readPreferences)
  const [status, setStatus] = useState('idle')
  const prefs = useRef(preferences)
  const player = useRef(null)
  const activated = useRef(false)
  const frame = useRef(null)
  const generation = useRef(0)
  const loadedTrack = useRef(null)

  const save = useCallback(next => {
    prefs.current = next
    setPreferences(next)
    try { localStorage.setItem(storageKey, JSON.stringify(next)) } catch { /* Storage is optional. */ }
  }, [])

  const fade = useCallback((target, duration, done) => {
    cancelAnimationFrame(frame.current)
    const audio = player.current
    if (!audio) return
    const start = audio.volume, began = performance.now()
    const tick = now => {
      if (player.current !== audio) return
      const t = Math.min(1, (now - began) / duration)
      const eased = t * t * (3 - 2 * t)
      audio.volume = Math.max(0, Math.min(1, start + (target - start) * eased))
      if (t < 1) frame.current = requestAnimationFrame(tick)
      else { frame.current = null; done?.() }
    }
    frame.current = requestAnimationFrame(tick)
  }, [])

  const play = useCallback(() => {
    const audio = player.current
    if (!audio || !activated.current || !prefs.current.enabled) return
    const attempt = ++generation.current
    cancelAnimationFrame(frame.current)
    if (loadedTrack.current !== prefs.current.track) {
      audio.src = `${import.meta.env.BASE_URL}audio/${prefs.current.track}.mp3`
      loadedTrack.current = prefs.current.track
    }
    audio.volume = 0
    setStatus('loading')
    // Call play directly from the interaction handler to retain browser activation.
    let result
    try { result = audio.play() } catch (error) { result = Promise.reject(error) }
    Promise.resolve(result).then(() => {
      if (generation.current !== attempt || player.current !== audio) return
      setStatus('playing')
      fade(prefs.current.volume, 1800)
    }).catch(error => {
      if (generation.current !== attempt || player.current !== audio) return
      setStatus(error.name === 'NotAllowedError' ? 'blocked' : 'error')
    })
  }, [fade])

  useEffect(() => {
    const audio = new Audio()
    const animation = frame
    audio.preload = 'none'
    audio.loop = true
    audio.volume = 0
    player.current = audio
    return () => {
      cancelAnimationFrame(animation.current)
      audio.pause()
      audio.removeAttribute('src')
      audio.load()
      player.current = null
      loadedTrack.current = null
    }
  }, [])

  const activate = useCallback(() => {
    if (activated.current) return
    activated.current = true
    if (prefs.current.enabled) play()
  }, [play])

  const prepare = useCallback(() => {
    const audio = player.current
    if (!audio || !prefs.current.enabled || loadedTrack.current) return
    audio.preload = 'auto'
    audio.src = `${import.meta.env.BASE_URL}audio/${prefs.current.track}.mp3`
    loadedTrack.current = prefs.current.track
  }, [])

  const toggle = useCallback(() => {
    const enabled = !prefs.current.enabled
    save({ ...prefs.current, enabled })
    if (enabled) {
      if (activated.current) play()
    } else {
      const attempt = ++generation.current
      setStatus('idle')
      fade(0, 350, () => {
        if (generation.current === attempt) player.current?.pause()
      })
    }
  }, [play, save, fade])

  const setVolume = useCallback(volume => {
    const value = Math.max(0, Math.min(1, volume))
    save({ ...prefs.current, volume: value })
    if (prefs.current.enabled && player.current && !player.current.paused) fade(value, 120)
  }, [save, fade])

  const setTrack = useCallback(track => {
    if (!musicTracks.some(item => item.id === track) || prefs.current.track === track) return
    save({ ...prefs.current, track })
    if (activated.current && prefs.current.enabled) play()
  }, [save, play])

  return { preferences, status, prepare, activate, toggle, retry: play, setVolume, setTrack }
}

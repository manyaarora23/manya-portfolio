import { useEffect, useRef } from 'react'
import * as THREE from 'three'
import { createTower } from './tower'
import { sections } from './sections'
import { constellations, constellationPositions, createConstellationMeshes } from './constellations'

const clamp = t => Math.max(0, Math.min(1, t))
const ease = t => t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2
const ENTRY = 5.5
const TOUR = 30

function panorama(t) {
  const ramp = .16
  const area = value => {
    const u = value / ramp
    return ramp * (u * u * u - .5 * u * u * u * u)
  }
  if (t < ramp) return area(t) / (1 - ramp)
  if (t > 1 - ramp) return 1 - area(1 - t) / (1 - ramp)
  return (t - ramp / 2) / (1 - ramp)
}

function disposeScene(scene) {
  const geometries = new Set(), materials = new Set(), textures = new Set()
  scene.traverse(object => {
    if (object.geometry) geometries.add(object.geometry)
    if (object.material) {
      const list = Array.isArray(object.material) ? object.material : [object.material]
      list.forEach(material => {
        materials.add(material)
        Object.values(material).forEach(value => { if (value?.isTexture) textures.add(value) })
      })
    }
  })
  geometries.forEach(g => g.dispose())
  materials.forEach(m => m.dispose())
  textures.forEach(t => t.dispose())
}

function captureEnvironment(renderer, scene) {
  const hidden = []
  let target, generator
  try {
    scene.traverse(object => {
      if (object.material?.transparent && object.visible) {
        hidden.push(object)
        object.visible = false
      }
    })
    target = new THREE.WebGLCubeRenderTarget(128)
    const camera = new THREE.CubeCamera(.1, 120, target)
    camera.position.set(0, 2, 0)
    camera.update(renderer, scene)
    generator = new THREE.PMREMGenerator(renderer)
    const environment = generator.fromCubemap(target.texture)
    scene.environment = environment.texture
    scene.environmentIntensity = .65
    scene.traverse(object => {
      if (object.material?.isMeshPhysicalMaterial && object.material.transparent) {
        object.material.envMap = environment.texture
        object.material.envMapIntensity = 1.6
        object.material.needsUpdate = true
      }
    })
    return environment
  } catch (error) {
    console.warn('Environment reflections are unavailable', error)
  } finally {
    hidden.forEach(object => { object.visible = true })
    generator?.dispose()
    target?.dispose()
  }
}

export default function SceneCanvas({ phase, setPhase, selected, onSelect, onStep, returnToOrigin, reduced, onFailure }) {
  const host = useRef(null)
  const live = useRef({ phase, selected, reduced, returnToOrigin })
  const callbacks = useRef({ setPhase, onFailure, onStep })
  const hovered = useRef(-1)
  useEffect(() => { live.current = { phase, selected, reduced, returnToOrigin } }, [phase, selected, reduced, returnToOrigin])
  useEffect(() => { callbacks.current = { setPhase, onFailure, onStep } }, [setPhase, onFailure, onStep])

  useEffect(() => {
    const element = host.current
    let renderer, world, frame, observer
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' })
      renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.6))
      renderer.outputColorSpace = THREE.SRGBColorSpace
      renderer.toneMapping = THREE.ACESFilmicToneMapping
      renderer.toneMappingExposure = 1.08
      element.prepend(renderer.domElement)
      world = createTower()
    } catch (error) {
      console.error('Unable to initialize the observatory renderer', error)
      renderer?.dispose()
      renderer?.domElement.remove()
      callbacks.current.onFailure()
      return
    }
    const { scene, doors, stars: skyStars, glowMap } = world
    const environment = captureEnvironment(renderer, scene)
    const constellationGroup = new THREE.Group()
    scene.add(constellationGroup)
    const shapes = createConstellationMeshes(constellationGroup, glowMap)
    const camera = new THREE.PerspectiveCamera(68, 1, .08, 120)
    const anchors = Array.from(element.querySelectorAll('.constellation-link'))
    const projected = new THREE.Vector3(), point = new THREE.Vector3()
    const direction = new THREE.Vector3(), lookAt = new THREE.Vector3()
    const focusDirection = new THREE.Vector3(0, .16, -1).normalize()
    const right = new THREE.Vector3(), upVector = new THREE.Vector3(0, 1, 0)
    let width = 1, height = 1
    const resize = () => {
      width = element.clientWidth || 1
      height = element.clientHeight || 1
      renderer.setSize(width, height)
      camera.aspect = width / height
      camera.updateProjectionMatrix()
    }
    observer = new ResizeObserver(resize)
    observer.observe(element)
    resize()

    let lastPhase = '', phaseStart = 0, previous = 0
    let yaw = 0, pitch = .16, viewYaw = 0, viewPitch = .16, drag = null, focus = 0, focusIndex = -1
    let lastReturn = live.current.returnToOrigin, returning = false
    const down = event => {
      if (!['ready', 'section'].includes(live.current.phase) || event.target !== renderer.domElement) return
      drag = { x: event.clientX, y: event.clientY, startX: event.clientX, startY: event.clientY, touch: event.pointerType === 'touch', mode: null }
      renderer.domElement.setPointerCapture(event.pointerId)
      renderer.domElement.classList.add('dragging')
    }
    const move = event => {
      if (!drag) return
      if (drag.touch && !drag.mode) {
        const dx = event.clientX - drag.startX, dy = event.clientY - drag.startY
        if (Math.hypot(dx, dy) < 12) return
        drag.mode = Math.abs(dy) > Math.abs(dx) ? 'scroll' : 'look'
      }
      if (drag.mode === 'scroll' || live.current.phase !== 'ready') return
      yaw -= (event.clientX - drag.x) * .003
      pitch = Math.max(-.62, Math.min(.85, pitch + (event.clientY - drag.y) * .003))
      drag.x = event.clientX
      drag.y = event.clientY
    }
    const up = event => {
      if (drag?.mode === 'scroll' && event.type === 'pointerup') {
        const distance = drag.startY - event.clientY
        if (Math.abs(distance) > 55) callbacks.current.onStep(Math.sign(distance))
      }
      drag = null
      renderer.domElement.classList.remove('dragging')
    }
    const keys = event => {
      if (live.current.phase !== 'ready' || /INPUT|TEXTAREA|SELECT/.test(event.target.tagName)) return
      if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(event.key)) event.preventDefault()
      if (event.key === 'ArrowLeft') yaw += .12
      if (event.key === 'ArrowRight') yaw -= .12
      if (event.key === 'ArrowUp') pitch = Math.min(.85, pitch + .1)
      if (event.key === 'ArrowDown') pitch = Math.max(-.62, pitch - .1)
    }
    renderer.domElement.addEventListener('pointerdown', down)
    renderer.domElement.addEventListener('pointermove', move)
    renderer.domElement.addEventListener('pointerup', up)
    renderer.domElement.addEventListener('pointercancel', up)
    window.addEventListener('keydown', keys)
    const render = time => {
      const delta = previous ? Math.min((time - previous) / 1000, .15) : 0
      previous = time
      const current = live.current
      if (current.returnToOrigin !== lastReturn) {
        lastReturn = current.returnToOrigin
        yaw = viewYaw - Math.atan2(Math.sin(viewYaw), Math.cos(viewYaw))
        pitch = .16
        returning = true
      }
      if (current.phase !== lastPhase) {
        lastPhase = current.phase
        phaseStart = time
        if (lastPhase === 'entrance') {
          yaw = 0; viewYaw = 0; pitch = .16; viewPitch = .16; focus = 0; focusIndex = -1
        }
      }
      const elapsed = (time - phaseStart) / 1000
      if (current.phase === 'entrance') {
        camera.position.set(0, 2.85, camera.aspect < .8 ? 34 : 18.5)
        camera.lookAt(lookAt.set(camera.aspect < .8 ? 0 : -1.8, 5.8, 2))
        doors.forEach(door => { door.rotation.y = 0 })
      } else if (current.phase === 'opening') {
        if (current.reduced) callbacks.current.setPhase('ready')
        const open = ease(clamp(elapsed / 3.6))
        const travel = ease(clamp((elapsed - .55) / (ENTRY - .55)))
        doors[0].rotation.y = open * Math.PI * .49
        doors[1].rotation.y = -open * Math.PI * .49
        camera.position.set(0, THREE.MathUtils.lerp(2.85, 1.7, travel), THREE.MathUtils.lerp(camera.aspect < .8 ? 34 : 18.5, 0, travel))
        lookAt.set(THREE.MathUtils.lerp(camera.aspect < .8 ? 0 : -1.8, 0, travel), THREE.MathUtils.lerp(5.8, 2.4, travel), THREE.MathUtils.lerp(2, -6, travel))
        camera.lookAt(lookAt)
        if (elapsed >= ENTRY) callbacks.current.setPhase(current.reduced ? 'ready' : 'tour')
      } else if (current.phase === 'tour') {
        const t = clamp(elapsed / TOUR), angle = panorama(t) * Math.PI * 2
        doors[0].rotation.y = Math.PI * .49
        doors[1].rotation.y = -Math.PI * .49
        camera.position.set(Math.sin(angle) * .08, 1.7, Math.cos(angle) * .08 - .08)
        direction.set(-Math.sin(angle), .16 + Math.sin(t * Math.PI * 2) * .035, -Math.cos(angle))
        camera.lookAt(lookAt.copy(camera.position).add(direction))
        if (t >= 1 || current.reduced) callbacks.current.setPhase('ready')
      } else {
        doors[0].rotation.y = Math.PI * .49
        doors[1].rotation.y = -Math.PI * .49
        const targetFocus = current.phase === 'section' && current.selected !== null ? 1 : 0
        if (targetFocus) focusIndex = current.selected
        focus = current.reduced ? targetFocus : THREE.MathUtils.damp(focus, targetFocus, 4, delta)
        camera.position.set(0, 1.7, 0)
        const smoothing = current.reduced ? 1 : 1 - Math.exp(-(returning ? 2.5 : 10) * delta)
        viewYaw = THREE.MathUtils.lerp(viewYaw, yaw, smoothing)
        viewPitch = THREE.MathUtils.lerp(viewPitch, pitch, smoothing)
        if (Math.abs(viewYaw - yaw) < .001 && Math.abs(viewPitch - pitch) < .001) returning = false
        direction.set(-Math.sin(viewYaw), viewPitch, -Math.cos(viewYaw)).normalize()
        if (focus < .001) focusDirection.copy(direction)
        if (targetFocus && focusIndex >= 0) {
          const toward = constellationPositions[focusIndex].center.clone().sub(camera.position).normalize()
          right.crossVectors(toward, upVector).normalize()
          if (camera.aspect < .8) toward.y -= .18
          else toward.addScaledVector(right, .14)
          toward.normalize()
          focusDirection.lerp(toward, current.reduced ? 1 : 1 - Math.exp(-5 * delta)).normalize()
        }
        if (focusIndex >= 0 && focus > .001) {
          direction.lerp(focusDirection, focus).normalize()
          camera.position.addScaledVector(focusDirection, focus * .4)
        }
        camera.lookAt(lookAt.copy(camera.position).add(direction))
      }
      const exteriorFov = camera.aspect < .8 ? 68 : 58
      const fov = current.phase === 'entrance' ? exteriorFov :
        current.phase === 'opening' ? THREE.MathUtils.lerp(exteriorFov, 68, ease(clamp(elapsed / ENTRY))) : 68 - focus * 40
      skyStars.material.uniforms.time.value = current.reduced ? 0 : time / 1000
      if (camera.fov !== fov) { camera.fov = fov; camera.updateProjectionMatrix() }
      camera.updateMatrixWorld()
      const interactive = current.phase === 'ready' || current.phase === 'section'
      constellationGroup.visible = interactive
      if (interactive) shapes.forEach(({ lines, glowMaterial, coreMaterial }, i) => {
        const active = current.selected === i || hovered.current === i
        const visibility = current.phase === 'section' && current.selected !== i ? 1 - focus * .97 : 1
        lines.material.opacity = (active ? .85 : .24) * visibility
        glowMaterial.opacity = (active ? .8 : .4) * visibility
        coreMaterial.opacity = visibility
      })
      anchors.forEach((anchor, i) => {
        projected.copy(constellationPositions[i].center).project(camera)
        const visible = current.phase === 'ready' && projected.z > -1 && projected.z < 1 && Math.abs(projected.x) < .94 && Math.abs(projected.y) < .9
        anchor.style.visibility = visible ? 'visible' : 'hidden'
        if (!visible) return
        anchor.style.left = `${(projected.x * .5 + .5) * width}px`
        anchor.style.top = `${(-projected.y * .5 + .5) * height}px`
        let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity
        constellationPositions[i].points.forEach(p => {
          point.copy(p).project(camera)
          minX = Math.min(minX, point.x); maxX = Math.max(maxX, point.x)
          minY = Math.min(minY, point.y); maxY = Math.max(maxY, point.y)
        })
        anchor.style.width = `${Math.max(48, (maxX - minX) * width / 2 + 20)}px`
        anchor.style.height = `${Math.max(48, (maxY - minY) * height / 2 + 20)}px`
      })
      renderer.render(scene, camera)
      frame = requestAnimationFrame(render)
    }
    frame = requestAnimationFrame(render)
    return () => {
      cancelAnimationFrame(frame)
      observer.disconnect()
      window.removeEventListener('keydown', keys)
      renderer.domElement.removeEventListener('pointerdown', down)
      renderer.domElement.removeEventListener('pointermove', move)
      renderer.domElement.removeEventListener('pointerup', up)
      renderer.domElement.removeEventListener('pointercancel', up)
      renderer.domElement.remove()
      disposeScene(scene)
      environment?.dispose()
      renderer.dispose()
    }
  }, [])

  return <div className={`canvas-host ${phase === 'ready' ? 'can-look' : ''}`} ref={host}>
    {sections.map((name, index) => <button
      type="button" className="constellation-link" key={name}
      tabIndex={phase === 'ready' ? 0 : -1}
      onClick={() => onSelect(index)}
      onPointerEnter={() => { hovered.current = index }}
      onPointerLeave={() => { hovered.current = -1 }}
      onFocus={() => { hovered.current = index }}
      onBlur={() => { hovered.current = -1 }}
      aria-label={`Explore ${constellations[index].name}, ${name}`}
    ><span className="constellation-label">{constellations[index].name} · {name}</span></button>)}
  </div>
}

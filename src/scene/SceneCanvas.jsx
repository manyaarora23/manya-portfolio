import { useEffect, useRef } from 'react'
import * as THREE from 'three'
import { createTower } from './tower'
import { sections } from './sections'
import { constellations, constellationPositions, createConstellationMeshes } from './constellations'
import { smoothMove, entryPose, revealPose, ENTRY_DURATION, REVEAL_DURATION } from './cameraMotion'
import { TOWER_Y, TOWER_Z, DOOR_Z, VIEW_START, VIEW_YAW, VIEW_PITCH } from './layout'
import { createEyepiece, opticalBlend } from './eyepiece'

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
    camera.position.set(0, TOWER_Y + 2, TOWER_Z)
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

export default function SceneCanvas({ phase, setPhase, selected, onSelect, onStep, returnToOrigin, reduced, onFailure, opticalIndex, onTelescope, scrollProgress, onApproach, onDoorsOpening }) {
  const host = useRef(null)
  const live = useRef({ phase, selected, reduced, returnToOrigin, opticalIndex, scrollProgress })
  const callbacks = useRef({ setPhase, onFailure, onStep, onTelescope, onApproach, onDoorsOpening })
  const hovered = useRef(-1)
  useEffect(() => { live.current = { phase, selected, reduced, returnToOrigin, opticalIndex, scrollProgress } }, [phase, selected, reduced, returnToOrigin, opticalIndex, scrollProgress])
  useEffect(() => { callbacks.current = { setPhase, onFailure, onStep, onTelescope, onApproach, onDoorsOpening } }, [setPhase, onFailure, onStep, onTelescope, onApproach, onDoorsOpening])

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
    const { scene, doors, stars: skyStars, instrumentRotors, glowMap, eyepiece } = world
    const environment = captureEnvironment(renderer, scene)
    const constellationGroup = new THREE.Group()
    scene.add(constellationGroup)
    const shapes = createConstellationMeshes(constellationGroup, glowMap)
    const camera = new THREE.PerspectiveCamera(68, 1, .08, 120)
    const optics = createEyepiece(constellations, Math.min(window.devicePixelRatio, 1.6))
    const eye = new THREE.Vector3().setFromMatrixPosition(eyepiece.matrixWorld)
    const axis = new THREE.Vector3(1, 0, 0).transformDirection(eyepiece.matrixWorld)
    const eyeCamera = eye.clone().addScaledVector(axis, -.42)
    const eyeRotation = new THREE.Quaternion().setFromRotationMatrix(
      new THREE.Matrix4().lookAt(eyeCamera, eyeCamera.clone().add(axis), new THREE.Vector3(0, 1, 0))
    )
    const pick = new THREE.Raycaster(), pointer = new THREE.Vector2()
    const telescopeTarget = new THREE.Sphere(eye.clone().addScaledVector(axis, .55), 1)
    let savedView = null, opticalProgress = 0, opticalTime = 0
    let region = 0, previousRegion = 0, adjustment = 1
    const anchors = Array.from(element.querySelectorAll('.constellation-link'))
    const projected = new THREE.Vector3(), point = new THREE.Vector3()
    const direction = new THREE.Vector3(), lookAt = new THREE.Vector3()
    const focusDirection = new THREE.Vector3(0, .16, -1).normalize()
    const right = new THREE.Vector3(), upVector = new THREE.Vector3(0, 1, 0)
    const rotorTurn = new THREE.Quaternion()
    let width = 1, height = 1
    const resize = () => {
      width = element.clientWidth || 1
      height = element.clientHeight || 1
      renderer.setSize(width, height)
      camera.aspect = width / height
      camera.updateProjectionMatrix()
      optics.resize(width / height)
    }
    observer = new ResizeObserver(resize)
    observer.observe(element)
    resize()

    let lastPhase = '', phaseStart = 0, previous = 0, doorCueSent = false
    let yaw = VIEW_YAW, pitch = VIEW_PITCH, viewYaw = VIEW_YAW, viewPitch = VIEW_PITCH, drag = null, focus = 0, focusIndex = -1
    let lastReturn = live.current.returnToOrigin, returning = false
    const down = event => {
      if (!['ready', 'section', 'telescope'].includes(live.current.phase) || event.target !== renderer.domElement) return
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
      if (drag.mode === 'scroll') {
        if (live.current.phase === 'ready') {
          callbacks.current.onApproach(drag.y - event.clientY)
          drag.scrubbed = true
          drag.y = event.clientY
        }
        return
      }
      if (live.current.phase !== 'ready' || live.current.scrollProgress !== null) return
      yaw -= (event.clientX - drag.x) * .003
      pitch = Math.max(-.62, Math.min(.85, pitch + (event.clientY - drag.y) * .003))
      drag.x = event.clientX
      drag.y = event.clientY
    }
    const up = event => {
      if (drag && event.type === 'pointerup' && live.current.phase === 'ready' &&
        Math.hypot(event.clientX - drag.startX, event.clientY - drag.startY) < 6) {
        const bounds = renderer.domElement.getBoundingClientRect()
        pointer.set((event.clientX - bounds.left) / bounds.width * 2 - 1, -(event.clientY - bounds.top) / bounds.height * 2 + 1)
        pick.setFromCamera(pointer, camera)
        if (pick.ray.intersectsSphere(telescopeTarget)) callbacks.current.onTelescope()
      }
      if (drag?.mode === 'scroll' && !drag.scrubbed && event.type === 'pointerup') {
        const distance = drag.startY - event.clientY
        if (Math.abs(distance) > 55) callbacks.current.onStep(Math.sign(distance))
      }
      drag = null
      renderer.domElement.classList.remove('dragging')
    }
    const keys = event => {
      if (live.current.phase !== 'ready' || live.current.scrollProgress !== null || /INPUT|TEXTAREA|SELECT/.test(event.target.tagName)) return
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
      const observing = current.phase === 'telescope'
      const scrubbing = current.scrollProgress !== null && (current.phase === 'ready' || observing)
      if ((observing || scrubbing) && !savedView) {
        savedView = { position: camera.position.clone(), rotation: camera.quaternion.clone() }
        opticalTime = 0
        region = current.opticalIndex; previousRegion = region; adjustment = 1
      }
      if (observing && lastPhase !== 'telescope') {
        opticalTime = current.scrollProgress === 1 ? 1.15 : 0
      }
      if (observing) {
        if (opticalProgress >= .98 || current.reduced) opticalTime += delta
        if (region !== current.opticalIndex) {
          previousRegion = region
          region = current.opticalIndex
          adjustment = 0
          opticalTime = 0
        }
        adjustment = Math.min(1, adjustment + delta / 1.35)
      }
      opticalProgress = scrubbing ? (current.reduced ? Number(current.scrollProgress === 1) :
        THREE.MathUtils.damp(opticalProgress, current.scrollProgress, 8, delta)) :
        current.reduced ? Number(observing) :
          THREE.MathUtils.clamp(opticalProgress + (observing ? 1 : -1) * delta / 1.65, 0, 1)
      instrumentRotors.forEach(({ group, base, axis, speed }, index) => {
        const angle = current.reduced ? 0 : index === 3 ? time / 1000 * speed : Math.sin(time / 1000 * speed) * .12
        group.quaternion.copy(base).multiply(rotorTurn.setFromAxisAngle(axis, angle))
      })
      if (current.returnToOrigin !== lastReturn) {
        lastReturn = current.returnToOrigin
        yaw = viewYaw - Math.atan2(Math.sin(viewYaw - VIEW_YAW), Math.cos(viewYaw - VIEW_YAW))
        pitch = VIEW_PITCH
        returning = true
      }
      if (current.phase !== lastPhase) {
        lastPhase = current.phase
        phaseStart = time
        if (lastPhase === 'entrance') {
          doorCueSent = false
          yaw = VIEW_YAW; viewYaw = VIEW_YAW; pitch = VIEW_PITCH; viewPitch = VIEW_PITCH; focus = 0; focusIndex = -1
        }
      }
      const elapsed = (time - phaseStart) / 1000
      if (current.phase === 'entrance') {
        camera.position.set(0, 1.7, 37)
        camera.lookAt(lookAt.set(0, 2.8, DOOR_Z))
        doors.forEach(door => { door.rotation.y = 0 })
      } else if (current.phase === 'opening') {
        if (current.reduced) callbacks.current.setPhase('ready')
        const pose = entryPose(elapsed)
        if (pose.doors > 0 && !doorCueSent) {
          doorCueSent = true
          callbacks.current.onDoorsOpening()
        }
        doors[0].rotation.y = pose.doors * Math.PI * .49
        doors[1].rotation.y = -pose.doors * Math.PI * .49
        camera.position.fromArray(pose.position)
        camera.lookAt(lookAt.fromArray(pose.target))
        if (elapsed >= ENTRY_DURATION) callbacks.current.setPhase(current.reduced ? 'ready' : 'tour')
      } else if (current.phase === 'tour') {
        const pose = revealPose(elapsed)
        doors[0].rotation.y = Math.PI * .49
        doors[1].rotation.y = -Math.PI * .49
        camera.position.fromArray(pose.position)
        camera.lookAt(lookAt.fromArray(pose.target))
        if (elapsed >= REVEAL_DURATION || current.reduced) callbacks.current.setPhase('ready')
      } else if (observing) {
        doors[0].rotation.y = Math.PI * .49
        doors[1].rotation.y = -Math.PI * .49
      } else {
        doors[0].rotation.y = Math.PI * .49
        doors[1].rotation.y = -Math.PI * .49
        const targetFocus = current.phase === 'section' && current.selected !== null ? 1 : 0
        if (targetFocus) focusIndex = current.selected
        focus = current.reduced ? targetFocus : THREE.MathUtils.damp(focus, targetFocus, 4, delta)
        camera.position.fromArray(VIEW_START)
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
      if (savedView && opticalProgress > 0) {
        const travel = scrubbing ? opticalProgress : smoothMove(opticalProgress)
        camera.position.lerpVectors(savedView.position, eyeCamera, travel)
        camera.position.y += Math.sin(Math.PI * travel) * .12
        camera.quaternion.slerpQuaternions(savedView.rotation, eyeRotation, travel)
      } else if (savedView && !observing) {
        camera.position.copy(savedView.position)
        camera.quaternion.copy(savedView.rotation)
        savedView = null
      }
      const exteriorFov = camera.aspect < .8 ? 68 : 58
      const fov = current.phase === 'entrance' ? exteriorFov :
        current.phase === 'opening' ? THREE.MathUtils.lerp(exteriorFov, 68, smoothMove(elapsed / ENTRY_DURATION)) : 68 - focus * 40
      skyStars.material.uniforms.time.value = current.reduced ? 0 : time / 1000
      if (camera.fov !== fov) { camera.fov = fov; camera.updateProjectionMatrix() }
      camera.updateMatrixWorld()
      const interactive = current.phase === 'ready' || current.phase === 'section' || current.phase === 'tour'
      constellationGroup.visible = interactive
      if (interactive) shapes.forEach(({ lines, glowMaterial, coreMaterial }, i) => {
        const active = current.selected === i || hovered.current === i
        const visibility = current.phase === 'section' && current.selected !== i ? 1 - focus * .97 : 1
        lines.material.opacity = (active ? .9 : .5) * visibility
        glowMaterial.opacity = (active ? .85 : .55) * visibility
        coreMaterial.opacity = visibility
      })
      anchors.forEach((anchor, i) => {
        projected.copy(constellationPositions[i].center).project(camera)
        const visible = current.phase === 'ready' && (current.scrollProgress ?? 0) < .15 && projected.z > -1 && projected.z < 1 && Math.abs(projected.x) < .94 && Math.abs(projected.y) < .9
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
      const lensOpacity = opticalBlend(opticalProgress)
      if (lensOpacity < .999) renderer.render(scene, camera)
      if (lensOpacity > 0) {
        optics.update({
          index: region, previous: previousRegion, adjustment: current.reduced ? 1 : adjustment,
          reveal: current.reduced ? 1 : THREE.MathUtils.clamp((opticalTime - 1.15) / 2, 0, 1), opacity: lensOpacity,
        })
        renderer.autoClear = lensOpacity >= .999
        if (!renderer.autoClear) renderer.clearDepth()
        renderer.render(optics.scene, optics.camera)
        renderer.autoClear = true
      }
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
      disposeScene(optics.scene)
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

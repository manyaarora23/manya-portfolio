import { TOWER_Y, TOWER_Z, DOOR_Z, STAIR_TOP_Z, STAIR_START_Z, VIEW_START, VIEW_YAW, VIEW_PITCH, stairOffset } from './layout.js'

export const ENTRY_DURATION = 13
export const REVEAL_DURATION = 36
export const clamp01 = value => Math.max(0, Math.min(1, value))
// Wheel and touch distances scrub the approach over a consistent travel range.
export const advanceApproach = (progress, distance) => clamp01(progress + distance / 700)
export function smoothMove(value) {
  const t = clamp01(value)
  return t * t * t * (t * (t * 6 - 15) + 10)
}
const mix = (a, b, t) => a + (b - a) * t
const blend = (a, b, t) => a.map((v, i) => mix(v, b[i], t))
function keyframe(time, frames) {
  for (let i = 1; i < frames.length; i++) {
    const [end, value] = frames[i], [start, previous] = frames[i - 1]
    if (time <= end) return blend(previous, value, smoothMove((time - start) / (end - start)))
  }
  return frames[frames.length - 1][1]
}

export function entryPose(time) {
  const z = keyframe(time, [
    [0, [37]], [5.5, [9.8]], [8, [7.2]], [ENTRY_DURATION, [TOWER_Z + 8.4]],
  ])[0]
  const stairProgress = clamp01((STAIR_START_Z - z) / (STAIR_START_Z - (STAIR_TOP_Z + .12)))
  const position = [stairOffset(z), 1.7 + TOWER_Y * stairProgress, z]
  // At the end of the landing the view opens onto the globe.
  const target = keyframe(time, [
    [0, [0, 2.8, DOOR_Z]], [5.5, [0, 2.8, DOOR_Z]],
    [8, [0, TOWER_Y + 1.1, STAIR_TOP_Z]],
    [ENTRY_DURATION, [0, TOWER_Y + 3, TOWER_Z]],
  ])
  if (z < STAIR_START_Z) target[0] += stairOffset(Math.max(STAIR_TOP_Z, z - 2)) * smoothMove((STAIR_START_Z - z) / 2)
  return { position, target, doors: smoothMove((time - 4.2) / 2.8) }
}

// A continuous spline keeps the camera clear of the instrument as it passes
// the globe, looks out through the windows, and reaches the telescope.
const route = [
  [0, 6.5, TOWER_Z + 6], [-3.5, 6.5, TOWER_Z + 5.5],
  [-5.4, 6.5, TOWER_Z + .8], [-4.5, 6.5, TOWER_Z - 4.5],
  [0, 6.5, TOWER_Z - 7], [2.8, 6.5, TOWER_Z - 5.3], VIEW_START,
]
const targets = [
  [0, TOWER_Y + 3, TOWER_Z], [0, TOWER_Y + 3, TOWER_Z],
  [-11, 10, TOWER_Z + 1], [-5, 10, TOWER_Z - 15],
  [1, 10, TOWER_Z - 15], [6.44, 7.1, TOWER_Z - 6.3],
  [VIEW_START[0] - Math.sin(VIEW_YAW) * 4, VIEW_START[1] + VIEW_PITCH * 4, VIEW_START[2] - Math.cos(VIEW_YAW) * 4],
]
function spline(points, progress) {
  const t = clamp01(progress) * (points.length - 1)
  const i = Math.min(points.length - 2, Math.floor(t)), f = t - i
  const a = points[Math.max(0, i - 1)], b = points[i]
  const c = points[i + 1], d = points[Math.min(points.length - 1, i + 2)]
  return b.map((v, k) => .5 * ((2 * v) + (-a[k] + c[k]) * f +
    (2 * a[k] - 5 * v + 4 * c[k] - d[k]) * f * f +
    (-a[k] + 3 * v - 3 * c[k] + d[k]) * f * f * f))
}
export function revealPose(time) {
  const globe = targets[0]
  if (time < 2.5) {
    const t = smoothMove(time / 2.5)
    return { position: [0, 6.5, TOWER_Z + mix(8.4, 6, t)], target: globe }
  }
  if (time < 22.5) {
    const angle = smoothMove((time - 2.5) / 20) * Math.PI * 2
    return {
      position: [Math.sin(angle) * 6, 6.5, TOWER_Z + Math.cos(angle) * 6],
      target: globe,
    }
  }
  const progress = smoothMove((time - 22.5) / (REVEAL_DURATION - 22.5))
  return { position: spline(route, progress), target: spline(targets, progress) }
}

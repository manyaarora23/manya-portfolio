import test from 'node:test'
import assert from 'node:assert/strict'
import { entryPose, revealPose, ENTRY_DURATION, REVEAL_DURATION, smoothMove, advanceApproach } from '../src/scene/cameraMotion.js'
import { TOWER_Y, TOWER_Z, DOOR_Z, STAIR_START_Z, VIEW_START, stairOffset } from '../src/scene/layout.js'

const near = (a, b, tolerance = 1e-5) => assert.ok(Math.abs(a - b) < tolerance, `${a} ≈ ${b}`)

test('doors open before the camera climbs the separate staircase', () => {
  assert.ok(entryPose(0).position[2] > DOOR_Z)
  assert.equal(entryPose(4).doors, 0)
  assert.equal(entryPose(7).doors, 1)
  assert.ok(entryPose(7).position[2] > STAIR_START_Z)
  near(entryPose(ENTRY_DURATION).position[1], TOWER_Y + 1.7)
  assert.ok(entryPose(ENTRY_DURATION).position[2] < STAIR_START_Z)
})

test('the reveal joins the landing and ends at the telescope viewing position', () => {
  const landing = entryPose(ENTRY_DURATION), start = revealPose(0), end = revealPose(REVEAL_DURATION)
  landing.position.forEach((v, i) => near(v, start.position[i]))
  landing.target.forEach((v, i) => near(v, start.target[i]))
  VIEW_START.forEach((v, i) => near(v, end.position[i]))
  for (let i = 0; i <= 100; i++) {
    const [x, , z] = revealPose(REVEAL_DURATION * i / 100).position
    assert.ok(Math.hypot(x, z - TOWER_Z) > 3.2, 'camera clears the globe')
  }
})

test('easing stays bounded', () => {
  assert.equal(smoothMove(-1), 0)
  assert.equal(smoothMove(2), 1)
})

test('scrolling scrubs the telescope approach in either direction', () => {
  near(advanceApproach(0, 350), .5)
  near(advanceApproach(.5, -175), .25)
  assert.equal(advanceApproach(.9, 500), 1)
  assert.equal(advanceApproach(.1, -500), 0)
})

test('the reveal makes a complete spatial orbit and joins the onward route', () => {
  const halfway = revealPose(12.5).position
  near(halfway[0], 0)
  near(halfway[2], TOWER_Z - 6)
  const before = revealPose(22.5 - 1e-5).position
  const after = revealPose(22.5 + 1e-5).position
  before.forEach((v, i) => near(v, after[i]))
  const stair = entryPose(10).position
  near(stair[0], stairOffset(stair[2]))
})

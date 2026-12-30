import test from 'node:test'
import assert from 'node:assert/strict'
import { createEyepiece, opticalBlend, opticalRadius } from '../src/scene/eyepiece.js'
import { constellations } from '../src/scene/constellations.js'

test('optical field fits landscape and portrait viewports', () => {
  assert.equal(opticalRadius(2), .8)
  assert.equal(opticalRadius(.5), .4)
  assert.equal(opticalBlend(.62), 0)
  assert.equal(opticalBlend(1), 1)
  assert.ok(opticalBlend(.8) > 0 && opticalBlend(.8) < 1)
})

test('switching regions preserves the six patterns and reveals lines after stars', () => {
  const optics = createEyepiece(constellations, 1)
  optics.resize(.6)
  const groups = optics.scene.children.filter(child => child.isGroup)
  assert.equal(groups.length, 6)
  groups.forEach((group, i) => {
    const line = group.children.find(child => child.isLineSegments)
    assert.equal(line.geometry.attributes.position.count, constellations[i].lines.length * 2)
  })
  optics.update({ index: 0, previous: 0, adjustment: 1, reveal: .25, opacity: 1 })
  assert.equal(groups[0].children.find(child => child.isLineSegments).material.opacity, 0)
  optics.update({ index: 1, previous: 0, adjustment: .5, reveal: 1, opacity: 1 })
  assert.equal(groups.filter(group => group.visible).length, 2)
  optics.update({ index: 1, previous: 0, adjustment: 1, reveal: 1, opacity: 1 })
  assert.equal(groups.filter(group => group.visible).length, 1)
  assert.ok(groups[1].children.find(child => child.isLineSegments).material.opacity > 0)
})

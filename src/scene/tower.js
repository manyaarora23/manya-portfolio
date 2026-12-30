import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { stoneTexture, woodTexture, radialTimberTexture, skyTexture, radialTexture, grainTexture, galaxyTexture, glazingTexture, glassNormalTexture } from './textures'
import { createStars } from './sky'
import { TOWER_Y, TOWER_Z, TOWER_SCALE, STAIR_TOP_Z, STAIR_START_Z, DOOR_Z, stairOffset } from './layout'

const TAU = Math.PI * 2
const V = (x, y, z) => new THREE.Vector3(x, y, z)

function mesh(parent, geometry, material, x = 0, y = 0, z = 0) {
  const object = new THREE.Mesh(geometry, material)
  object.position.set(x, y, z)
  parent.add(object)
  return object
}

function box(parent, material, x, y, z, w, h, d) {
  const geometry = new THREE.BoxGeometry(w, h, d)
  // Keep the stone courses at a consistent scale across different pieces.
  const uv = geometry.attributes.uv, normal = geometry.attributes.normal
  for (let i = 0; i < uv.count; i++) {
    const nx = Math.abs(normal.getX(i)), ny = Math.abs(normal.getY(i))
    uv.setXY(i, uv.getX(i) * (nx > .5 ? d : w), uv.getY(i) * (ny > .5 ? d : h))
  }
  return mesh(parent, geometry, material, x, y, z)
}

function cylinder(parent, material, x, y, z, top, bottom, height, sides = 16) {
  return mesh(parent, new THREE.CylinderGeometry(top, bottom, height, sides), material, x, y, z)
}

function ring(parent, material, radius, thickness, x, y, z, horizontal = true) {
  const object = mesh(parent, new THREE.TorusGeometry(radius, thickness, 7, 48), material, x, y, z)
  if (horizontal) object.rotation.x = Math.PI / 2
  return object
}

function tube(parent, material, points, radius, closed = false) {
  const curve = new THREE.CatmullRomCurve3(points.map(p => V(...p)), closed)
  return mesh(parent, new THREE.TubeGeometry(curve, Math.max(12, points.length * 2), radius, 6, closed), material)
}

function archPath(width, bottom, shoulder, top) {
  const p = new THREE.Path()
  p.moveTo(-width / 2, bottom)
  p.lineTo(-width / 2, shoulder)
  p.quadraticCurveTo(-width / 2, top - (top - shoulder) * .38, 0, top)
  p.quadraticCurveTo(width / 2, top - (top - shoulder) * .38, width / 2, shoulder)
  p.lineTo(width / 2, bottom)
  return p
}

function archTrim(parent, material, width, bottom, shoulder, top, z, thickness) {
  const points = archPath(width, bottom, shoulder, top).getPoints(24)
  tube(parent, material, points.map(p => [p.x, p.y, z]), thickness)
}

function windowBay(parent, m, width) {
  // The wall and its opening share the bay's tangent plane. The glazing sits
  // inside the masonry reveal, leaving the sky visible through the opening.
  const wall = new THREE.Shape()
  wall.moveTo(-width / 2, 0)
  wall.lineTo(width / 2, 0)
  wall.lineTo(width / 2, 7.86)
  wall.lineTo(-width / 2, 7.86)
  wall.closePath()
  const opening = archPath(3.57, .85, 4.43, 7.15)
  opening.closePath()
  wall.holes.push(opening)
  mesh(parent, new THREE.ExtrudeGeometry(wall, { depth: .48, bevelEnabled: false, curveSegments: 24 }), m.stone, 0, 0, -.24)
  const pane = new THREE.ShapeGeometry(new THREE.Shape(opening.getPoints(24)))
  const uv = pane.attributes.uv
  const pos = pane.attributes.position
  for (let i = 0; i < uv.count; i++) uv.setXY(i, (pos.getX(i) + 1.785) / 3.57, (pos.getY(i) - .85) / 6.3)
  mesh(parent, pane, m.glass)
  mesh(parent, pane.clone(), m.reflection, 0, 0, -.012)
  archBand(parent, m.stone, 4.08, 3.57, 4.43, 7.58, 7.15, .23, -.46)
  box(parent, m.stone, 0, .8, 0, 3.75, .17, .68)
}

// A shallow masonry band around a pointed opening. In a bay, x is arc length
// and z is radial depth, so the stone follows the glazing instead of cutting it.
function archBand(parent, material, outerWidth, innerWidth, spring, outerTop, innerTop, depth, z, radius = 0, angle = 0) {
  const crown = (width, top) => {
    const path = new THREE.Path()
    path.moveTo(-width / 2, spring)
    path.quadraticCurveTo(-width / 2, top - (top - spring) * .38, 0, top)
    path.quadraticCurveTo(width / 2, top - (top - spring) * .38, width / 2, spring)
    return path.getPoints(18)
  }
  const outside = crown(outerWidth, outerTop), inside = crown(innerWidth, innerTop).reverse()
  const shape = new THREE.Shape([...outside, ...inside])
  const geometry = new THREE.ExtrudeGeometry(shape, {
    depth, bevelEnabled: true, bevelSize: .025, bevelThickness: .018, bevelSegments: 2,
  })
  if (radius) {
    const position = geometry.attributes.position
    for (let i = 0; i < position.count; i++) {
      const a = angle + position.getX(i) / radius
      const r = radius + z + position.getZ(i)
      position.setXYZ(i, Math.sin(a) * r, position.getY(i), Math.cos(a) * r)
    }
    geometry.computeVertexNormals()
    return mesh(parent, geometry, material)
  }
  return mesh(parent, geometry, material, 0, 0, z)
}

// Chamfered blocks catch the light along the edges of the principal portal.
function masonryBlock(parent, material, x, y, z, width, height, depth) {
  const shape = new THREE.Shape()
  shape.moveTo(-width / 2, -height / 2)
  shape.lineTo(width / 2, -height / 2)
  shape.lineTo(width / 2, height / 2)
  shape.lineTo(-width / 2, height / 2)
  shape.closePath()
  const geometry = new THREE.ExtrudeGeometry(shape, {
    depth, bevelEnabled: true, bevelSize: .025, bevelThickness: .025, bevelSegments: 1,
  })
  return mesh(parent, geometry, material, x, y, z - depth / 2)
}

function masonryCylinder(parent, material, x, y, z, top, bottom, height, sides) {
  const object = cylinder(parent, material, x, y, z, top, bottom, height, sides)
  const uv = object.geometry.attributes.uv
  const circumference = Math.PI * (top + bottom)
  for (let i = 0; i < uv.count; i++) {
    uv.setXY(i, uv.getX(i) * circumference, uv.getY(i) * height)
  }
  return object
}

function column(parent, m, angle, radius) {
  const pier = new THREE.Group()
  pier.position.set(Math.sin(angle) * radius, 0, Math.cos(angle) * radius)
  pier.rotation.y = angle
  parent.add(pier)
  masonryBlock(pier, m.stone, 0, .16, 0, .7, .28, .7)
  masonryCylinder(pier, m.stone, 0, .43, 0, .34, .43, .26, 8)
  // Tapered, octagonal shafts support the springing and the dome junction.
  for (const [bottom, top, r0, r1] of [[.56, 4.43, .31, .25], [4.43, 7.7, .25, .21]]) {
    const shaft = masonryCylinder(pier, m.stone, 0, (bottom + top) / 2, 0, r1, r0, top - bottom, 8)
    shaft.scale.z = 1.15
  }
  for (const [y, r, h] of [[.58, .35, .12], [4.38, .33, .15], [4.53, .35, .1], [7.67, .3, .18]]) {
    masonryCylinder(pier, m.stone, 0, y, 0, r, r, h, 8)
  }
  masonryBlock(pier, m.stone, 0, 7.8, 0, .52, .14, .54)
}

function exteriorButtress(parent, m, angle, radius) {
  const support = new THREE.Group()
  support.position.set(Math.sin(angle) * radius, 0, Math.cos(angle) * radius)
  support.rotation.y = angle
  parent.add(support)
  // Stepped projections transfer the pier line down into the tower base.
  for (const [bottom, top, width, depth] of [
    [-10.7, -7.5, 1.05, 2.05], [-7.5, -3.6, .88, 1.65],
    [-3.6, -.25, .72, 1.2], [-.25, 2.9, .49, .65],
  ]) {
    masonryBlock(support, m.stone, 0, (bottom + top) / 2, depth / 2 - .2, width, top - bottom - .05, depth)
    box(support, m.stone, 0, top - .04, depth / 2 - .2, width + .08, .13, depth + .08)
  }
}

function entranceGlazing(parent, m, width) {
  const shape = new THREE.Shape()
  shape.moveTo(-width / 2, .03)
  shape.lineTo(width / 2, .03)
  shape.lineTo(width / 2, 7.84)
  shape.lineTo(-width / 2, 7.84)
  shape.closePath()
  const doorway = archPath(3.3, .04, 3.25, 4.95)
  doorway.closePath()
  shape.holes.push(doorway)
  mesh(parent, new THREE.ExtrudeGeometry(shape, { depth: .48, bevelEnabled: false, curveSegments: 24 }), m.stone, 0, 0, -.24)
  for (const z of [-.045, .045]) {
    archTrim(parent, m.frame, 3.4, .03, 3.28, 5.04, z, .075)
    archTrim(parent, m.bronze, 3.3, .03, 3.25, 4.95, z, .018)
  }
  // The deeper portal frames the timber leaves without entering their swing.
  archBand(parent, m.stone, 4.12, 3.4, 3.25, 5.72, 5.02, .34, .015)
  for (const x of [-1.87, 1.87]) {
    masonryBlock(parent, m.stone, x, 1.65, .17, .34, 3.2, .38)
    masonryBlock(parent, m.stone, x, .2, .18, .46, .32, .46)
  }
  box(parent, m.frame, 0, 7.84, 0, width + .04, .11, .15)
}

function lantern(parent, m, x, y, z, floorY = 0) {
  const group = new THREE.Group()
  group.position.set(x, y, z)
  group.scale.setScalar(.82)
  parent.add(group)
  const glow = new THREE.Sprite(m.glow)
  glow.position.set(0, -.04, 0)
  glow.scale.set(1.15, 1.15, 1)
  group.add(glow)
  const pool = mesh(parent, new THREE.PlaneGeometry(3.2, 3.2), m.pool, x, floorY + .022, z)
  pool.rotation.x = -Math.PI / 2
  cylinder(group, m.gold, 0, .49, 0, .024, .024, .5, 8)
  cylinder(group, m.bronze, 0, .25, 0, .08, .31, .2, 6)
  cylinder(group, m.lampGlass, 0, -.04, 0, .23, .15, .46, 6)
  const flame = mesh(group, new THREE.SphereGeometry(.075, 12, 10), m.lamp, 0, -.04, 0)
  flame.scale.set(.8, 2.1, .8)
  cylinder(group, m.bronze, 0, -.3, 0, .19, .08, .12, 6)
  for (let i = 0; i < 6; i++) {
    const a = i * TAU / 6
    tube(group, m.bronze, [[Math.sin(a)*.15,-.27,Math.cos(a)*.15],[Math.sin(a)*.23,.19,Math.cos(a)*.23]], .015)
  }
  const light = new THREE.PointLight(0xffbd78, 7, 4.5, 2)
  light.position.set(x, y - .02, z + .12)
  parent.add(light)
}

function makeDoor(m, side) {
  const hinge = new THREE.Group()
  const shape = new THREE.Shape()
  const width = 1.65
  shape.moveTo(0, .03)
  shape.lineTo(side * width, .03)
  shape.lineTo(side * width, 4.95)
  shape.quadraticCurveTo(0, 4.28, 0, 3.25)
  shape.closePath()
  const door = mesh(hinge, new THREE.ExtrudeGeometry(shape, { depth: .19, bevelEnabled: true, bevelThickness: .025, bevelSize: .025, bevelSegments: 2, curveSegments: 24 }), m.wood)
  // Extruded shape UVs are in world units.
  door.position.z = -.1
  for (const x of [.09, .38, .75, 1.12, 1.56]) {
    const height = 3.18 + Math.pow(x / width, .65) * 1.65
    box(hinge, m.bronze, side * x, height / 2, .125, x === .09 || x === 1.56 ? .075 : .025, height, .04)
  }
  for (const y of [.22, 1.2, 2.5, 3.2]) {
    box(hinge, m.bronze, side * .82, y, .15, 1.53, .095, .06)
    for (let j = 0; j < 6; j++) {
      mesh(hinge, new THREE.SphereGeometry(.042, 8, 6), m.gold, side * (.17 + j * .26), y, .2)
    }
  }
  // Raised pointed panels and iron scrollwork.
  for (const x of [.42, 1.19]) {
    const panel = new THREE.Group()
    panel.position.x = side * x
    hinge.add(panel)
    archTrim(panel, m.gold, .53, 1.35, 2.2, 2.46, .19, .024)
    archTrim(panel, m.bronze, .52, .35, .83, 1.12, .19, .035)
  }
  for (const y of [1.75, 2.82]) {
    box(hinge, m.iron, side * .46, y, .19, .84, .12, .06)
    ring(hinge, m.gold, .11, .025, side * .76, y, .235, false)
  }
  ring(hinge, m.gold, .17, .035, side * 1.39, 1.7, .24, false)
  hinge.position.set(-side * 1.65, 0, 8.12)
  return hinge
}

function telescope(parent, m) {
  const group = new THREE.Group()
  group.position.set(4.6, .02, -4.5)
  group.rotation.y = Math.PI / 4
  parent.add(group)
  const shade = mesh(group, new THREE.PlaneGeometry(2.1, 2.1), m.shadow, 0, .01, 0)
  shade.rotation.x = -Math.PI / 2
  cylinder(group, m.bronze, 0, 1.22, 0, .12, .18, .35)
  for (let i = 0; i < 3; i++) {
    const a = i * TAU / 3
    tube(group, m.gold, [[Math.sin(a)*.08,1.22,Math.cos(a)*.08],[Math.sin(a)*.32,.68,Math.cos(a)*.32],[Math.sin(a)*.65,.06,Math.cos(a)*.65]], .055)
    cylinder(group, m.bronze, Math.sin(a)*.65, .04, Math.cos(a)*.65, .12, .15, .08)
  }
  const barrel = new THREE.Group()
  barrel.position.y = 1.48
  barrel.rotation.z = .6
  group.add(barrel)
  const body = cylinder(barrel, m.brass, .25, .28, 0, .15, .23, 1.4, 32)
  body.rotation.z = Math.PI / 2
  for (const x of [-.47, -.35, .73, .94]) {
    const band = ring(barrel, m.gold, x > 0 ? .23 : .16, .035, x, .28, 0, false)
    band.rotation.y = Math.PI / 2
  }
  const lens = mesh(barrel, new THREE.CircleGeometry(.21, 32), m.lens, .99, .28, 0)
  lens.rotation.y = Math.PI / 2
  const eyecup = ring(barrel, m.bronze, .115, .035, -.53, .28, 0, false)
  eyecup.rotation.y = Math.PI / 2
  const ocular = mesh(barrel, new THREE.CircleGeometry(.09, 24), m.lens, -.54, .28, 0)
  ocular.rotation.y = -Math.PI / 2
  const eyepiece = new THREE.Object3D()
  eyepiece.position.set(-.59, .28, 0)
  barrel.add(eyepiece)
  cylinder(group, m.gold, 0, 1.42, 0, .14, .14, .2)
  return eyepiece
}

function engravedBandTexture() {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 512
  const ctx = canvas.getContext('2d'), center = 256
  ctx.fillStyle = '#a38b5e'
  ctx.fillRect(0, 0, 512, 512)
  // Fine wear and muted oxidation, kept behind the engraved scale.
  let seed = 379
  const random = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646 }
  for (let i = 0; i < 22000; i++) {
    ctx.fillStyle = random() < .18 ? 'rgba(57,91,74,.17)' : 'rgba(49,37,24,.11)'
    ctx.fillRect(random() * 512, random() * 512, 1 + random() * 3, 1 + random() * 2)
  }
  ctx.translate(center, center)
  for (let i = 0; i < 360; i += 2) {
    ctx.save()
    ctx.rotate(i * Math.PI / 180)
    ctx.strokeStyle = '#51402a'
    ctx.lineWidth = i % 10 === 0 ? 2 : 1
    ctx.beginPath()
    ctx.moveTo(0, -251)
    ctx.lineTo(0, i % 10 === 0 ? -239 : -245)
    ctx.stroke()
    if (i % 30 === 0) {
      ctx.fillStyle = '#443620'
      ctx.font = '11px Georgia'
      ctx.textAlign = 'center'
      ctx.fillText(String(i), 0, -231)
    }
    ctx.restore()
  }
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  texture.anisotropy = 4
  return texture
}

function celestialGlobeTexture() {
  const canvas = document.createElement('canvas')
  canvas.width = 1024
  canvas.height = 512
  const ctx = canvas.getContext('2d')
  ctx.fillStyle = '#283d40'
  ctx.fillRect(0, 0, 1024, 512)
  ctx.strokeStyle = 'rgba(178,151,96,.65)'
  ctx.lineWidth = 1.5
  for (let x = 0; x < 1024; x += 64) {
    ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, 512); ctx.stroke()
  }
  for (let y = 32; y < 512; y += 32) {
    ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(1024, y); ctx.stroke()
  }
  let seed = 173
  const random = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646 }
  for (let i = 0; i < 550; i++) {
    ctx.fillStyle = `rgba(218,190,125,${.35 + random() * .4})`
    ctx.beginPath(); ctx.arc(random() * 1024, 12 + random() * 488, .8 + random() * 1.7, 0, TAU); ctx.fill()
  }
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  texture.anisotropy = 4
  return texture
}

function armillary(parent, scene, m) {
  const base = new THREE.Group()
  parent.add(base)
  const shade = mesh(base, new THREE.PlaneGeometry(3.1, 3.1), m.shadow, 0, .012, 0)
  shade.rotation.x = -Math.PI / 2
  // Stepped octagonal plinth, turned shaft and fluted capital.
  cylinder(base, m.darkTrim, 0, .12, 0, .94, 1.04, .24, 12)
  cylinder(base, m.bronze, 0, .27, 0, .89, .95, .1, 12)
  cylinder(base, m.brass, 0, .38, 0, .7, .88, .16, 12)
  cylinder(base, m.bronze, 0, .52, 0, .46, .68, .15, 12)
  cylinder(base, m.brass, 0, .75, 0, .3, .46, .38, 12)
  for (let i = 0; i < 12; i++) {
    const a = i * TAU / 12
    tube(base, m.bronze, [[Math.sin(a)*.43, .56, Math.cos(a)*.43], [Math.sin(a)*.31, .93, Math.cos(a)*.31]], .025)
  }
  cylinder(base, m.bronze, 0, .98, 0, .52, .31, .14, 12)
  ring(base, m.brass, .5, .045, 0, 1.05, 0)
  tube(base, m.bronze, [[-1.55, 2.42, 0], [-1.28, 1.58, 0], [-.65, 1.12, 0], [0, 1.07, 0], [.65, 1.12, 0], [1.28, 1.58, 0], [1.55, 2.42, 0]], .085)
  for (const side of [-1, 1]) {
    const joint = cylinder(base, m.brass, side * 1.5, 2.42, 0, .17, .17, .2, 16)
    joint.rotation.z = Math.PI / 2
    const pin = cylinder(base, m.iron, side * 1.61, 2.42, 0, .07, .07, .05, 8)
    pin.rotation.z = Math.PI / 2
  }

  const assembly = new THREE.Group()
  assembly.position.y = 2.42
  scene.add(assembly)
  const scaleMap = engravedBandTexture()
  const scaleMaterial = new THREE.MeshStandardMaterial({
    map: scaleMap, bumpMap: scaleMap, bumpScale: .009, metalness: .65, roughness: .43, side: THREE.DoubleSide,
  })
  const rotors = []
  for (const [radius, x, y, z, speed] of [
    [1.46, 0, 0, 0, .035], [1.22, .55, .65, .18, .025], [.99, 1.08, -.4, .4, .018],
  ]) {
    const rotor = new THREE.Group()
    rotor.rotation.set(x, y, z)
    assembly.add(rotor)
    const inner = radius * .9, depth = .085
    const bandShape = new THREE.Shape()
    bandShape.absarc(0, 0, radius, 0, TAU, false)
    const hole = new THREE.Path()
    hole.absarc(0, 0, inner, 0, TAU, true)
    bandShape.holes.push(hole)
    mesh(rotor, new THREE.ExtrudeGeometry(bandShape, { depth, bevelEnabled: false, curveSegments: 64 }), m.bronze, 0, 0, -depth / 2)
    for (const face of [-1, 1]) {
      mesh(rotor, new THREE.RingGeometry(inner, radius, 128), scaleMaterial, 0, 0, face * (depth / 2 + .002))
    }
    ring(rotor, m.brass, radius, .018, 0, 0, 0, false)
    ring(rotor, m.brass, inner, .014, 0, 0, 0, false)
    for (const side of [-1, 1]) {
      const axle = cylinder(rotor, m.bronze, side * radius, 0, 0, .085, .085, .2, 12)
      axle.rotation.z = Math.PI / 2
      const head = cylinder(rotor, m.brass, side * (radius + .11), 0, 0, .055, .055, .04, 6)
      head.rotation.z = Math.PI / 2
    }
    batch(rotor)
    rotors.push({ group: rotor, base: rotor.quaternion.clone(), axis: new THREE.Vector3(1, 0, 0), speed })
  }
  const globe = new THREE.Group()
  globe.rotation.z = -.3
  assembly.add(globe)
  const globeMap = celestialGlobeTexture()
  const globeMaterial = new THREE.MeshStandardMaterial({ map: globeMap, bumpMap: globeMap, bumpScale: .012, metalness: .48, roughness: .45 })
  mesh(globe, new THREE.SphereGeometry(.56, 48, 32), globeMaterial)
  ring(globe, m.brass, .565, .018, 0, 0, 0)
  batch(globe)
  rotors.push({ group: globe, base: globe.quaternion.clone(), axis: new THREE.Vector3(0, 1, 0), speed: .018 })
  return rotors
}

// The approach is a roofed passage on the entrance's +Z axis. Its vault,
// walls and floor are opaque, so the tower is revealed through the doorway.
function corridor(parent, m) {
  const half = 3.2, spring = 4.2, crown = 7.5, start = 8.85
  const lengths = [4.4, 5.4, 4.8, 5.7, 4.6, 5.3]
  const end = start + lengths.reduce((sum, length) => sum + length, 0)
  const middle = (start + end) / 2, total = end - start

  box(parent, m.stone, 0, -.29, middle, 7.7, .4, total + .1)
  box(parent, m.stone, 0, -8.2, middle, 7.25, 15.5, total)
  box(parent, m.stone, 0, -15.8, middle, 7.8, .4, total)
  // A continuous masonry floor meets the tower floor at the threshold.
  box(parent, m.stone, 0, -.055, (8.15 + end) / 2, half * 2, .06, end - 8.15)

  const profile = archPath(half * 2, spring, spring, crown).getPoints(24)
    .filter((p, i, points) => i === 0 || p.distanceToSquared(points[i - 1]) > 1e-8)
  const rib = z => tube(parent, m.stone, profile.map(p => [p.x, p.y - .09, z]), .16)
  let z0 = start
  rib(z0)
  lengths.forEach((length, index) => {
    const z1 = z0 + length, mid = (z0 + z1) / 2
    const positions = [], uvs = [], indices = []
    profile.forEach((p, i) => {
      positions.push(p.x, p.y, z0, p.x, p.y, z1)
      uvs.push(i / (profile.length - 1) * 10, 0, i / (profile.length - 1) * 10, length)
      if (i < profile.length - 1) {
        const n = i * 2
        indices.push(n, n + 1, n + 2, n + 1, n + 3, n + 2)
      }
    })
    const vault = new THREE.BufferGeometry()
    vault.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
    vault.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2))
    vault.setIndex(indices)
    vault.computeVertexNormals()
    mesh(parent, vault, m.stone)
    rib(z1)

    // Diagonal ribs follow the vault surface and meet at its crown.
    if (index !== 2 && index !== 5) {
      const control = crown - (crown - spring) * .38
      for (const side of [-1, 1]) for (const edge of [z0, z1]) {
        const points = []
        for (let j = 0; j <= 16; j++) {
          const t = j / 16, s = 1 - t
          points.push([side * half * (1 - t * t), s*s*spring + 2*s*t*control + t*t*crown - .1, edge + (mid - edge) * t])
        }
        tube(parent, m.stone, points, .075)
      }
    }
    for (const side of [-1, 1]) {
      const bay = new THREE.Group()
      bay.position.set(side * half, 0, mid)
      bay.rotation.y = side * Math.PI / 2
      parent.add(bay)
      const wall = new THREE.Shape()
      wall.moveTo(-length / 2, 0)
      wall.lineTo(length / 2, 0)
      wall.lineTo(length / 2, spring + .1)
      wall.lineTo(-length / 2, spring + .1)
      wall.closePath()
      const hasWindow = (index + (side > 0 ? 1 : 0)) % 3 === 0
      if (hasWindow) {
        const opening = archPath(1.45, 1.05, 2.8, 4.0)
        opening.closePath()
        wall.holes.push(opening)
        mesh(bay, new THREE.ShapeGeometry(new THREE.Shape(opening.getPoints(24))), m.glass, 0, 0, .38)
        archTrim(bay, m.stone, 1.58, 1.0, 2.8, 4.08, -.035, .09)
        box(bay, m.stone, 0, 1.02, .2, 1.7, .14, .8)
      } else if (index % 2 === 0) {
        // Shallow blind arches alternate with the openings.
        archTrim(bay, m.stone, 1.8, .55, 2.8, 4.0, -.025, .075)
      }
      mesh(bay, new THREE.ExtrudeGeometry(wall, { depth: .68, bevelEnabled: false, curveSegments: 24 }), m.stone)
      box(bay, m.stone, 0, .2, .12, length, .4, .88)
      if ((side > 0 && index % 3 === 1) || (side < 0 && index % 3 === 0)) {
        lantern(bay, m, length * .3, 3.1, -.35)
      }
      // Engaged wall shafts carry each transverse rib.
      const shaft = cylinder(parent, m.stone, side * (half - .04), spring / 2, z1, .2, .27, spring, 8)
      shaft.scale.z = 1.2
      cylinder(parent, m.stone, side * (half - .04), spring - .08, z1, .3, .3, .2, 8)
      masonryBlock(parent, m.stone, side * (half - .04), .15, z1, .58, .3, .6)
    }
    z0 = z1
  })

  // Thick recessed portal at the junction with the existing hinged doors.
  const portal = new THREE.Shape()
  portal.moveTo(-half - .3, 0)
  portal.lineTo(half + .3, 0)
  portal.lineTo(half + .3, crown + .1)
  portal.lineTo(-half - .3, crown + .1)
  portal.closePath()
  const doorway = archPath(3.4, .025, 3.25, 5.02)
  doorway.closePath()
  portal.holes.push(doorway)
  mesh(parent, new THREE.ExtrudeGeometry(portal, { depth: .65, bevelEnabled: false, curveSegments: 24 }), m.stone, 0, 0, 8.2)
  archBand(parent, m.stone, 4.25, 3.4, 3.25, 5.8, 5.02, .2, 8.83)
}

// A separate, rising passage connects the door threshold to the upper chamber.
// Its vault follows the stair pitch, while the masonry continues to the ground.
function stairPassage(parent, m) {
  const entrance = DOOR_Z - .18, bottom = STAIR_START_Z, top = STAIR_TOP_Z + .12
  const run = bottom - top, half = 2.12, steps = 24
  const riseAt = z => TOWER_Y * Math.max(0, Math.min(1, (bottom - z) / run))
  box(parent, m.stone, .6, -8.3, (entrance + top) / 2, 7.3, 15.4, entrance - top + .4)
  box(parent, m.stone, 0, -.17, (entrance + bottom) / 2, half * 2, .34, entrance - bottom + .02)
  for (let i = 0; i < steps; i++) {
    const front = bottom - i * run / steps + .008
    const back = bottom - (i + 1) * run / steps - .008
    const y = (i + 1) * TOWER_Y / steps
    const tread = new THREE.Shape()
    tread.moveTo(stairOffset(front) - half, front)
    tread.lineTo(stairOffset(front) + half, front)
    tread.lineTo(stairOffset(back) + half, back)
    tread.lineTo(stairOffset(back) - half, back)
    tread.closePath()
    const step = mesh(parent, new THREE.ExtrudeGeometry(tread, { depth: y + .35, bevelEnabled: false }), m.stone, 0, y, 0)
    step.rotation.x = Math.PI / 2
  }
  const profile = archPath(half * 2, 4.15, 4.15, 6.65).getPoints(24)
    .filter((p, i, points) => i === 0 || p.distanceToSquared(points[i - 1]) > 1e-8)
  const stations = [entrance, bottom, ...Array.from({ length: 24 }, (_, i) => bottom - run * (i + 1) / 24)]
  const surface = rows => {
    const positions = [], uv = [], indices = [], width = rows[0].length
    rows.forEach((row, j) => row.forEach((p, i) => {
      positions.push(...p)
      uv.push(i / (width - 1) * 9, j / (rows.length - 1) * (entrance - top))
      if (j < rows.length - 1 && i < width - 1) {
        const n = j * width + i
        indices.push(n, n + width, n + 1, n + width, n + width + 1, n + 1)
      }
    }))
    const geometry = new THREE.BufferGeometry()
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
    geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
    geometry.setIndex(indices)
    geometry.computeVertexNormals()
    mesh(parent, geometry, m.stone)
  }
  surface(stations.map(z => profile.map(p => [p.x + stairOffset(z), p.y + riseAt(z), z])))
  for (const side of [-1, 1]) {
    for (const depth of [0, .65]) {
      surface(stations.map(z => {
        const x = stairOffset(z) + side * (half + depth)
        return [[x, -.45, z], [x, riseAt(z) + 4.2, z]]
      }))
    }
  }
  for (let i = 0; i <= 3; i++) {
    const z = entrance + (top - entrance) * i / 3, y = riseAt(z)
    tube(parent, m.stone, profile.map(p => [p.x + stairOffset(z), p.y + y - .07, z]), .13)
    for (const side of [-1, 1]) {
      cylinder(parent, m.stone, stairOffset(z) + side * (half - .04), y + 2.06, z, .17, .22, 4.12, 8)
      if (i === 1 || i === 3) lantern(parent, m, stairOffset(z) + side * (half - .25), y + 3.05, z, y)
    }
  }
}

// Merge static architecture by material to keep draw calls manageable.
function batch(group) {
  group.updateMatrixWorld(true)
  const buckets = new Map()
  const originals = []
  const inverse = group.matrixWorld.clone().invert()
  group.traverse(object => {
    if (!object.isMesh || object.material.transparent) return
    const geometry = object.geometry.index ? object.geometry.toNonIndexed() : object.geometry.clone()
    geometry.applyMatrix4(new THREE.Matrix4().multiplyMatrices(inverse, object.matrixWorld))
    if (!geometry.attributes.uv) geometry.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(geometry.attributes.position.count * 2), 2))
    if (!buckets.has(object.material)) buckets.set(object.material, [])
    buckets.get(object.material).push(geometry)
    originals.push(object)
  })
  // Remove the source meshes after traversal so each frame only visits the batches.
  originals.forEach(object => {
    object.removeFromParent()
    object.geometry.dispose()
  })
  for (const [material, geometries] of buckets) {
    const merged = mergeGeometries(geometries)
    if (merged) mesh(group, merged, material)
    geometries.forEach(g => g.dispose())
  }
}

function mountains(scene) {
  for (let layer = 0; layer < 2; layer++) {
    const positions = [], indices = []
    const radius = 38 + layer * 12
    for (let i = 0; i <= 256; i++) {
      const a = i / 256 * TAU
      const peak = -7.2 + layer * 1.2 + Math.pow(Math.sin(a * 5 + layer * 2), 2) * 2.1
        + Math.pow(Math.sin(a * 13 + .7), 4) * 1.2 + Math.sin(a * 37) * .22
      positions.push(Math.sin(a)*radius, -16, Math.cos(a)*radius)
      positions.push(Math.sin(a)*radius, peak, Math.cos(a)*radius)
      if (i < 256) {
        const n = i * 2
        indices.push(n, n+1, n+2, n+1, n+3, n+2)
      }
    }
    const geometry = new THREE.BufferGeometry()
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
    geometry.setIndex(indices)
    mesh(scene, geometry, new THREE.MeshBasicMaterial({color: layer ? 0x18243a : 0x111c30, side: THREE.DoubleSide}))
  }
}

export function createTower() {
  const scene = new THREE.Scene()
  scene.background = new THREE.Color(0x080f20)
  const stoneMap = stoneTexture()
  stoneMap.repeat.set(.22, .22)
  const woodMap = woodTexture()
  woodMap.repeat.set(.65, .25)
  const floorMap = stoneTexture()
  floorMap.repeat.set(3, 3)
  const radial = radialTexture()
  const grain = grainTexture()
  const timberMap = radialTimberTexture()
  const glazingMap = glazingTexture()
  const standard = (color, roughness = .8, metalness = 0, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness, metalness, ...extra })
  const m = {
    stone: standard(0xd5c4aa, .92, .02, {map: stoneMap, bumpMap: stoneMap, bumpScale: .045, side: THREE.DoubleSide}),
    frame: standard(0x53606b, .38, .52),
    darkTrim: standard(0x40434b, .86, 0, {map: grain, bumpMap: grain, bumpScale: .018}),
    gold: standard(0x9e8966, .42, .62),
    brass: standard(0x92764b, .4, .62),
    bronze: standard(0x685132, .53, .55),
    iron: standard(0x28262a, .62, .45),
    wood: standard(0xbfa487, .74, .03, {map: woodMap, bumpMap: woodMap, bumpScale: .035, side: THREE.DoubleSide}),
    glass: new THREE.MeshPhysicalMaterial({color: 0x94b5ce, transparent: true, opacity: .045, roughness: .035, metalness: .08, normalMap: glassNormalTexture(), normalScale: new THREE.Vector2(.28, .28), side: THREE.DoubleSide, depthWrite: false}),
    reflection: new THREE.MeshBasicMaterial({map: glazingMap, transparent: true, opacity: .3, side: THREE.DoubleSide, depthWrite: false}),
    lamp: standard(0xffce91, .35, 0, {emissive: 0xffb65c, emissiveIntensity: 1.1}),
    lampGlass: new THREE.MeshPhysicalMaterial({color: 0xffca88, transparent: true, opacity: .2, roughness: .12, side: THREE.DoubleSide, depthWrite: false}),
    lens: standard(0x28475d, .15, .65, {side: THREE.DoubleSide}),
    floor: standard(0xc3b3a1, .48, .05, {map: timberMap, bumpMap: timberMap, bumpScale: .018}),
    shadow: new THREE.MeshBasicMaterial({map: radial, color: 0x000000, transparent: true, opacity: .65, depthWrite: false}),
    pool: new THREE.MeshBasicMaterial({map: radial, color: 0xe3a35e, transparent: true, opacity: .1, blending: THREE.AdditiveBlending, depthWrite: false}),
    glow: new THREE.SpriteMaterial({map: radial, color: 0xffbf76, transparent: true, opacity: .13, blending: THREE.AdditiveBlending, depthWrite: false}),
  }
  // Glass becomes more reflective at grazing angles, as real glazing does.
  m.glass.onBeforeCompile = shader => {
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <normal_fragment_maps>',
      `#include <normal_fragment_maps>
       float fresnel = pow(1.0 - abs(dot(normal, normalize(vViewPosition))), 3.0);
       diffuseColor.a = 0.13 + 0.58 * fresnel;
       diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.36, 0.47, 0.58), fresnel * 0.3);`
    )
  }
  const skyMap = skyTexture()
  const sky = mesh(scene, new THREE.SphereGeometry(75, 48, 24), new THREE.MeshBasicMaterial({map: skyMap, side: THREE.BackSide}))
  sky.renderOrder = -2
  const stars = createStars()
  scene.add(stars)
  const galaxyMap = galaxyTexture()
  for (const [x, y, z, rotation] of [[-27, 19, -45, -.4], [43, 26, 18, .6], [-40, 23, 34, -.7]]) {
    const material = new THREE.SpriteMaterial({map: galaxyMap, transparent: true, opacity: .64, blending: THREE.AdditiveBlending, depthWrite: false, rotation})
    const galaxy = new THREE.Sprite(material)
    galaxy.position.set(x, y, z)
    galaxy.scale.set(12, 6, 1)
    scene.add(galaxy)
  }
  mountains(scene)
  const upperTower = new THREE.Group()
  upperTower.position.set(0, TOWER_Y, TOWER_Z)
  upperTower.scale.set(...TOWER_SCALE)
  scene.add(upperTower)
  const architecture = new THREE.Group()
  upperTower.add(architecture)
  const radius = 8, count = 12, span = TAU / count
  const glassRadius = radius / Math.cos(Math.PI / count)
  for (let i = 0; i < count; i++) {
    const a = i * TAU / count
    const bay = new THREE.Group()
    bay.position.set(Math.sin(a) * radius, 0, Math.cos(a) * radius)
    bay.rotation.y = a
    architecture.add(bay)
    if (i === 0) {
      entranceGlazing(bay, m, 2 * radius * Math.tan(Math.PI / count))
      lantern(bay, m, -2.04, 3.15, .65)
      lantern(bay, m, 2.04, 3.15, .65)
    } else {
      windowBay(bay, m, 2 * radius * Math.tan(Math.PI / count))
      if (i % 2 === 0) lantern(bay, m, 1.95, 2.15, -.45)
    }
    const edge = a + Math.PI / count
    column(architecture, m, edge, glassRadius)
    exteriorButtress(architecture, m, edge, glassRadius)
  }
  // The entrance bay has a planar pane, so its upper arch is planar as well.
  const entranceCrown = new THREE.Group()
  entranceCrown.position.z = radius
  architecture.add(entranceCrown)
  archBand(entranceCrown, m.stone, 4.08, 3.57, 4.43, 7.58, 7.15, .27, -.2)
  for (const y of [.05, 7.84]) ring(architecture, m.frame, glassRadius, .04, 0, y, 0)
  const floor = mesh(upperTower, new THREE.CircleGeometry(8.65, 96), m.floor, 0, -.015, 0)
  floor.rotation.x = -Math.PI / 2
  cylinder(architecture, m.darkTrim, 0, -.22, 0, 8.65, 8.8, .35, 64)
  for (const r of [1.1, 1.18, 2.6, 2.68, 6.9, 7.02]) ring(architecture, m.bronze, r, .018, 0, .002, 0)
  for (let i = 0; i < 48; i++) {
    const a = i * TAU / 48
    const mark = box(architecture, m.gold, Math.sin(a)*2.52, .005, Math.cos(a)*2.52, .025, .012, i % 4 === 0 ? .22 : .1)
    mark.rotation.y = a
  }
  // The glazed dome and its structural ribs are visible from every angle.
  const dome = mesh(upperTower, new THREE.SphereGeometry(glassRadius, 96, 32, 0, TAU, 0, Math.PI / 2), m.glass, 0, 7.86, 0)
  dome.scale.y = .61
  for (let i = 0; i < count; i++) {
    const a = (i + .5) * span
    const points = []
    for (let j = 0; j <= 16; j++) {
      const t = j / 16 * Math.PI / 2
      points.push([glassRadius*Math.sin(t)*Math.sin(a), 7.86+glassRadius*.61*Math.cos(t), glassRadius*Math.sin(t)*Math.cos(a)])
    }
    tube(architecture, m.frame, points, .035)
  }
  for (const t of [.32, .63, .94, 1.25, 1.56]) {
    ring(architecture, m.frame, glassRadius*Math.sin(t), .025, 0, 7.86+glassRadius*.61*Math.cos(t), 0)
  }
  const eyepiece = telescope(architecture, m)
  const instrumentBase = new THREE.Group()
  instrumentBase.scale.setScalar(1.55)
  architecture.add(instrumentBase)
  const instrumentAssembly = new THREE.Group()
  instrumentAssembly.scale.setScalar(1.55)
  upperTower.add(instrumentAssembly)
  const instrumentRotors = armillary(instrumentBase, instrumentAssembly, m)
  // A faceted masonry drum continues the bay rhythm down to the landscape.
  const drum = masonryCylinder(architecture, m.stone, 0, -5.6, 0, 8.4, 9.25, 10, count)
  drum.rotation.y = span / 2
  const plinth = masonryCylinder(architecture, m.stone, 0, -13.35, 0, 9.25, 10.1, 5.3, count)
  plinth.rotation.y = span / 2
  for (const [y, top, bottom, height] of [
    [-.65, 8.7, 8.85, .24], [-3.6, 8.8, 8.9, .2],
    [-7.5, 9.15, 9.3, .23], [-10.55, 9.5, 9.65, .3],
    [-15.8, 10.25, 10.4, .4],
  ]) {
    const course = masonryCylinder(architecture, m.stone, 0, y, 0, top, bottom, height, count)
    course.rotation.y = span / 2
  }
  const groundMap = floorMap.clone()
  groundMap.repeat.set(28, 28)
  const groundMaterial = standard(0x878991, .65, .05, {map: groundMap, bumpMap: groundMap, bumpScale: .025})
  const ground = mesh(scene, new THREE.PlaneGeometry(150, 150), groundMaterial, 0, -16, 0)
  ground.rotation.x = -Math.PI / 2
  const doors = [makeDoor(m, 1), makeDoor(m, -1)]
  doors.forEach(door => { scene.add(door); batch(door) })
  batch(architecture)
  const approach = new THREE.Group()
  scene.add(approach)
  corridor(approach, m)
  stairPassage(approach, m)
  batch(approach)
  scene.add(new THREE.HemisphereLight(0x9db9e4, 0x453526, 1.2))
  const moon = new THREE.DirectionalLight(0xb4cafa, 2.0)
  moon.position.set(-6, 15, -5)
  scene.add(moon)
  const fill = new THREE.DirectionalLight(0xe2ba83, .65)
  fill.position.set(3, 6, 12)
  scene.add(fill)
  scene.updateMatrixWorld(true)
  return { scene, doors, stars, instrumentRotors, eyepiece, glowMap: radial }
}

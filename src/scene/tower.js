import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { stoneTexture, woodTexture, skyTexture, radialTexture, grainTexture, galaxyTexture, glazingTexture, glassNormalTexture } from './textures'
import { createStars } from './sky'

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

function windowBay(parent, m, angle, radius, span) {
  // Curved panels share a radius with the dome and meet at slender ribs.
  const panel = new THREE.CylinderGeometry(radius, radius, 7.8, 24, 1, true, angle - span / 2, span)
  mesh(parent, panel, m.glass, 0, 3.93, 0)
  const reflection = new THREE.CylinderGeometry(radius + .012, radius + .012, 7.8, 24, 1, true, angle - span / 2, span)
  mesh(parent, reflection, m.reflection, 0, 3.93, 0)
}

function column(parent, m, x, z) {
  cylinder(parent, m.frame, x, 3.94, z, .043, .055, 7.88, 12)
  cylinder(parent, m.frame, x, .06, z, .09, .11, .12, 12)
}

function entranceGlazing(parent, m, width) {
  const shape = new THREE.Shape()
  shape.moveTo(-width / 2, .03)
  shape.lineTo(width / 2, .03)
  shape.lineTo(width / 2, 7.84)
  shape.lineTo(-width / 2, 7.84)
  shape.closePath()
  shape.holes.push(archPath(3.3, .04, 3.25, 4.95))
  mesh(parent, new THREE.ShapeGeometry(shape, 24), m.glass)
  for (const z of [-.045, .045]) {
    archTrim(parent, m.frame, 3.4, .03, 3.28, 5.04, z, .075)
    archTrim(parent, m.bronze, 3.3, .03, 3.25, 4.95, z, .018)
  }
  box(parent, m.frame, 0, 7.84, 0, width + .04, .11, .15)
}

function lantern(parent, m, x, y, z) {
  const group = new THREE.Group()
  group.position.set(x, y, z)
  group.scale.setScalar(.82)
  parent.add(group)
  const glow = new THREE.Sprite(m.glow)
  glow.position.set(0, -.04, 0)
  glow.scale.set(1.15, 1.15, 1)
  group.add(glow)
  const pool = mesh(parent, new THREE.PlaneGeometry(3.2, 3.2), m.pool, x, .022, z)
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
  group.position.set(2.65, .02, -4.7)
  group.rotation.y = -.55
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
  barrel.rotation.z = -.6
  group.add(barrel)
  const body = cylinder(barrel, m.brass, .25, .28, 0, .15, .23, 1.4, 32)
  body.rotation.z = Math.PI / 2
  for (const x of [-.47, -.35, .73, .94]) {
    const band = ring(barrel, m.gold, x > 0 ? .23 : .16, .035, x, .28, 0, false)
    band.rotation.y = Math.PI / 2
  }
  const lens = mesh(barrel, new THREE.CircleGeometry(.21, 32), m.lens, .99, .28, 0)
  lens.rotation.y = Math.PI / 2
  cylinder(group, m.gold, 0, 1.42, 0, .14, .14, .2)
}

function armillary(parent, m) {
  const group = new THREE.Group()
  group.position.set(-3.1, 0, -4.5)
  parent.add(group)
  const shade = mesh(group, new THREE.PlaneGeometry(1.7, 1.7), m.shadow, 0, .01, 0)
  shade.rotation.x = -Math.PI / 2
  cylinder(group, m.darkTrim, 0, .12, 0, .48, .56, .24)
  cylinder(group, m.bronze, 0, .29, 0, .32, .43, .12)
  cylinder(group, m.gold, 0, .83, 0, .1, .2, 1.05)
  const sphere = new THREE.Group()
  sphere.position.y = 1.75
  sphere.rotation.z = -.35
  group.add(sphere)
  ring(sphere, m.gold, .55, .035, 0, 0, 0, false)
  const equator = ring(sphere, m.gold, .55, .025, 0, 0, 0)
  equator.rotation.z = .3
  const meridian = ring(sphere, m.gold, .55, .025, 0, 0, 0, false)
  meridian.rotation.y = Math.PI / 2
  const ecliptic = ring(sphere, m.gold, .56, .027, 0, 0, 0)
  ecliptic.rotation.z = .85
  mesh(sphere, new THREE.SphereGeometry(.12, 16, 12), m.brass)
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
  const floorGrain = grain.clone()
  floorGrain.repeat.set(12, 12)
  const glazingMap = glazingTexture()
  const standard = (color, roughness = .8, metalness = 0, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness, metalness, ...extra })
  const m = {
    stone: standard(0xc6c4bf, .92, .02, {map: stoneMap, bumpMap: stoneMap, bumpScale: .045, side: THREE.DoubleSide}),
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
    floor: standard(0x434c59, .19, .28, {map: floorGrain, bumpMap: floorGrain, bumpScale: .006}),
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
  const architecture = new THREE.Group()
  scene.add(architecture)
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
      windowBay(architecture, m, a, glassRadius, span)
      cylinder(architecture, m.frame, Math.sin(a)*glassRadius, 3.93, Math.cos(a)*glassRadius, .009, .009, 7.8, 6)
      if (i % 2 === 0) lantern(bay, m, 1.95, 2.15, -.45)
    }
    const edge = a + Math.PI / count
    column(architecture, m, Math.sin(edge) * glassRadius, Math.cos(edge) * glassRadius)
  }
  for (const y of [.05, 7.84]) ring(architecture, m.frame, glassRadius, .04, 0, y, 0)
  for (const y of [2.65, 5.25]) {
    const points = []
    for (let i = 0; i <= 120; i++) {
      const a = span / 2 + (TAU - span) * i / 120
      points.push([Math.sin(a) * glassRadius, y, Math.cos(a) * glassRadius])
    }
    tube(architecture, m.frame, points, .009)
  }
  const floor = mesh(scene, new THREE.CircleGeometry(8.65, 96), m.floor, 0, -.015, 0)
  floor.rotation.x = -Math.PI / 2
  cylinder(architecture, m.darkTrim, 0, -.22, 0, 8.65, 8.8, .35, 64)
  for (const r of [1.1, 1.18, 2.6, 2.68, 6.9, 7.02]) ring(architecture, m.bronze, r, .018, 0, .002, 0)
  for (let i = 0; i < 48; i++) {
    const a = i * TAU / 48
    const mark = box(architecture, m.gold, Math.sin(a)*2.52, .005, Math.cos(a)*2.52, .025, .012, i % 4 === 0 ? .22 : .1)
    mark.rotation.y = a
  }
  // The glazed dome and its structural ribs are visible from every angle.
  const dome = mesh(scene, new THREE.SphereGeometry(glassRadius, 96, 32, 0, TAU, 0, Math.PI / 2), m.glass, 0, 7.86, 0)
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
  telescope(architecture, m)
  armillary(architecture, m)
  // Exterior platform and stairs sit below the threshold.
  for (let i = 0; i < 3; i++) {
    box(architecture, m.stone, 0, -.14 - i*.16, 8.8 + i*.43, 5.8 + i*.4, .24, 1.15)
  }
  // The gallery sits above the landscape so the glass opens onto the sky.
  cylinder(architecture, m.darkTrim, 0, -5.6, 0, 8.45, 9.3, 10, 64)
  box(architecture, m.darkTrim, 0, -.84, 19.5, 4.8, .3, 20)
  box(architecture, m.floor, 0, -.68, 19.5, 4.65, .06, 20)
  const groundMap = floorMap.clone()
  groundMap.repeat.set(28, 28)
  const groundMaterial = standard(0x878991, .65, .05, {map: groundMap, bumpMap: groundMap, bumpScale: .025})
  const ground = mesh(scene, new THREE.PlaneGeometry(150, 150), groundMaterial, 0, -16, 0)
  ground.rotation.x = -Math.PI / 2
  const doors = [makeDoor(m, 1), makeDoor(m, -1)]
  doors.forEach(door => { scene.add(door); batch(door) })
  batch(architecture)
  scene.add(new THREE.HemisphereLight(0x9db9e4, 0x453526, 1.2))
  const moon = new THREE.DirectionalLight(0xb4cafa, 2.0)
  moon.position.set(-6, 15, -5)
  scene.add(moon)
  const fill = new THREE.DirectionalLight(0xe2ba83, .65)
  fill.position.set(3, 6, 12)
  scene.add(fill)
  return { scene, doors, stars, glowMap: radial }
}

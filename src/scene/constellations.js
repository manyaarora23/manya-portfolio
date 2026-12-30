import * as THREE from 'three'
import { TOWER_Y, TOWER_Z } from './layout.js'

// Coordinates describe each constellation in its local sky plane.
export const constellations = [
  { name: 'Orion', section: 'About', angle: -5 * Math.PI / 6, elevation: .25,
    points: [[-.7,.8],[-.28,.38],[.28,.38],[.75,.85],[-.34,-.03],[0,.02],[.34,.07],[-.58,-.78],[.58,-.78]],
    lines: [[0,1],[1,2],[2,3],[1,4],[4,5],[5,6],[6,2],[4,7],[6,8]],
    description: 'An introduction to Manya will appear here.' },
  { name: 'Cassiopeia', section: 'Education', angle: -Math.PI / 2, elevation: .27,
    points: [[-.95,.4],[-.5,-.42],[0,.32],[.47,-.35],[.95,.56]],
    lines: [[0,1],[1,2],[2,3],[3,4]],
    description: 'Education and learning milestones will appear here.' },
  { name: 'Ursa Major', section: 'Projects', angle: -Math.PI / 6, elevation: .24,
    points: [[-.98,.12],[-.55,.38],[-.13,.28],[.2,.65],[.94,.58],[.79,-.2],[.14,-.22]],
    lines: [[0,1],[1,2],[2,3],[3,4],[4,5],[5,6],[6,3]],
    description: 'Selected development projects will appear here.' },
  { name: 'Lyra', section: 'Skills', angle: Math.PI / 6, elevation: .27,
    points: [[-.55,.9],[-.22,.36],[.58,.14],[.43,-.7],[-.43,-.48],[-.22,.36]],
    lines: [[0,1],[1,2],[2,3],[3,4],[4,1]],
    description: 'Technical skills and tools will appear here.' },
  { name: 'Cygnus', section: 'Achievements', angle: Math.PI / 2, elevation: .24,
    points: [[0,.98],[0,.37],[0,-.26],[0,-.95],[-.92,.08],[-.47,.23],[.47,.23],[.92,.08]],
    lines: [[0,1],[1,2],[2,3],[4,5],[5,1],[1,6],[6,7]],
    description: 'Achievements and milestones will appear here.' },
  { name: 'Andromeda', section: 'Contact', angle: 5 * Math.PI / 6, elevation: .26,
    points: [[-.94,.56],[-.36,.27],[.17,.04],[.72,-.23],[.98,-.65],[.58,.52],[.93,.8]],
    lines: [[0,1],[1,2],[2,3],[3,4],[2,5],[5,6]],
    description: 'Contact information will appear here.' },
]

export function constellationSpace(item) {
  const center = new THREE.Vector3(Math.sin(item.angle) * Math.cos(item.elevation), Math.sin(item.elevation), -Math.cos(item.angle) * Math.cos(item.elevation))
  const right = new THREE.Vector3(Math.cos(item.angle), 0, Math.sin(item.angle))
  const up = new THREE.Vector3().crossVectors(right, center).normalize()
  const offset = new THREE.Vector3(0, TOWER_Y, TOWER_Z)
  const points = item.points.map(([x, y]) => center.clone().multiplyScalar(48)
    .addScaledVector(right, x * 5).addScaledVector(up, y * 4).add(offset))
  return { center: center.multiplyScalar(48).add(offset), points }
}

export const constellationPositions = constellations.map(constellationSpace)

export function createConstellationMeshes(parent, glowMap) {
  return constellations.map((item, index) => {
    const { points } = constellationPositions[index]
    const group = new THREE.Group()
    const linePositions = []
    item.lines.forEach(([a, b]) => {
      linePositions.push(...points[a].toArray(), ...points[b].toArray())
    })
    const lineGeometry = new THREE.BufferGeometry()
    lineGeometry.setAttribute('position', new THREE.Float32BufferAttribute(linePositions, 3))
    const lines = new THREE.LineSegments(lineGeometry, new THREE.LineBasicMaterial({
      color: 0xb4c9e2, transparent: true, opacity: .28, depthWrite: false,
    }))
    group.add(lines)
    const coreMaterial = new THREE.MeshBasicMaterial({ color: 0xf9e7c2, transparent: true, opacity: 1 })
    const glowMaterial = new THREE.SpriteMaterial({
      map: glowMap, color: 0xc8d9f4, transparent: true, opacity: .4,
      blending: THREE.AdditiveBlending, depthWrite: false,
    })
    points.forEach((point, n) => {
      const star = new THREE.Mesh(new THREE.SphereGeometry(n === 0 ? .17 : .12, 12, 8), coreMaterial)
      star.position.copy(point)
      group.add(star)
      const glow = new THREE.Sprite(glowMaterial)
      glow.position.copy(point)
      glow.scale.setScalar(n === 0 ? 1.3 : .9)
      group.add(glow)
    })
    parent.add(group)
    return { group, lines, glowMaterial, coreMaterial }
  })
}

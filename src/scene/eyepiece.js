import * as THREE from 'three'
import { smoothMove } from './cameraMotion.js'

// The optical field uses normalized coordinates, independent of tower scale.
export function opticalRadius(aspect) {
  return .80 * Math.min(1, aspect)
}

export function opticalBlend(progress) {
  return smoothMove((progress - .62) / .38)
}

function seededRandom(seed) {
  return () => {
    seed = seed * 16807 % 2147483647
    return (seed - 1) / 2147483646
  }
}

function pointMaterial(radius, pixelRatio, focal = false) {
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    uniforms: {
      uRadius: { value: radius }, uRatio: { value: pixelRatio },
      uOpacity: { value: 1 }, uFocal: { value: focal ? 1 : 0 },
    },
    vertexShader: `
      attribute float size;
      attribute float brightness;
      uniform float uRatio;
      uniform float uRadius;
      varying float vBrightness;
      varying float vDistance;
      void main() {
        vec4 world = modelMatrix * vec4(position, 1.0);
        vDistance = length(world.xy / uRadius);
        vBrightness = brightness;
        gl_Position = projectionMatrix * viewMatrix * world;
        gl_PointSize = size * uRatio;
      }`,
    fragmentShader: `
      uniform float uOpacity;
      uniform float uFocal;
      varying float vBrightness;
      varying float vDistance;
      void main() {
        if (vDistance > .94) discard;
        float r = length(gl_PointCoord - .5) * 2.0;
        float core = 1.0 - smoothstep(uFocal > .5 ? .16 : .28, .8, r);
        float halo = uFocal * .16 * (1.0 - smoothstep(.15, 1.0, r));
        float alpha = (core + halo) * vBrightness * uOpacity;
        if (alpha < .01) discard;
        gl_FragColor = vec4(mix(vec3(.68, .77, .90), vec3(1.0, .86, .63), vBrightness * .55), alpha);
        #include <colorspace_fragment>
      }`,
  })
}

function pointsGeometry(points, sizes, brightness) {
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(points, 3))
  geometry.setAttribute('size', new THREE.Float32BufferAttribute(sizes, 1))
  geometry.setAttribute('brightness', new THREE.Float32BufferAttribute(brightness, 1))
  return geometry
}

export function createEyepiece(constellations, pixelRatio) {
  const scene = new THREE.Scene()
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, .1, 20)
  camera.position.z = 5
  const background = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    uniforms: { uAspect: { value: 1 }, uRadius: { value: .88 }, uRegion: { value: 0 }, uOpacity: { value: 1 } },
    vertexShader: `
      varying vec2 vUv;
      void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `
      uniform float uAspect;
      uniform float uRadius;
      uniform float uRegion;
      uniform float uOpacity;
      varying vec2 vUv;
      float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float noise(vec2 p) {
        vec2 i = floor(p), f = fract(p);
        f = f*f*(3.0-2.0*f);
        return mix(mix(hash(i), hash(i+vec2(1,0)), f.x),
          mix(hash(i+vec2(0,1)), hash(i+vec2(1)), f.x), f.y);
      }
      float fbm(vec2 p) {
        float v = 0.0, a = .5;
        for (int i = 0; i < 4; i++) { v += a * noise(p); p = p * 2.03 + 7.1; a *= .5; }
        return v;
      }
      void main() {
        vec2 p = (vUv - .5) * vec2(2.0 * uAspect, 2.0) / uRadius;
        float r = length(p);
        vec2 q = p + vec2(uRegion * 3.7, uRegion * 1.3);
        float dust = fbm(q * 3.5);
        float distanceToBand = (p.y + .31*p.x - .12*sin(p.x*4.0 + uRegion)) * 3.1;
        float band = exp(-distanceToBand * distanceToBand);
        float cloud = smoothstep(.35, .83, dust) * band;
        vec3 color = vec3(.006, .009, .016) + vec3(.030, .038, .052) * cloud;
        color += vec3(.012, .009, .006) * cloud * noise(q * 11.0);
        color *= 1.0 - .72 * smoothstep(.66, 1.0, r);
        // A thin machined rim and two quiet internal reflections.
        float rim = 1.0 - smoothstep(.001, .004, abs(r - 1.0));
        float etch = 1.0 - smoothstep(.001, .003, abs(r - 1.026));
        color += vec3(.12, .088, .045) * rim + vec3(.035, .028, .018) * etch;
        color = mix(color, vec3(.003, .0035, .005), smoothstep(1.03, 1.15, r));
        gl_FragColor = vec4(color, uOpacity);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  })
  const backdrop = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), background)
  backdrop.position.z = -3
  backdrop.renderOrder = -10
  scene.add(backdrop)

  const regions = constellations.map((item, index) => {
    const random = seededRandom(701 + index * 137)
    const group = new THREE.Group()
    const coords = [], sizes = [], brightness = []
    for (let i = 0; i < 2400; i++) {
      const a = random() * Math.PI * 2, r = Math.sqrt(random()) * .93
      const magnitude = random()
      coords.push(Math.cos(a) * r, Math.sin(a) * r, -1)
      sizes.push(.75 + Math.pow(magnitude, 8) * 2.1)
      brightness.push(.19 + Math.pow(magnitude, 3) * .58)
    }
    const dustMaterial = pointMaterial(.88, pixelRatio)
    const dust = new THREE.Points(pointsGeometry(coords, sizes, brightness), dustMaterial)
    group.add(dust)
    const stars = [], starSizes = [], starBrightness = [], lines = []
    item.points.forEach(([x, y], i) => {
      stars.push(x * .61, y * .61, .2)
      starSizes.push(i === 0 ? 11 : 9)
      starBrightness.push(1)
    })
    item.lines.forEach(([a, b]) => {
      lines.push(...stars.slice(a * 3, a * 3 + 3), ...stars.slice(b * 3, b * 3 + 3))
    })
    const focalMaterial = pointMaterial(.88, pixelRatio, true)
    const focal = new THREE.Points(pointsGeometry(stars, starSizes, starBrightness), focalMaterial)
    focal.renderOrder = 3
    group.add(focal)
    const lineGeometry = new THREE.BufferGeometry()
    lineGeometry.setAttribute('position', new THREE.Float32BufferAttribute(lines, 3))
    const lineMaterial = new THREE.LineBasicMaterial({ color: 0xc7b58f, transparent: true, depthWrite: false })
    const line = new THREE.LineSegments(lineGeometry, lineMaterial)
    line.renderOrder = 2
    group.add(line)
    scene.add(group)
    group.visible = false
    return { group, dustMaterial, focalMaterial, lineMaterial }
  })

  let radius = .88
  function resize(aspect) {
    radius = opticalRadius(aspect)
    camera.left = -aspect; camera.right = aspect
    camera.updateProjectionMatrix()
    backdrop.scale.x = aspect
    background.uniforms.uAspect.value = aspect
    background.uniforms.uRadius.value = radius
    regions.forEach(({ group, dustMaterial, focalMaterial }) => {
      group.scale.set(radius, radius, 1)
      dustMaterial.uniforms.uRadius.value = radius
      focalMaterial.uniforms.uRadius.value = radius
    })
  }
  function update({ index, previous, adjustment, reveal, opacity }) {
    const t = smoothMove(adjustment)
    const sign = index >= previous ? 1 : -1
    background.uniforms.uRegion.value = previous + (index - previous) * t
    background.uniforms.uOpacity.value = opacity
    regions.forEach(({ group, dustMaterial, focalMaterial, lineMaterial }, i) => {
      const incoming = i === index, outgoing = i === previous && previous !== index
      group.visible = incoming || (outgoing && t < 1)
      if (!group.visible) return
      const weight = incoming ? (previous === index ? 1 : t) : 1 - t
      const appearance = incoming ? reveal : 1
      group.position.x = radius * (incoming ? (1 - t) * sign * .18 : -t * sign * .18)
      dustMaterial.uniforms.uOpacity.value = opacity * weight * appearance
      focalMaterial.uniforms.uOpacity.value = opacity * weight * smoothMove(appearance * 2)
      lineMaterial.opacity = opacity * weight * .8 * smoothMove((appearance - .35) / .65)
    })
  }
  return { scene, camera, resize, update }
}

import * as THREE from 'three'

export function createStars() {
  let seed = 821
  const random = () => {
    seed = (seed * 16807) % 2147483647
    return (seed - 1) / 2147483646
  }
  const positions = [], sizes = [], colors = [], phases = []
  const cool = new THREE.Color('#b4c9e5'), warm = new THREE.Color('#ead4ae')
  for (let i = 0; i < 18000; i++) {
    const azimuth = random() * Math.PI * 2
    const elevation = -.06 + random() * 1.62
    const radius = 65
    positions.push(
      Math.sin(azimuth) * Math.cos(elevation) * radius,
      Math.sin(elevation) * radius,
      Math.cos(azimuth) * Math.cos(elevation) * radius
    )
    const magnitude = random()
    sizes.push(magnitude > .993 ? 3.1 : .65 + Math.pow(magnitude, 5) * 1.25)
    const color = cool.clone().lerp(warm, random() * .55)
    colors.push(color.r, color.g, color.b)
    phases.push(random() * Math.PI * 2)
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geometry.setAttribute('starSize', new THREE.Float32BufferAttribute(sizes, 1))
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3))
  geometry.setAttribute('phase', new THREE.Float32BufferAttribute(phases, 1))
  const material = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    vertexColors: true,
    uniforms: { time: { value: 0 }, pixelRatio: { value: Math.min(window.devicePixelRatio, 1.6) } },
    vertexShader: `
      attribute float starSize;
      attribute float phase;
      uniform float time;
      uniform float pixelRatio;
      varying vec3 vColor;
      varying float brightness;
      void main() {
        vColor = color;
        float brightStar = step(3.0, starSize);
        float shimmer = sin(time * .4 + phase);
        float glint = pow(max(0.0, sin(time * .62 + phase * 7.0)), 12.0);
        brightness = .81 + .025 * shimmer + brightStar * .14 * glint;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        gl_PointSize = starSize * pixelRatio * (1.0 + brightStar * .08 * glint);
      }
    `,
    fragmentShader: `
      varying vec3 vColor;
      varying float brightness;
      void main() {
        float r = length(gl_PointCoord - vec2(.5));
        float alpha = (1.0 - smoothstep(.15, .5, r)) * brightness;
        if (alpha < .02) discard;
        gl_FragColor = vec4(vColor, alpha);
        #include <colorspace_fragment>
      }
    `,
  })
  const points = new THREE.Points(geometry, material)
  points.renderOrder = -1
  return points
}

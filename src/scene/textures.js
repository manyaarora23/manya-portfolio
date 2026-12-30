import * as THREE from 'three'

function seeded(seed) {
  return () => {
    seed = (seed * 16807) % 2147483647
    return (seed - 1) / 2147483646
  }
}

function canvasTexture(width, height, paint, repeat = true) {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  paint(canvas.getContext('2d'), width, height)
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  if (repeat) texture.wrapS = texture.wrapT = THREE.RepeatWrapping
  texture.anisotropy = 4
  return texture
}

export function stoneTexture() {
  return canvasTexture(1024, 1024, (ctx, w, h) => {
    const random = seeded(517)
    ctx.fillStyle = '#292c32'
    ctx.fillRect(0, 0, w, h)
    for (let row = 0; row < 8; row++) {
      for (let col = -1; col < 5; col++) {
        const x = col * 256 + (row % 2) * 128
        const y = row * 128
        const shade = 64 + random() * 18
        const gradient = ctx.createLinearGradient(x, y, x + 80, y + 128)
        gradient.addColorStop(0, `rgb(${shade + 16},${shade + 17},${shade + 18})`)
        gradient.addColorStop(.15, `rgb(${shade + 5},${shade + 7},${shade + 10})`)
        gradient.addColorStop(1, `rgb(${shade - 7},${shade - 4},${shade})`)
        ctx.fillStyle = gradient
        ctx.fillRect(x + 3, y + 3, 250, 122)
        ctx.strokeStyle = 'rgba(177,172,158,.22)'
        ctx.strokeRect(x + 4, y + 4, 248, 120)
      }
    }
    for (let i = 0; i < 125000; i++) {
      const light = random() > .5
      ctx.fillStyle = light ? 'rgba(198,191,174,.075)' : 'rgba(10,14,21,.13)'
      ctx.fillRect(random() * w, random() * h, 1 + random() * 3, 1 + random() * 2)
    }
    for (let i = 0; i < 55; i++) {
      const x = random() * w, y = random() * h
      ctx.strokeStyle = 'rgba(20,23,29,.26)'
      ctx.lineWidth = 1
      ctx.beginPath()
      ctx.moveTo(x, y)
      ctx.lineTo(x + random() * 16, y + 7)
      ctx.lineTo(x + random() * 24, y + 15)
      ctx.stroke()
    }
  })
}

export function woodTexture() {
  return canvasTexture(512, 1024, (ctx, w, h) => {
    const random = seeded(783)
    ctx.fillStyle = '#503322'
    ctx.fillRect(0, 0, w, h)
    for (let x = 0; x < w; x += 64) {
      ctx.fillStyle = `rgba(177,111,58,${.05 + random() * .13})`
      ctx.fillRect(x + 2, 0, 60, h)
      ctx.fillStyle = '#2b1c16'
      ctx.fillRect(x, 0, 3, h)
    }
    for (let i = 0; i < 3500; i++) {
      const x = random() * w, y = random() * h, length = 15 + random() * 190
      ctx.strokeStyle = random() > .5 ? 'rgba(205,145,83,.12)' : 'rgba(22,12,9,.22)'
      ctx.lineWidth = .5 + random() * 1.3
      ctx.beginPath()
      ctx.moveTo(x, y)
      ctx.bezierCurveTo(x + 4, y + length / 3, x - 4, y + length * .7, x + 2, y + length)
      ctx.stroke()
    }
  })
}

// Radially laid timber boards for the observatory's circular instrument floor.
export function radialTimberTexture() {
  return canvasTexture(1024, 1024, (ctx, w, h) => {
    const random = seeded(913), center = w / 2, count = 96
    const polar = (r, a) => [center + Math.cos(a) * r, center + Math.sin(a) * r]
    ctx.fillStyle = '#30251f'
    ctx.fillRect(0, 0, w, h)
    for (let i = 0; i < count; i++) {
      const a = i * Math.PI * 2 / count, b = (i + 1) * Math.PI * 2 / count
      const shade = 65 + random() * 22
      ctx.beginPath()
      ctx.moveTo(center, center)
      ctx.arc(center, center, 730, a + .0015, b - .0015)
      ctx.closePath()
      ctx.fillStyle = `rgb(${shade + 15},${shade},${shade - 8})`
      ctx.fill()
      for (let j = 0; j < 28; j++) {
        const angle = a + (b - a) * random(), start = 35 + random() * 620
        const p = polar(start, angle), q = polar(start + 15 + random() * 90, angle + (random() - .5) * .007)
        ctx.strokeStyle = random() > .5 ? 'rgba(177,141,106,.15)' : 'rgba(22,15,12,.24)'
        ctx.lineWidth = .6 + random()
        ctx.beginPath(); ctx.moveTo(...p); ctx.lineTo(...q); ctx.stroke()
      }
      for (const r of [175 + (i % 3) * 25, 365 + (i % 4) * 23]) {
        ctx.strokeStyle = '#32261f'
        ctx.lineWidth = 1.8
        ctx.beginPath(); ctx.arc(center, center, r, a, b); ctx.stroke()
      }
    }
  }, false)
}

export function skyTexture() {
  return canvasTexture(1024, 512, (ctx, w, h) => {
    const hash = (x, y) => {
      const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453
      return n - Math.floor(n)
    }
    const noise = (x, y) => {
      const ix = Math.floor(x), iy = Math.floor(y)
      let fx = x - ix, fy = y - iy
      fx = fx * fx * (3 - 2 * fx)
      fy = fy * fy * (3 - 2 * fy)
      const a = hash(ix, iy) * (1 - fx) + hash(ix + 1, iy) * fx
      const b = hash(ix, iy + 1) * (1 - fx) + hash(ix + 1, iy + 1) * fx
      return a * (1 - fy) + b * fy
    }
    const image = ctx.createImageData(w, h)
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const u = x / w, v = y / h
        const band = Math.exp(-Math.pow((v - .32 - Math.sin(u * Math.PI * 4) * .09) * 13, 2))
        let dust = 0, amplitude = .55, frequency = 6
        for (let octave = 0; octave < 5; octave++) {
          dust += noise(u * frequency * 2, v * frequency) * amplitude
          frequency *= 2
          amplitude *= .5
        }
        const horizon = Math.exp(-Math.pow((v - .51) * 9, 2))
        const glow = band * Math.max(0, dust - .25) * 55
        const i = (y * w + x) * 4
        image.data[i] = 8 + horizon * 13 + glow * .8
        image.data[i + 1] = 15 + horizon * 20 + glow * .9
        image.data[i + 2] = 32 + horizon * 26 + glow
        image.data[i + 3] = 255
      }
    }
    ctx.putImageData(image, 0, 0)
  }, false)
}

export function radialTexture() {
  return canvasTexture(128, 128, (ctx, w, h) => {
    const gradient = ctx.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2)
    gradient.addColorStop(0, 'rgba(255,255,255,1)')
    gradient.addColorStop(.2, 'rgba(255,255,255,.55)')
    gradient.addColorStop(.55, 'rgba(255,255,255,.14)')
    gradient.addColorStop(1, 'rgba(255,255,255,0)')
    ctx.fillStyle = gradient
    ctx.fillRect(0, 0, w, h)
  }, false)
}

export function grainTexture() {
  return canvasTexture(256, 256, (ctx, w, h) => {
    const random = seeded(188)
    const image = ctx.createImageData(w, h)
    for (let i = 0; i < image.data.length; i += 4) {
      const value = 207 + random() * 43
      image.data[i] = value
      image.data[i + 1] = value
      image.data[i + 2] = value
      image.data[i + 3] = 255
    }
    ctx.putImageData(image, 0, 0)
  })
}

export function galaxyTexture() {
  return canvasTexture(512, 256, (ctx, w, h) => {
    const random = seeded(614)
    const halo = ctx.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2)
    halo.addColorStop(0, 'rgba(245,220,184,.65)')
    halo.addColorStop(.09, 'rgba(188,198,219,.35)')
    halo.addColorStop(.4, 'rgba(113,143,186,.12)')
    halo.addColorStop(1, 'rgba(87,118,171,0)')
    ctx.save()
    ctx.translate(w / 2, h / 2)
    ctx.scale(1, .42)
    ctx.translate(-w / 2, -h / 2)
    ctx.fillStyle = halo
    ctx.fillRect(0, -h, w, h * 3)
    ctx.restore()
    for (let i = 0; i < 18000; i++) {
      const r = Math.pow(random(), .65) * 225
      const a = r * .038 + (i % 2) * Math.PI + (random() - .5) * (.5 + r / 100)
      const x = w / 2 + Math.cos(a) * r
      const y = h / 2 + Math.sin(a) * r * .38
      ctx.fillStyle = `rgba(180,198,228,${(1 - r / 240) * .21})`
      ctx.fillRect(x, y, 1.2, .9)
    }
  }, false)
}

export function glazingTexture() {
  return canvasTexture(512, 512, (ctx, w, h) => {
    const image = ctx.createImageData(w, h)
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const u = x / w, v = y / h
        const streak = Math.exp(-Math.pow((u - .23 - v * .3) * 4.5, 2))
        const edge = Math.pow(Math.abs(u - .5) * 2, 14) * .07
        const alpha = streak * .2 * (1 - v * .55) + edge
        const i = (y * w + x) * 4
        image.data[i] = 170
        image.data[i + 1] = 195
        image.data[i + 2] = 219
        image.data[i + 3] = Math.round(alpha * 255)
      }
    }
    ctx.putImageData(image, 0, 0)
  }, false)
}

// Very slight, seamless surface variation bends reflected light across the glass.
export function glassNormalTexture() {
  const texture = canvasTexture(256, 256, (ctx, w, h) => {
    const image = ctx.createImageData(w, h)
    const waves = [[2, 1, .055], [3, -2, .035], [7, 5, .014], [13, -9, .006]]
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        let nx = 0, ny = 0
        for (const [u, v, strength] of waves) {
          const wave = Math.cos(Math.PI * 2 * (u * x / w + v * y / h))
          nx += wave * strength
          ny += wave * strength * Math.sign(v) * .6
        }
        const i = (y * w + x) * 4
        image.data[i] = (nx * .5 + .5) * 255
        image.data[i + 1] = (ny * .5 + .5) * 255
        image.data[i + 2] = 255
        image.data[i + 3] = 255
      }
    }
    ctx.putImageData(image, 0, 0)
  })
  texture.colorSpace = THREE.NoColorSpace
  return texture
}

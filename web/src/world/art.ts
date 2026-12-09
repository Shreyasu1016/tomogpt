import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { STANDS, ZONES } from './layout'

export function rng(seed: number) {
  let s = seed >>> 0
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0
    return s / 4294967296
  }
}

const _m = new THREE.Matrix4()
const _q = new THREE.Quaternion()
const _e = new THREE.Euler()
const _p = new THREE.Vector3()
const _s = new THREE.Vector3()
const _c = new THREE.Color()

type V3 = [number, number, number]

/** Collects many static pieces with vertex colors into one geometry (one draw call per material). */
export class Merge {
  geos: THREE.BufferGeometry[] = []
  add(geo: THREE.BufferGeometry, color: string | THREE.Color | null, pos: V3 = [0, 0, 0], rot: V3 = [0, 0, 0], scl: V3 | number = 1) {
    const g = geo.index ? geo.toNonIndexed() : geo.clone()
    for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal' && k !== 'uv' && !(k === 'color' && color === null)) g.deleteAttribute(k)
    const s = typeof scl === 'number' ? [scl, scl, scl] : scl
    _m.compose(_p.set(...pos), _q.setFromEuler(_e.set(...rot)), _s.set(s[0], s[1], s[2]))
    g.applyMatrix4(_m)
    if (!g.attributes.uv) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2))
    if (color === null) {
      this.geos.push(g)
      return this
    }
    const n = g.attributes.position.count
    const col = new Float32Array(n * 3)
    _c.set(color)
    for (let i = 0; i < n; i++) {
      col[i * 3] = _c.r
      col[i * 3 + 1] = _c.g
      col[i * 3 + 2] = _c.b
    }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3))
    this.geos.push(g)
    return this
  }
  box(color: string, pos: V3, size: V3, rot: V3 = [0, 0, 0]) {
    return this.add(BOX, color, pos, rot, size)
  }
  cyl(color: string, pos: V3, r: number, h: number, rot: V3 = [0, 0, 0], seg = 10) {
    return this.add(cylGeo(seg), color, pos, rot, [r, h, r])
  }
  /** A straight beam between two points. */
  beam(color: string, a: V3, b: V3, thick: number, round = false) {
    const va = new THREE.Vector3(...a)
    const vb = new THREE.Vector3(...b)
    const len = va.distanceTo(vb)
    const mid = va.clone().add(vb).multiplyScalar(0.5)
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), vb.clone().sub(va).normalize())
    const g = (round ? cylGeo(6) : BOX).clone()
    g.applyMatrix4(new THREE.Matrix4().compose(mid, q, new THREE.Vector3(thick, len, thick)))
    return this.add(g, color)
  }
  build(): THREE.BufferGeometry | null {
    if (!this.geos.length) return null
    const g = mergeGeometries(this.geos, false)
    this.geos.forEach((x) => x.dispose())
    this.geos = []
    g.morphAttributes = {}
    g.computeBoundingSphere()
    return g
  }
}

export const BOX = new THREE.BoxGeometry(1, 1, 1)
const cylCache = new Map<number, THREE.BufferGeometry>()
export function cylGeo(seg: number) {
  let g = cylCache.get(seg)
  if (!g) {
    g = new THREE.CylinderGeometry(1, 1, 1, seg)
    cylCache.set(seg, g)
  }
  return g
}

// ---------- canvas textures ----------
function canvas(w: number, h: number) {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  return [c, c.getContext('2d')!] as const
}
function tex(c: HTMLCanvasElement, srgb = true) {
  const t = new THREE.CanvasTexture(c)
  if (srgb) t.colorSpace = THREE.SRGBColorSpace
  t.anisotropy = 4
  return t
}

export const GROUND_SIZE = 48

/** Packed dirt + concrete yard with driven paths, oil stains and tyre tracks. */
export function makeGroundTexture() {
  const N = 1024
  const S = N / GROUND_SIZE
  const [c, g] = canvas(N, N)
  const r = rng(11)
  const P = (x: number, z: number) => [(x + GROUND_SIZE / 2) * S, (z + GROUND_SIZE / 2) * S] as const
  g.fillStyle = '#101830'
  g.fillRect(0, 0, N, N)
  // midnight-blue carpet mottling with soft violet shadows
  for (let i = 0; i < 900; i++) {
    const blue = 22 + Math.floor(r() * 24)
    const violet = 34 + Math.floor(r() * 34)
    g.fillStyle = `rgba(${blue},${blue + 8},${violet + 28},${0.1 + r() * 0.18})`
    g.beginPath()
    g.ellipse(r() * N, r() * N, 4 + r() * 30, 3 + r() * 20, r() * 3, 0, Math.PI * 2)
    g.fill()
  }
  // signal paths from the room centre to each ritual corner
  g.lineCap = 'round'
  for (const z of ZONES) {
    const [sx, sz] = STANDS[z.id]
    const [ax, ay] = P(0, 0)
    const [bx, by] = P(sx, sz)
    g.strokeStyle = 'rgba(44,55,104,0.72)'
    g.lineWidth = 3.0 * S
    g.beginPath()
    g.moveTo(ax, ay)
    g.lineTo(bx, by)
    g.stroke()
    // a thin luminous carrier wave inside each path
    g.strokeStyle = z.id === 'charge' ? 'rgba(143,245,207,0.32)' : z.id === 'snack' ? 'rgba(255,191,135,0.3)' : 'rgba(183,156,255,0.28)'
    g.lineWidth = 0.12 * S
    g.setLineDash([0.5 * S, 0.34 * S])
    g.beginPath()
    g.moveTo(ax, ay)
    g.lineTo(bx, by)
    g.stroke()
    g.setLineDash([])
  }
  // central listening rug
  {
    const [x, y] = P(0, 0)
    g.fillStyle = 'rgba(29,35,76,0.88)'
    g.beginPath()
    g.arc(x, y, 5.2 * S, 0, Math.PI * 2)
    g.fill()
    for (const [rad, color] of [[4.65, 'rgba(255,208,138,0.32)'], [3.7, 'rgba(143,245,207,0.2)'], [2.65, 'rgba(183,156,255,0.2)']] as const) {
      g.strokeStyle = color
      g.lineWidth = 0.1 * S
      g.setLineDash([0.45 * S, 0.35 * S])
      g.beginPath()
      g.arc(x, y, rad * S, 0, Math.PI * 2)
      g.stroke()
    }
    g.setLineDash([])
  }
  // darker circular mats beneath landmarks
  for (const z of ZONES) {
    const [x, y] = P(z.pos[0], z.pos[1])
    g.fillStyle = 'rgba(31,38,78,0.76)'
    g.beginPath()
    g.arc(x, y, (z.slab ?? 4.5) * S, 0, Math.PI * 2)
    g.fill()
  }
  // soft violet contact shadows and worn patches
  for (let i = 0; i < 40; i++) {
    const x = r() * N
    const y = r() * N
    const rad = 0.4 * S + r() * 1.4 * S
    const gr = g.createRadialGradient(x, y, 0, x, y, rad)
    gr.addColorStop(0, `rgba(23,18,55,${0.34 + r() * 0.24})`)
    gr.addColorStop(1, 'rgba(23,18,55,0)')
    g.fillStyle = gr
    g.beginPath()
    g.ellipse(x, y, rad, rad * (0.5 + r() * 0.5), r() * 3, 0, Math.PI * 2)
    g.fill()
  }
  // tiny analogue waveform doodles woven into the carpet
  for (let i = 0; i < 34; i++) {
    const x = r() * N
    const y = r() * N
    const len = 18 + r() * 42
    g.strokeStyle = r() > 0.5 ? 'rgba(143,245,207,0.11)' : 'rgba(255,191,135,0.1)'
    g.lineWidth = 1.2
    g.beginPath()
    g.moveTo(x, y)
    for (let k = 1; k <= 6; k++) g.lineTo(x + (len / 6) * k, y + (r() - 0.5) * 9)
    g.stroke()
  }
  // gentle grain and star-like dust
  for (let i = 0; i < 5000; i++) {
    const warm = r() > 0.72
    const v = warm ? 150 + r() * 80 : 45 + r() * 50
    g.fillStyle = warm ? `rgba(${v},${v * 0.86},${v * 0.66},${0.16 + r() * 0.2})` : `rgba(${v * 0.7},${v * 0.82},${v + 45},${0.16 + r() * 0.22})`
    g.fillRect(r() * N, r() * N, 1 + r() * 1.5, 1 + r() * 1.5)
  }
  const t = tex(c)
  t.anisotropy = 8
  return t
}

/** Soft dark blob for fake contact shadows. */
export function makeBlobTexture() {
  const [c, g] = canvas(64, 64)
  const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32)
  gr.addColorStop(0, 'rgba(0,0,0,0.85)')
  gr.addColorStop(0.5, 'rgba(0,0,0,0.45)')
  gr.addColorStop(1, 'rgba(0,0,0,0)')
  g.fillStyle = gr
  g.fillRect(0, 0, 64, 64)
  return tex(c, false)
}

/** White radial falloff, tinted per light pool through vertex colors (additive). */
export function makeGlowTexture() {
  const [c, g] = canvas(128, 128)
  const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64)
  gr.addColorStop(0, 'rgba(255,255,255,1)')
  gr.addColorStop(0.25, 'rgba(255,255,255,0.55)')
  gr.addColorStop(0.6, 'rgba(255,255,255,0.14)')
  gr.addColorStop(1, 'rgba(255,255,255,0)')
  g.fillStyle = gr
  g.fillRect(0, 0, 128, 128)
  return tex(c)
}

/** Chain-link fence: diagonal wire grid with alpha. */
export function makeFenceTexture() {
  const [c, g] = canvas(128, 128)
  g.clearRect(0, 0, 128, 128)
  // acoustic wall slats with small signal lights; transparent gaps keep depth in the room boundary
  for (let x = 0; x < 128; x += 16) {
    g.fillStyle = 'rgba(105,96,156,0.82)'
    g.fillRect(x + 3, 0, 7, 128)
    g.fillStyle = 'rgba(246,234,212,0.28)'
    g.fillRect(x + 4, 0, 1, 128)
  }
  g.strokeStyle = 'rgba(143,245,207,0.5)'
  g.lineWidth = 1.5
  for (const y of [32, 78]) {
    g.beginPath()
    for (let x = 0; x <= 128; x += 8) {
      const yy = y + Math.sin(x * 0.35) * 4
      if (x === 0) g.moveTo(x, yy)
      else g.lineTo(x, yy)
    }
    g.stroke()
  }
  g.fillStyle = 'rgba(255,191,135,0.8)'
  for (let x = 8; x < 128; x += 32) {
    g.beginPath()
    g.arc(x, 108, 2.2, 0, Math.PI * 2)
    g.fill()
  }
  const t = tex(c)
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  return t
}

/** Far city skyline with a few lit windows, wrapped on a cylinder. */
export function makeSkylineTexture() {
  const W = 2048
  const H = 160
  const [c, g] = canvas(W, H)
  const r = rng(5)
  g.clearRect(0, 0, W, H)
  // A distant wraparound shelf of radios, receivers and antenna silhouettes.
  let x = 0
  while (x < W) {
    const w = 34 + r() * 88
    const h = 28 + r() * r() * 112
    g.fillStyle = r() > 0.5 ? '#080d1f' : '#0d132b'
    g.fillRect(x, H - h, w, h)
    // tuner strip
    if (w > 42 && h > 40) {
      const ty = H - h + 10 + r() * Math.max(4, h * 0.35)
      g.fillStyle = 'rgba(246,234,212,0.16)'
      g.fillRect(x + 7, ty, w - 14, 5)
      g.fillStyle = r() > 0.5 ? 'rgba(143,245,207,0.75)' : 'rgba(255,191,135,0.78)'
      g.fillRect(x + 9 + r() * (w - 22), ty + 1, 3, 3)
    }
    // dial lamps and tiny frequency windows
    for (let wy = H - h + 8; wy < H - 6; wy += 10) {
      for (let wx = x + 6; wx < x + w - 5; wx += 9) {
        if (r() > 0.88) {
          g.fillStyle = r() > 0.72 ? 'rgba(143,245,207,0.7)' : 'rgba(255,191,135,0.72)'
          g.beginPath()
          g.arc(wx, wy, 1.6 + r(), 0, Math.PI * 2)
          g.fill()
        }
      }
    }
    // antenna pins with apricot tips
    if (h > 78 && r() > 0.35) {
      const ax = x + w * (0.25 + r() * 0.5)
      g.strokeStyle = 'rgba(105,96,156,0.8)'
      g.lineWidth = 2
      g.beginPath()
      g.moveTo(ax, H - h)
      g.lineTo(ax + (r() - 0.5) * 10, H - h - 22 - r() * 18)
      g.stroke()
      g.fillStyle = '#ffbf87'
      g.fillRect(ax - 1.5, H - h - 25, 3, 3)
    }
    x += w + r() * 8
  }
  const t = tex(c)
  t.wrapS = THREE.RepeatWrapping
  t.repeat.set(2, 1)
  return t
}

/** Name sign for zones, statues. */
export function makeLabelTexture(title: string, sub: string | null, color: string, w = 512, h = 128) {
  const [c, g] = canvas(w, h)
  g.clearRect(0, 0, w, h)
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  const font = '"SF Pro Display", "Inter", system-ui, -apple-system, "Segoe UI", sans-serif'
  g.font = `700 ${Math.round(h * 0.34)}px ${font}`
  // glow
  g.shadowColor = color
  g.shadowBlur = h * 0.18
  g.fillStyle = '#fff6ea'
  const titleY = sub ? h * 0.38 : h * 0.5
  if ('letterSpacing' in g) (g as unknown as { letterSpacing: string }).letterSpacing = `${Math.round(h * 0.03)}px`
  g.fillText(title.toUpperCase(), w / 2, titleY, w * 0.94)
  if (sub) {
    g.shadowBlur = 0
    g.font = `600 ${Math.round(h * 0.2)}px ${font}`
    g.fillStyle = color
    g.fillText(sub, w / 2, h * 0.76, w * 0.94)
  }
  const t = tex(c)
  return t
}

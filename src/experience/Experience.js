// Orchestrates the journey: scroll position -> camera, which scene is on screen, and the HUD overlays.
import * as THREE from 'three'
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js'
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js'
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js'
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js'
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js'
import { createSpace, BODIES, bodyById } from './space.js'
import { createWorkshop, SCREEN } from './workshop.js'
import { HAS_PROJECTS } from '../content.js'

const clamp01 = (x) => Math.min(1, Math.max(0, x))
const smooth = (a, b, x) => { const t = clamp01((x - a) / (b - a)); return t * t * (3 - 2 * t) }
const ease = (t) => t * t * t * (t * (t * 6 - 15) + 10)
const lerp = THREE.MathUtils.lerp

// The order of the trip. `len` is how much scrolling (in viewport heights / 100) each part takes.
const PLAN = [
  { id: 'hero', kind: 'desk', len: 0.6 },
  { id: 'enter', kind: 'dolly-in', len: 0.9 },
  { id: 'star', travel: 0.7, hold: 0.85 },
  { id: 'web', travel: 0.55, hold: 0.85 },
  { id: 'mobile', travel: 0.55, hold: 0.85 },
  { id: 'backend', travel: 0.55, hold: 0.85 },
  { id: 'games', travel: 0.55, hold: 0.85 },
  { id: 'hardware', travel: 0.55, hold: 0.85 },
  { id: 'teaching', travel: 0.55, hold: 0.85 },
  { id: 'projects', travel: 0.55, hold: 1.0 },
  { id: 'comet', travel: 0.5, hold: 0.7 },
  { id: 'proto', travel: 0.5, hold: 0.7 },
  { id: 'leave', kind: 'pullback', len: 0.6 },
  { id: 'exit', kind: 'dolly-out', len: 0.8 },
  { id: 'dawn', kind: 'desk', len: 0.7 },
].filter((s) => s.id !== 'projects' || HAS_PROJECTS)

export function buildTimeline() {
  let total = 0
  for (const s of PLAN) total += s.len ?? s.travel + s.hold
  const ranges = {}
  let acc = 0
  for (const s of PLAN) {
    if (s.len != null) { ranges[s.id] = { a: acc / total, b: (acc + s.len) / total }; acc += s.len }
    else { ranges[s.id] = { t0: acc / total, a: (acc + s.travel) / total, b: (acc + s.travel + s.hold) / total }; acc += s.travel + s.hold }
  }
  return { total, ranges }
}

export const TIMELINE = buildTimeline()
export const CHAPTERS = ['hero', 'star', 'web', 'mobile', 'backend', 'games', 'hardware', 'teaching', 'projects', 'comet', 'proto', 'dawn'].filter((id) => id !== 'projects' || HAS_PROJECTS)
// where the route map sends you for each stop
export const stopProgress = (id) => {
  const r = TIMELINE.ranges[id]
  if (id === 'hero') return 0
  if (id === 'dawn') return 1
  return r.a + (r.b - r.a) * 0.3
}

export function pickTier() {
  const coarse = window.matchMedia?.('(pointer: coarse)').matches
  const small = Math.min(window.innerWidth, window.innerHeight) < 640
  const cores = navigator.hardwareConcurrency || 4
  const mem = navigator.deviceMemory || 8
  if (cores <= 2 || mem <= 2) return 'low'
  if (coarse || small || cores <= 4 || mem <= 4) return 'mid'
  return 'high'
}

const CODE = `// universe.js
const me = new Star('Ebrahem Al-Diab')

const worlds = [
  'web', 'mobile', 'backend',
  'games', 'hardware', 'teaching',
]

for (const w of worlds) me.orbit(new Planet(w))

me.ignite()  // scroll to run`

export class Experience {
  constructor({ canvas, ui, tier = pickTier(), still = false, reducedMotion = false }) {
    this.canvas = canvas
    this.ui = ui
    this.tier = tier
    this.still = still
    this.reduced = reducedMotion
    this.p = 0
    this.targetP = 0
    this.time = 0
    this.dprCap = tier === 'high' ? 2 : tier === 'mid' ? 1.5 : 1
    this.dprScale = 1
    this.frameMs = 16
    this.disposed = false

    const renderer = (this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', alpha: false }))
    renderer.shadowMap.enabled = true
    renderer.shadowMap.type = THREE.PCFShadowMap
    renderer.shadowMap.autoUpdate = false // the room is static: shadows are redrawn only when the light changes
    renderer.toneMapping = THREE.ACESFilmicToneMapping
    renderer.toneMappingExposure = 1.0
    renderer.outputColorSpace = THREE.SRGBColorSpace

    this.portalRT = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, depthBuffer: true })
    this.space = createSpace({ tier })
    this.workshop = createWorkshop({ tier, portalTexture: this.portalRT.texture })
    this.initCodeScreen()

    const rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: tier === 'high' ? 4 : 0 })
    const composer = (this.composer = new EffectComposer(renderer, rt))
    this.renderPass = new RenderPass(this.workshop.scene, this.workshop.camera)
    composer.addPass(this.renderPass)
    if (tier !== 'low') {
      this.bloom = new UnrealBloomPass(new THREE.Vector2(4, 4), 0.5, 0.62, 0.92)
      composer.addPass(this.bloom)
    }
    composer.addPass(new OutputPass())
    this.finalPass = new ShaderPass({
      uniforms: { tDiffuse: { value: null }, uTime: { value: 0 }, uGrain: { value: 0.035 } },
      vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: /* glsl */ `precision highp float; uniform sampler2D tDiffuse; uniform float uTime, uGrain; varying vec2 vUv;
        float h(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
        void main(){
          vec2 q = vUv - 0.5; float r2 = dot(q, q);
          vec2 off = q * r2 * 0.010;
          vec3 c = vec3(texture2D(tDiffuse, vUv + off).r, texture2D(tDiffuse, vUv).g, texture2D(tDiffuse, vUv - off).b);
          c *= 1.0 - smoothstep(0.12, 0.62, r2) * 0.42;
          c += (h(gl_FragCoord.xy + fract(uTime) * 91.0) - 0.5) * uGrain;
          gl_FragColor = vec4(c, 1.0);
        }`,
    })
    composer.addPass(this.finalPass)

    this.tmp = { v: new THREE.Vector3(), v2: new THREE.Vector3(), right: new THREE.Vector3(), up: new THREE.Vector3(0, 1, 0), pos: new THREE.Vector3(), tgt: new THREE.Vector3() }
    this.onResize = this.onResize.bind(this)
    this.onScroll = this.onScroll.bind(this)
    this.loop = this.loop.bind(this)
    window.addEventListener('resize', this.onResize)
    window.addEventListener('scroll', this.onScroll, { passive: true })
    this.R = TIMELINE.ranges
    this.onResize()
    this.onScroll()
    this.p = this.targetP
    this.last = performance.now()
    if (!still) this.raf = requestAnimationFrame(this.loop)
  }

  // ---------- the code editor that lives on the monitor ----------
  initCodeScreen() {
    const c = (this.codeCanvas = document.createElement('canvas'))
    c.width = 1024; c.height = 640
    const tex = (this.codeTex = new THREE.CanvasTexture(c))
    tex.colorSpace = THREE.SRGBColorSpace
    tex.anisotropy = 8
    this.workshop.screenMat.uniforms.tCode.value = tex
    this.codeChars = -1
    this.codeFont = 'monospace'
    document.fonts?.load('500 26px "IBM Plex Mono"').then(() => { this.codeFont = '"IBM Plex Mono", monospace'; this.codeChars = -1 }).catch(() => {})
  }

  drawCode(t) {
    const total = CODE.length
    const cycle = total + 90
    const n = this.reduced ? total : Math.min(total, Math.floor(t * 26) % cycle)
    const blink = Math.floor(t * 2) % 2
    const key = n * 2 + blink
    if (key === this.codeChars) return
    this.codeChars = key
    const g = this.codeCanvas.getContext('2d')
    g.clearRect(0, 0, 1024, 640)
    g.fillStyle = 'rgba(9, 13, 28, 0.93)'; g.fillRect(0, 0, 1024, 640)
    g.fillStyle = 'rgba(239, 230, 210, 0.06)'; g.fillRect(0, 0, 1024, 54)
    ;['#f29c8a', '#ffb45e', '#9be8d8'].forEach((col, i) => { g.fillStyle = col; g.beginPath(); g.arc(34 + i * 28, 27, 7, 0, 7); g.fill() })
    g.font = `400 20px ${this.codeFont}`; g.fillStyle = 'rgba(239,230,210,0.55)'; g.textBaseline = 'middle'; g.fillText('universe.js', 130, 28)
    g.font = `500 27px ${this.codeFont}`
    const shown = CODE.slice(0, n)
    const lines = shown.split('\n')
    const colors = { kw: '#f29c8a', str: '#ffb45e', fn: '#9be8d8', com: '#6f7aa0', num: '#6f7aa0', txt: '#efe6d2' }
    const re = /(\/\/.*$)|('[^']*'?)|\b(const|new|for|of)\b|([A-Za-z_]\w*)(?=\()|(\s+|[^\s\w']+|\w+)/g
    const cw = g.measureText('M').width
    lines.forEach((line, i) => {
      const y = 100 + i * 42
      g.fillStyle = 'rgba(111,122,160,0.6)'; g.textAlign = 'right'; g.fillText(String(i + 1), 62, y); g.textAlign = 'left'
      let x = 90, m
      re.lastIndex = 0
      while ((m = re.exec(line))) {
        if (!m[0]) break
        g.fillStyle = m[1] ? colors.com : m[2] ? colors.str : m[3] ? colors.kw : m[4] ? colors.fn : colors.txt
        g.fillText(m[0], x, y); x += m[0].length * cw
      }
      if (i === lines.length - 1 && blink) { g.fillStyle = '#9be8d8'; g.fillRect(x + 2, y - 15, 13, 30) }
    })
    this.codeTex.needsUpdate = true
  }

  // ---------- layout-dependent camera keys ----------
  onResize() {
    const w = window.innerWidth, h = window.innerHeight
    this.w = w; this.h = h
    this.portrait = h > w * 1.05
    this.applySize()
    this.buildKeys()
    this.onScroll()
    if (this.still) return
  }

  applySize() {
    const { w, h } = this
    const budget = this.tier === 'high' ? 4.2e6 : this.tier === 'mid' ? 2.4e6 : 1.3e6 // most pixels we are willing to shade
    const fit = Math.sqrt(budget / (w * h))
    const dpr = Math.max(0.6, Math.min(window.devicePixelRatio || 1, this.dprCap, fit) * this.dprScale)
    this.dpr = dpr
    this.renderer.setPixelRatio(dpr)
    this.renderer.setSize(w, h, false)
    this.composer.setPixelRatio(dpr)
    this.composer.setSize(w, h)
    const ps = this.tier === 'high' ? 1 : 0.75
    this.portalRT.setSize(Math.round(w * dpr * ps), Math.round(h * dpr * ps))
    this.workshop.screenMat.uniforms.uRes.value.set(w * dpr, h * dpr)
    for (const cam of [this.space.camera, this.workshop.camera]) { cam.aspect = w / h }
    this.space.camera.fov = this.portrait ? 50 : 42
    this.workshop.camera.fov = this.portrait ? 56 : 38
    this.space.camera.updateProjectionMatrix(); this.workshop.camera.updateProjectionMatrix()
    this.space.setPixelScale(dpr * (h / 900))
    this.workshop.setPixelScale(dpr * (h / 900))
  }

  bodyPose(b, k, swing) {
    const P = b.pos
    const r = b.id === 'star' ? new THREE.Vector3(0.5, 0, -0.866) : new THREE.Vector3(P.x, 0, P.z).normalize()
    const t = new THREE.Vector3(-r.z, 0, r.x)
    const dir = new THREE.Vector3().addScaledVector(r, -0.3).addScaledVector(t, 0.9).add(new THREE.Vector3(0, 0.2, 0)).normalize()
    dir.applyAxisAngle(new THREE.Vector3(0, 1, 0), swing)
    const kk = k * (this.portrait ? 1.65 : 1)
    const pos = P.clone().addScaledVector(dir, b.radius * kk)
    const view = dir.clone().multiplyScalar(-1)
    const right = new THREE.Vector3().crossVectors(view, new THREE.Vector3(0, 1, 0)).normalize()
    const up = new THREE.Vector3().crossVectors(right, view).normalize()
    const target = P.clone()
    if (this.portrait) target.addScaledVector(up, -b.radius * 1.3)
    else target.addScaledVector(right, -b.side * b.radius * (b.id === 'star' ? 1.85 : 1.25))
    return { pos, target }
  }

  buildKeys() {
    const R = TIMELINE.ranges
    // space camera keys
    const keys = []
    const far = this.portrait ? 1.35 : 1
    keys.push({ p: R.enter.b, pos: new THREE.Vector3(-70 * far, 80 * far, 135 * far), target: new THREE.Vector3(0, -6, 0) })
    for (const id of CHAPTERS.slice(1, -1)) {
      const b = bodyById[id]
      const big = id === 'comet' || id === 'proto'
      const ka = id === 'star' ? 3.7 : big ? 6.2 : 5.4, kz = id === 'star' ? 3.1 : big ? 5.0 : 4.1
      const a = this.bodyPose(b, ka, -0.16)
      const z = this.bodyPose(b, kz, 0.16)
      keys.push({ p: R[id].a, ...a }, { p: R[id].b, ...z, hold: true })
    }
    keys.push({ p: R.leave.b, pos: new THREE.Vector3(232 * far, 104 * far, 160 * far), target: new THREE.Vector3(6, -14, 0) })
    this.spaceKeys = keys
    this.spaceCurve = new THREE.CatmullRomCurve3(keys.map((k) => k.pos), false, 'centripetal')
    this.targetCurve = new THREE.CatmullRomCurve3(keys.map((k) => k.target), false, 'centripetal')

    // workshop camera keys
    const cam = this.workshop.camera
    const tanV = Math.tan((cam.fov * Math.PI) / 360)
    const dCover = 0.9 * Math.min(SCREEN.h / 2 / tanV, SCREEN.w / 2 / (tanV * cam.aspect))
    const sc = SCREEN.center
    const atScreen = { pos: new THREE.Vector3(sc.x, sc.y, sc.z + dCover), target: sc.clone() }
    const mid = { pos: new THREE.Vector3(0.04, sc.y + 0.03, sc.z + Math.max(0.75, dCover * 1.6)), target: sc.clone() }
    const hero = this.portrait
      ? { pos: new THREE.Vector3(0.62, 1.5, 1.55), target: new THREE.Vector3(-0.02, 1.02, -0.8) }
      : { pos: new THREE.Vector3(0.92, 1.46, 1.18), target: new THREE.Vector3(-0.56, 0.9, -0.86) }
    const heroPush = { pos: hero.pos.clone().lerp(mid.pos, 0.12), target: hero.target.clone() }
    const note = this.workshop.notePosition
    const dawnA = this.portrait
      ? { pos: new THREE.Vector3(0.55, 1.55, 0.75), target: new THREE.Vector3(0.2, 1.0, -0.6) }
      : { pos: new THREE.Vector3(1.15, 1.42, 0.32), target: new THREE.Vector3(-0.72, 1.04, -0.62) }
    const dawnB = this.portrait
      ? { pos: new THREE.Vector3(note.x + 0.03, 1.56, note.z + 0.8), target: new THREE.Vector3(note.x, 0.76, note.z + 0.26) }
      : { pos: new THREE.Vector3(note.x + 0.2, 1.24, note.z + 0.46), target: new THREE.Vector3(note.x + 0.2, 0.76, note.z - 0.03) }
    this.deskKeys = { hero, heroPush, mid, atScreen, dawnA, dawnB }
    this.inCurve = new THREE.CatmullRomCurve3([heroPush.pos, mid.pos, atScreen.pos], false, 'centripetal')
    this.outCurve = new THREE.CatmullRomCurve3([atScreen.pos, mid.pos, dawnA.pos], false, 'centripetal')
  }

  onScroll() {
    const max = Math.max(1, document.documentElement.scrollHeight - window.innerHeight)
    this.targetP = clamp01(window.scrollY / max)
  }

  scrollToProgress(p, instant = false) {
    const max = document.documentElement.scrollHeight - window.innerHeight
    window.scrollTo({ top: p * max, behavior: instant || this.reduced ? 'auto' : 'smooth' })
  }

  setNote(lang, lines) { this.workshop.setNote(lang, lines) }

  // ---------- per-frame ----------
  spacePose(p, out) {
    const keys = this.spaceKeys
    const pc = Math.min(keys[keys.length - 1].p, Math.max(keys[0].p, p))
    let i = 0
    while (i < keys.length - 2 && pc > keys[i + 1].p) i++
    const k0 = keys[i], k1 = keys[i + 1]
    let t = (pc - k0.p) / (k1.p - k0.p)
    if (!k1.hold) t = lerp(t, ease(t), 0.85) // travelling: ease in and out; holding: steady drift
    const u = (i + t) / (keys.length - 1)
    this.spaceCurve.getPoint(u, out.pos)
    this.targetCurve.getPoint(u, out.tgt)
  }

  frame(dt) {
    const R = TIMELINE.ranges
    const p = this.p
    const t = this.time
    const { space, workshop, tmp } = this
    const inDesk = p < R.enter.b || p > R.exit.a
    const dawn = p > 0.5 ? 1 : 0

    // space camera (also what the monitor shows while we are at the desk)
    this.spacePose(p, tmp)
    const sc = space.camera
    const wob = this.reduced ? 0 : 1
    const d = tmp.pos.distanceTo(tmp.tgt)
    sc.position.copy(tmp.pos)
    sc.position.x += Math.sin(t * 0.21) * d * 0.006 * wob
    sc.position.y += Math.sin(t * 0.17 + 1.3) * d * 0.005 * wob
    sc.lookAt(tmp.tgt)
    sc.rotation.z += Math.sin(t * 0.13) * 0.006 * wob
    space.update(t, dt)

    if (inDesk) {
      const wc = workshop.camera
      const K = this.deskKeys
      let mix = 0, code = 1, fx = 1
      if (p <= R.hero.b) {
        const u = smooth(0, 1, p / R.hero.b)
        tmp.pos.lerpVectors(K.hero.pos, K.heroPush.pos, u); tmp.tgt.copy(K.hero.target)
      } else if (p < R.enter.b) {
        const u = (p - R.enter.a) / (R.enter.b - R.enter.a)
        const e = lerp(u, ease(u), 0.6)
        this.inCurve.getPoint(e, tmp.pos)
        tmp.tgt.lerpVectors(K.hero.target, K.atScreen.target, smooth(0, 0.55, u))
        mix = smooth(0.5, 1, u); code = 1 - smooth(0.05, 0.42, u); fx = 1 - smooth(0.1, 0.55, u)
      } else if (p < R.exit.b) {
        const u = (p - R.exit.a) / (R.exit.b - R.exit.a)
        const e = lerp(u, ease(u), 0.6)
        this.outCurve.getPoint(e, tmp.pos)
        tmp.tgt.lerpVectors(K.atScreen.target, K.dawnA.target, smooth(0.45, 1, u))
        mix = 1 - smooth(0, 0.5, u); code = 0; fx = smooth(0.45, 0.9, u)
      } else {
        const u = smooth(0, 1, (p - R.dawn.a) / (R.dawn.b - R.dawn.a))
        tmp.pos.lerpVectors(K.dawnA.pos, K.dawnB.pos, u); tmp.tgt.lerpVectors(K.dawnA.target, K.dawnB.target, u)
        code = 0
      }
      wc.position.copy(tmp.pos)
      const breathe = (1 - mix) * wob
      wc.position.x += Math.sin(t * 0.3) * 0.006 * breathe
      wc.position.y += Math.sin(t * 0.23 + 1) * 0.004 * breathe
      wc.lookAt(tmp.tgt)
      workshop.setDawn(dawn, fx)
      workshop.screenMat.uniforms.uMix.value = mix
      workshop.screenMat.uniforms.uCode.value = code
      if (code > 0.01) this.drawCode(t)
      workshop.update(t)
      // render the universe into the monitor, then the room
      this.renderer.setRenderTarget(this.portalRT)
      this.renderer.render(space.scene, sc)
      this.renderer.setRenderTarget(null)
      if (workshop.scene.userData.shadowsDirty) { workshop.scene.userData.shadowsDirty = false; this.renderer.shadowMap.needsUpdate = true }
      this.renderPass.scene = workshop.scene; this.renderPass.camera = wc
      if (this.bloom) { this.bloom.strength = 0.42; this.bloom.threshold = 0.95 }
    } else {
      this.renderPass.scene = space.scene; this.renderPass.camera = sc
      if (this.bloom) { this.bloom.strength = 0.42; this.bloom.threshold = 0.95 }
    }
    this.finalPass.uniforms.uTime.value = t
    this.composer.render(dt)
    this.updateUI(inDesk)
  }

  // ---------- HUD ----------
  project(v, cam, out) {
    out.copy(v).project(cam)
    return { x: (out.x * 0.5 + 0.5) * this.w, y: (-out.y * 0.5 + 0.5) * this.h, behind: out.z > 1 }
  }

  updateUI(inDesk) {
    const ui = this.ui
    if (!ui) return
    const R = TIMELINE.ranges
    const p = this.p
    let active = null, best = 0
    for (const id of CHAPTERS) {
      const el = ui.panels[id]
      if (!el) continue
      const r = R[id]
      let o
      if (id === 'hero') o = 1 - smooth(r.b * 0.55, r.b * 1.15, p)
      else if (id === 'dawn') o = smooth(r.a + (r.b - r.a) * 0.3, r.a + (r.b - r.a) * 0.72, p)
      else { const h = r.b - r.a; o = smooth(r.a - h * 0.16, r.a + h * 0.1, p) * (1 - smooth(r.b - h * 0.04, r.b + h * 0.12, p)) }
      const shift = id === 'hero' || id === 'dawn' ? 0 : ((r.a + r.b) / 2 - p) / (r.b - r.a) * 26
      el.style.opacity = o.toFixed(3)
      el.style.transform = `translate3d(0, ${shift.toFixed(1)}px, 0)`
      const vis = o > 0.02
      if (el._vis !== vis) { el._vis = vis; el.style.visibility = vis ? 'visible' : 'hidden'; el.style.pointerEvents = vis ? '' : 'none'; if (vis) el.removeAttribute('inert'); else el.setAttribute('inert', '') }
      if (o > best) { best = o; active = id }
    }
    // which stop are we nearest to (for the route map)
    let near = 'hero', nd = 9
    for (const id of CHAPTERS) { const dd = Math.abs(stopProgress(id) - p); if (dd < nd) { nd = dd; near = id } }
    if (near !== this.nearId) { this.nearId = near; ui.onStop?.(near) }
    if (ui.marker) {
      // marker position along the route: piecewise-linear between stops
      let i = 0
      while (i < CHAPTERS.length - 2 && p > stopProgress(CHAPTERS[i + 1])) i++
      const a = stopProgress(CHAPTERS[i]), b = stopProgress(CHAPTERS[i + 1])
      const f = (i + clamp01((p - a) / (b - a))) / (CHAPTERS.length - 1)
      ui.marker.style.setProperty('--f', f.toFixed(4))
    }
    // reticle around the current body
    const ret = ui.reticle
    if (ret) {
      const b = !inDesk && active && bodyById[active]
      if (b && best > 0.02) {
        const cam = this.space.camera
        const s = this.project(b.pos, cam, this.tmp.v)
        const dist = cam.position.distanceTo(b.pos)
        const rad = (b.radius / dist) * (this.h / 2) / Math.tan((cam.fov * Math.PI) / 360)
        const rr = rad * (active === 'proto' ? 1.0 : active === 'comet' ? 0.7 : 1.16) + 10
        ret.style.opacity = (best * 0.9).toFixed(3)
        ret.style.transform = `translate3d(${(s.x - rr).toFixed(1)}px, ${(s.y - rr).toFixed(1)}px, 0)`
        ret.style.width = ret.style.height = `${(rr * 2).toFixed(1)}px`
      } else ret.style.opacity = '0'
    }
    // labels that follow small bodies
    if (ui.labels) {
      const cam = this.space.camera
      const show = !inDesk && active === 'mobile' ? best : 0
      for (const key of Object.keys(ui.labels)) {
        const el = ui.labels[key], obj = this.space.tracked[key]
        if (!el || !obj) continue
        if (show < 0.02) { el.style.opacity = '0'; continue }
        obj.getWorldPosition(this.tmp.v2)
        const planet = bodyById.mobile
        const s = this.project(this.tmp.v2, cam, this.tmp.v)
        const ps = this.project(planet.pos, cam, this.tmp.v)
        const dPlanet = cam.position.distanceTo(planet.pos), dMoon = cam.position.distanceTo(this.tmp.v2)
        const prad = (planet.radius / dPlanet) * (this.h / 2) / Math.tan((cam.fov * Math.PI) / 360)
        const hidden = dMoon > dPlanet && Math.hypot(s.x - ps.x, s.y - ps.y) < prad
        el.style.opacity = hidden || s.behind ? '0' : show.toFixed(3)
        el.style.transform = `translate3d(${s.x.toFixed(1)}px, ${s.y.toFixed(1)}px, 0)`
      }
    }
    if (ui.root) ui.root.dataset.scene = inDesk ? (p > 0.5 ? 'dawn' : 'night') : 'space'
  }

  loop(now) {
    if (this.disposed) return
    this.raf = requestAnimationFrame(this.loop)
    if (document.hidden) { this.last = now; return }
    const dt = Math.min(0.1, Math.max(0, (now - this.last) / 1000))
    this.last = now
    this.time += dt
    const k = this.reduced ? 1 : 1 - Math.exp(-dt * 5.5)
    this.p += (this.targetP - this.p) * k
    if (Math.abs(this.targetP - this.p) < 0.00002) this.p = this.targetP
    this.frame(dt)
    this.adapt(dt)
  }

  // drop resolution (then bloom) if the device cannot keep up
  adapt(dt) {
    this.frameMs = this.frameMs * 0.95 + dt * 1000 * 0.05
    this.adaptClock = (this.adaptClock || 0) + dt
    if (this.adaptClock < 2.5 || this.time < 3) return
    this.adaptClock = 0
    if (this.frameMs > 30 && this.dprScale > 0.55) { this.dprScale *= 0.8; this.applySize() }
    else if (this.frameMs > 34 && this.bloom && this.bloom.enabled) { this.bloom.enabled = false }
    else if (this.frameMs < 14 && this.dprScale < 1) { this.dprScale = Math.min(1, this.dprScale * 1.15); this.applySize() }
  }

  // for testing: draw one exact frame
  renderAt(p, time) {
    this.p = this.targetP = p
    if (time != null) this.time = time
    this.frame(0.016)
  }

  dispose() {
    this.disposed = true
    cancelAnimationFrame(this.raf)
    window.removeEventListener('resize', this.onResize)
    window.removeEventListener('scroll', this.onScroll)
    this.renderer.dispose()
  }
}

export { BODIES }

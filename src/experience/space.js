// The space half of the journey: one star, six worlds, a comet and a world still forming.
// Everything is procedural (shaders + generated geometry) — no textures or models to download.
import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { NOISE, BODY_VERT, BODY_HEAD } from './glsl.js'
import { HAS_PROJECTS } from '../content.js'

const DEG = Math.PI / 180
const polar = (r, deg, y = 0) => new THREE.Vector3(Math.cos(deg * DEG) * r, y, Math.sin(deg * DEG) * r)

// Where each body sits. `side` is which half of the frame the body takes (the text takes the other).
export const BODIES = [
  { id: 'star', pos: new THREE.Vector3(0, 0, 0), radius: 7, side: 1 },
  { id: 'web', pos: polar(34, 25, 0), radius: 3.2, side: -1 },
  { id: 'mobile', pos: polar(54, 80, 2), radius: 2.7, side: 1 },
  { id: 'backend', pos: polar(76, 135, -2), radius: 3.6, side: -1 },
  { id: 'games', pos: polar(98, 190, 1.5), radius: 2.9, side: 1 },
  { id: 'hardware', pos: polar(120, 240, -1), radius: 3.4, side: -1 },
  { id: 'teaching', pos: polar(140, 292, 2), radius: 2.3, side: 1 },
  { id: 'projects', pos: polar(157, 322, -1.5), radius: 2.8, side: -1 },
  { id: 'comet', pos: polar(173, 350, 6), radius: 1.5, side: 1 },
  { id: 'proto', pos: polar(190, 22, 0), radius: 2.6, side: -1 },
].filter((b) => b.id !== 'projects' || HAS_PROJECTS)
export const bodyById = Object.fromEntries(BODIES.map((b) => [b.id, b]))

const lightDir = (pos) => pos.clone().multiplyScalar(-1).normalize()

function bodyMaterial(frag, pos, oct = 5, extra = {}) {
  return new THREE.ShaderMaterial({
    defines: { FBM_OCT: oct },
    uniforms: { uL: { value: lightDir(pos) }, uTime: { value: 0 }, ...extra },
    vertexShader: BODY_VERT,
    fragmentShader: BODY_HEAD + NOISE + frag,
  })
}

function atmosphere(radius, color, strength = 1, scale = 1.1) {
  const k = Math.sqrt(1 - 1 / (scale * scale))
  const mat = new THREE.ShaderMaterial({
    uniforms: { uL: { value: new THREE.Vector3(1, 0, 0) }, uColor: { value: new THREE.Color(color) }, uK: { value: k }, uS: { value: strength } },
    vertexShader: BODY_VERT,
    fragmentShader: /* glsl */ `
      precision highp float;
      varying vec3 vObj; varying vec3 vN; varying vec3 vW;
      uniform vec3 uL; uniform vec3 uColor; uniform float uK; uniform float uS;
      void main(){
        vec3 V = normalize(cameraPosition - vW);
        float d = -dot(normalize(vN), V);
        float g = smoothstep(0.0, uK, d);
        g = pow(max(g, 0.0), 2.6);
        float day = smoothstep(-0.55, 0.6, dot(normalize(vObj), uL));
        gl_FragColor = vec4(uColor * g * uS * (0.08 + day), 1.0);
      }`,
    side: THREE.BackSide,
    blending: THREE.AdditiveBlending,
    transparent: true,
    depthWrite: false,
  })
  return new THREE.Mesh(new THREE.SphereGeometry(radius * scale, 48, 32), mat)
}

// ---------- fragment shaders ----------

const LIGHTING = /* glsl */ `
  vec3 N = normalize(vN);
  vec3 V = normalize(cameraPosition - vW);
  vec3 p = vObj;
  float ndl = dot(N, uL);
  float day = smoothstep(-0.12, 0.5, ndl);
  float night = 1.0 - smoothstep(-0.25, 0.12, ndl);
  float fres = pow(clamp(1.0 - dot(N, V), 0.0, 1.0), 3.0);
`

const STAR_FRAG = /* glsl */ `
void main(){
  vec3 N = normalize(vN); vec3 V = normalize(cameraPosition - vW); vec3 p = vObj;
  float t = uTime * 0.035;
  float n1 = fbm(p * 2.2 + vec3(0.0, t, t * 0.6));
  float n2 = fbm(p * 9.0 - vec3(t * 1.4, 0.0, t));
  float n3 = 1.0 - abs(snoise(p * 22.0 + vec3(t * 2.0)));
  float cells = n1 * 0.45 + n2 * 0.4 + n3 * 0.22 - 0.1;
  float heat = smoothstep(-0.7, 0.8, cells);
  vec3 deep = vec3(0.80, 0.20, 0.03);
  vec3 mid = vec3(1.0, 0.52, 0.16);
  vec3 hot = vec3(1.0, 0.86, 0.60);
  vec3 col = mix(deep, mid, smoothstep(0.0, 0.55, heat));
  col = mix(col, hot, smoothstep(0.55, 1.0, heat));
  float mu = clamp(dot(N, V), 0.0, 1.0);
  col *= mix(0.55, 1.0, pow(mu, 0.45));
  col += vec3(1.0, 0.55, 0.2) * pow(1.0 - mu, 2.5) * 0.9;
  gl_FragColor = vec4(col * 1.05, 1.0);
}`

const WEB_FRAG = /* glsl */ `
void main(){
  ${LIGHTING}
  float land = fbm(p * 1.7 + 3.1);
  float mask = smoothstep(-0.02, 0.07, land);
  vec3 ocean = mix(vec3(0.006, 0.022, 0.07), vec3(0.012, 0.06, 0.13), fbm(p * 4.0) * 0.5 + 0.5);
  vec3 ground = mix(vec3(0.030, 0.060, 0.058), vec3(0.085, 0.095, 0.070), fbm(p * 6.0 + 9.0) * 0.5 + 0.5);
  vec3 albedo = mix(ocean, ground, mask);

  // city grid in longitude / latitude cells
  float lon = atan(p.z, p.x); float lat = asin(clamp(p.y, -1.0, 1.0));
  vec2 g = vec2(lon / (2.0 * PI) * 224.0, lat / PI * 112.0);
  vec2 cell = floor(g); vec2 f = fract(g);
  vec2 fw = fwidth(g) * 1.3 + 0.0001;
  float soft = clamp(1.0 - max(fw.x, fw.y) * 1.6, 0.0, 1.0);
  vec2 e = min(f, 1.0 - f);
  float street = max(1.0 - smoothstep(0.0, fw.x + 0.05, e.x), 1.0 - smoothstep(0.0, fw.y + 0.05, e.y));
  vec2 av = min(fract(g / 6.0), 1.0 - fract(g / 6.0)) * 6.0;
  float avenue = max(1.0 - smoothstep(0.0, fw.x + 0.09, av.x), 1.0 - smoothstep(0.0, fw.y + 0.09, av.y));
  float density = smoothstep(-0.15, 0.45, fbm(p * 3.2 + 20.0)) * mask;
  float h = hash21(cell);
  float lit = step(1.0 - density * 0.85, h);
  vec2 bq = abs(f - 0.5);
  float block = (1.0 - smoothstep(0.26, 0.36, max(bq.x, bq.y))) * lit;
  float polar = 1.0 - smoothstep(0.72, 0.95, abs(p.y));
  vec3 warm = mix(vec3(1.0, 0.72, 0.38), vec3(0.55, 0.92, 0.86), step(0.86, hash21(cell + 7.0)));
  float lights = (block * 1.5 + street * density * 0.55 + avenue * density * 0.9) * polar * soft;
  vec3 emissive = warm * lights * (night * 1.7 + 0.03);
  vec3 dayGrid = vec3(0.55, 0.75, 0.8) * (avenue * 0.055 + street * 0.015 + block * 0.02) * mask * polar * soft * day;

  vec3 R = reflect(-uL, N);
  float spec = pow(max(dot(R, V), 0.0), 90.0) * (1.0 - mask) * day * 0.12;
  vec3 rim = vec3(0.16, 0.36, 0.62) * fres * (day * 0.9 + 0.04);
  vec3 col = albedo * (day * 1.25 + 0.015) + emissive + dayGrid + spec + rim;
  gl_FragColor = vec4(col, 1.0);
}`

const MOBILE_FRAG = /* glsl */ `
void main(){
  ${LIGHTING}
  float w = fbm(p * 2.0 + vec3(0.0, uTime * 0.008, 0.0));
  float band = p.y * 5.2 + w * 1.25;
  float t1 = sin(band) * 0.5 + 0.5;
  float t2 = sin(band * 2.3 + 1.7) * 0.5 + 0.5;
  vec3 coral = vec3(0.92, 0.42, 0.34);
  vec3 peach = vec3(0.96, 0.70, 0.52);
  vec3 cream = vec3(0.98, 0.90, 0.78);
  vec3 mauve = vec3(0.50, 0.30, 0.46);
  vec3 albedo = mix(coral, peach, t1);
  albedo = mix(albedo, mauve, t2 * 0.55);
  albedo = mix(albedo, cream, smoothstep(0.25, 0.8, fbm(p * vec3(1.2, 7.0, 1.2))) * 0.45);
  // one slow storm
  vec3 sp = normalize(vec3(0.55, -0.28, 0.78));
  float storm = (1.0 - smoothstep(0.0, 0.24, distance(p, sp) + fbm(p * 5.0) * 0.05));
  albedo = mix(albedo, cream * 1.05, storm * 0.7);
  vec3 R = reflect(-uL, N);
  float spec = pow(max(dot(R, V), 0.0), 18.0) * day * 0.12;
  vec3 rim = vec3(1.0, 0.62, 0.50) * fres * (day * 0.8 + 0.03);
  gl_FragColor = vec4(albedo * 0.5 * (day * 1.15 + 0.012) + spec * 0.5 + rim * 0.6, 1.0);
}`

const BACKEND_FRAG = /* glsl */ `
void main(){
  ${LIGHTING}
  vec3 q = p * 2.1;
  float f1 = fbm(q + uTime * 0.012);
  vec3 warp = q + 1.4 * vec3(f1, fbm(q + 5.2), fbm(q + 9.1));
  float field = fbm(warp);
  float cur = abs(sin(field * 9.0 + uTime * 0.22));
  float line = pow(clamp(1.0 - cur, 0.0, 1.0), 10.0);
  float nodes = smoothstep(0.55, 0.7, snoise(p * 9.0)) * line;
  vec3 base = mix(vec3(0.035, 0.03, 0.12), vec3(0.16, 0.10, 0.36), field * 0.5 + 0.5);
  vec3 teal = vec3(0.40, 0.95, 0.85);
  vec3 violet = vec3(0.62, 0.45, 1.0);
  vec3 glow = mix(teal, violet, smoothstep(-0.3, 0.5, f1)) * line * (0.55 + night * 1.2) + teal * nodes * 2.0;
  vec3 rim = vec3(0.50, 0.42, 1.0) * fres * (day * 0.9 + 0.05);
  gl_FragColor = vec4(base * (day * 1.2 + 0.02) + glow + rim, 1.0);
}`

const HARDWARE_FRAG = /* glsl */ `
float edgeOn(vec2 c, float dir){ return step(0.46, hash21(c * 1.37 + dir * 17.3)); }
float seg(vec2 f, vec2 a, vec2 b, float w, float aa){
  vec2 pa = f - a, ba = b - a;
  float h = clamp(dot(pa, ba) / dot(ba, ba), 0.0, 1.0);
  return 1.0 - smoothstep(w, w + aa, length(pa - ba * h));
}
void main(){
  ${LIGHTING}
  float lon = atan(p.z, p.x); float lat = asin(clamp(p.y, -1.0, 1.0));
  vec2 g = vec2(lon / (2.0 * PI) * 64.0, lat / PI * 32.0);
  vec2 cell = floor(g); vec2 f = fract(g);
  float aa = max(fwidth(g.x), fwidth(g.y)) * 1.2 + 0.002;
  float soft = clamp(1.0 - aa * 2.2, 0.0, 1.0);
  float polar = 1.0 - smoothstep(0.7, 0.93, abs(p.y));
  float er = edgeOn(cell, 0.0), el = edgeOn(cell - vec2(1.0, 0.0), 0.0);
  float et = edgeOn(cell, 1.0), eb = edgeOn(cell - vec2(0.0, 1.0), 1.0);
  vec2 c = vec2(0.5);
  float tr = 0.0;
  tr = max(tr, er * seg(f, c, vec2(1.0, 0.5), 0.07, aa));
  tr = max(tr, el * seg(f, c, vec2(0.0, 0.5), 0.07, aa));
  tr = max(tr, et * seg(f, c, vec2(0.5, 1.0), 0.07, aa));
  tr = max(tr, eb * seg(f, c, vec2(0.5, 0.0), 0.07, aa));
  float cnt = er + el + et + eb;
  float pad = (1.0 - smoothstep(0.17, 0.17 + aa, length(f - c))) * step(cnt, 1.5) * step(0.5, cnt);
  float hole = 1.0 - smoothstep(0.06, 0.06 + aa, length(f - c));
  // chips: coarse cells
  vec2 g2 = g / vec2(4.0, 3.0); vec2 c2 = floor(g2); vec2 f2 = fract(g2);
  float isChip = step(0.78, hash21(c2 + 3.7));
  vec2 cq = abs(f2 - 0.5);
  float chip = isChip * (1.0 - smoothstep(0.30, 0.30 + aa, max(cq.x, cq.y * 0.9)));
  float legs = isChip * (1.0 - smoothstep(0.36, 0.36 + aa, max(cq.x, cq.y * 0.9))) * step(0.5, fract(g.x * 2.0)) * (1.0 - chip);
  tr *= (1.0 - chip) * polar * soft; pad *= (1.0 - chip) * polar * soft; chip *= polar; legs *= polar * soft;

  vec3 board = mix(vec3(0.02, 0.13, 0.10), vec3(0.04, 0.22, 0.16), fbm(p * 3.0) * 0.5 + 0.5);
  vec3 copper = vec3(0.92, 0.62, 0.30);
  vec3 albedo = board;
  albedo = mix(albedo, copper * 0.75, tr);
  albedo = mix(albedo, vec3(0.86, 0.84, 0.78), max(pad, legs));
  albedo = mix(albedo, vec3(0.03, 0.035, 0.04), max(chip, hole * pad));
  vec3 R = reflect(-uL, N);
  float metal = max(tr, max(pad, legs));
  float spec = pow(max(dot(R, V), 0.0), 26.0) * day * (0.08 + metal * 1.1);
  float led = step(0.94, hash21(cell + 11.0)) * pad;
  float blink = 0.5 + 0.5 * sin(uTime * (1.0 + hash21(cell) * 3.0) + hash21(cell + 2.0) * 6.28);
  vec3 ledCol = mix(vec3(0.3, 1.0, 0.7), vec3(1.0, 0.45, 0.25), step(0.5, hash21(cell + 5.0)));
  vec3 emissive = ledCol * led * blink * 2.2 + copper * tr * night * 0.10;
  vec3 rim = vec3(0.35, 0.85, 0.60) * fres * (day * 0.5 + 0.03);
  gl_FragColor = vec4(albedo * (day * 1.25 + 0.018) + copper * spec + emissive + rim, 1.0);
}`

const TEACH_FRAG = /* glsl */ `
void main(){
  ${LIGHTING}
  float w = fbm(p * 1.6);
  float ridges = 1.0 - abs(snoise(p * vec3(3.0, 9.0, 3.0) + w * 2.0));
  ridges = ridges * ridges;
  vec3 cream = vec3(0.93, 0.80, 0.58);
  vec3 terra = vec3(0.78, 0.36, 0.20);
  vec3 shade = vec3(0.32, 0.16, 0.16);
  float bands = sin(p.y * 7.0 + w * 3.0) * 0.5 + 0.5;
  vec3 albedo = mix(terra, cream, smoothstep(-0.35, 0.45, w) * 0.75 + bands * 0.25);
  albedo = mix(albedo, shade, (1.0 - ridges) * 0.5);
  float cap = smoothstep(0.80, 0.93, abs(p.y) + w * 0.06);
  albedo = mix(albedo, vec3(0.97, 0.95, 0.90), cap);
  vec3 rim = vec3(1.0, 0.78, 0.50) * fres * (day * 0.7 + 0.03);
  gl_FragColor = vec4(albedo * 0.55 * (day * 1.2 + 0.015) + rim * 0.6, 1.0);
}`

const PROJECTS_FRAG = /* glsl */ `
void main(){
  ${LIGHTING}
  float h = fbm(p * 1.9 + 4.0);
  float hv = h * 7.0;
  float aa = fwidth(hv) * 1.3 + 0.002;
  float line = 1.0 - smoothstep(0.035, 0.035 + aa, abs(fract(hv) - 0.5));
  float fade = clamp(1.0 - aa * 1.5, 0.0, 1.0);
  vec3 paper = mix(vec3(0.78, 0.71, 0.56), vec3(0.94, 0.89, 0.76), fbm(p * 5.0) * 0.5 + 0.5);
  float low = 1.0 - smoothstep(-0.45, 0.02, h);
  paper = mix(paper, vec3(0.50, 0.66, 0.78), low * 0.65);
  float high = smoothstep(0.32, 0.6, h);
  paper = mix(paper, vec3(0.90, 0.56, 0.44), high * 0.5);
  vec3 ink = vec3(0.07, 0.10, 0.26);
  vec3 albedo = mix(paper, ink, line * 0.8 * fade);
  vec3 rim = vec3(0.95, 0.86, 0.66) * fres * (day * 0.6 + 0.03);
  gl_FragColor = vec4(albedo * 0.52 * (day * 1.2 + 0.015) + rim * 0.5, 1.0);
}`

const PROTO_FRAG = /* glsl */ `
void main(){
  ${LIGHTING}
  float n = fbm(p * 2.6 + uTime * 0.01);
  float cracks = 1.0 - smoothstep(0.0, 0.11, abs(n));
  float pools = smoothstep(0.25, 0.6, fbm(p * 1.3 + 4.0));
  vec3 crust = mix(vec3(0.05, 0.04, 0.05), vec3(0.16, 0.11, 0.10), fbm(p * 7.0) * 0.5 + 0.5);
  vec3 lava = mix(vec3(1.0, 0.32, 0.06), vec3(1.0, 0.80, 0.42), cracks * pools);
  float pulse = 0.8 + 0.2 * sin(uTime * 0.7 + n * 8.0);
  vec3 col = crust * (day * 1.1 + 0.03) + lava * (cracks * 1.9 + pools * 0.55) * pulse;
  col += vec3(1.0, 0.45, 0.15) * fres * 0.6;
  gl_FragColor = vec4(col, 1.0);
}`

// ---------- small JS noise for the voxel world ----------
function hash3(x, y, z) {
  let h = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453
  return h - Math.floor(h)
}
function vnoise(x, y, z) {
  const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z)
  const xf = x - xi, yf = y - yi, zf = z - zi
  const s = (t) => t * t * (3 - 2 * t)
  const u = s(xf), v = s(yf), w = s(zf)
  const l = (a, b, t) => a + (b - a) * t
  return l(
    l(l(hash3(xi, yi, zi), hash3(xi + 1, yi, zi), u), l(hash3(xi, yi + 1, zi), hash3(xi + 1, yi + 1, zi), u), v),
    l(l(hash3(xi, yi, zi + 1), hash3(xi + 1, yi, zi + 1), u), l(hash3(xi, yi + 1, zi + 1), hash3(xi + 1, yi + 1, zi + 1), u), v),
    w,
  )
}
const fbmJS = (x, y, z) => vnoise(x, y, z) * 0.6 + vnoise(x * 2.1, y * 2.1, z * 2.1) * 0.28 + vnoise(x * 4.3, y * 4.3, z * 4.3) * 0.12

function buildVoxelPlanet(radius, low) {
  const N = low ? 10 : 14
  const cell = radius / N
  const sea = N * 0.885
  const height = (x, y, z) => {
    const l = Math.hypot(x, y, z) || 1
    const n = fbmJS((x / l) * 2.3 + 5, (y / l) * 2.3 + 1, (z / l) * 2.3 + 9)
    return N * (0.76 + n * 0.25)
  }
  const solid = (x, y, z) => {
    const l = Math.hypot(x, y, z)
    return l <= Math.max(height(x, y, z), sea)
  }
  const pal = {
    deep: new THREE.Color('#1f4f8f'), water: new THREE.Color('#2f7fc4'), sand: new THREE.Color('#e9d28a'),
    grass: new THREE.Color('#58b368'), forest: new THREE.Color('#2f8a57'), rock: new THREE.Color('#8b8f98'), snow: new THREE.Color('#f4f6f2'),
  }
  const items = []
  for (let x = -N; x <= N; x++) for (let y = -N; y <= N; y++) for (let z = -N; z <= N; z++) {
    if (!solid(x, y, z)) continue
    if (solid(x + 1, y, z) && solid(x - 1, y, z) && solid(x, y + 1, z) && solid(x, y - 1, z) && solid(x, y, z + 1) && solid(x, y, z - 1)) continue
    const l = Math.hypot(x, y, z)
    const h = height(x, y, z)
    let c
    if (h < sea) c = l < sea - 1.2 ? pal.deep : pal.water
    else {
      const e = (h - sea) / N
      const polar = Math.abs(y) / N
      if (polar > 0.82 || e > 0.075) c = pal.snow
      else if (e > 0.055) c = pal.rock
      else if (e < 0.014) c = pal.sand
      else c = hash3(x, y, z) > 0.45 ? pal.grass : pal.forest
    }
    items.push([x, y, z, c])
  }
  const geo = new THREE.BoxGeometry(cell * 0.985, cell * 0.985, cell * 0.985)
  // three flat tones per face, like pixel art, plus the planet-wide day/night falloff
  const mat = new THREE.ShaderMaterial({
    uniforms: { uL: { value: new THREE.Vector3(1, 0, 0) }, uCenter: { value: new THREE.Vector3() } },
    vertexShader: /* glsl */ `varying vec3 vC; varying vec3 vN; varying vec3 vW;
      void main(){
        vC = instanceColor;
        mat4 m = modelMatrix * instanceMatrix;
        vN = normalize(mat3(m) * normal);
        vec4 w = m * vec4(position, 1.0); vW = w.xyz;
        gl_Position = projectionMatrix * viewMatrix * w;
      }`,
    fragmentShader: /* glsl */ `precision highp float; varying vec3 vC; varying vec3 vN; varying vec3 vW; uniform vec3 uL; uniform vec3 uCenter;
      void main(){
        float d = dot(normalize(vN), uL);
        float tone = d > 0.45 ? 1.0 : (d > -0.1 ? 0.74 : 0.5);
        float globe = smoothstep(-0.3, 0.35, dot(normalize(vW - uCenter), uL));
        gl_FragColor = vec4(vC * tone * mix(0.07, 1.0, globe) * 0.62, 1.0);
      }`,
  })
  const mesh = new THREE.InstancedMesh(geo, mat, items.length)
  const m = new THREE.Matrix4()
  const col = new THREE.Color()
  items.forEach(([x, y, z, c], i) => {
    m.makeTranslation(x * cell, y * cell, z * cell)
    mesh.setMatrixAt(i, m)
    col.copy(c).offsetHSL(0, 0, (hash3(x + 3, y + 5, z + 7) - 0.5) * 0.05)
    mesh.setColorAt(i, col)
  })
  mesh.instanceMatrix.needsUpdate = true
  mesh.instanceColor.needsUpdate = true
  return { mesh, cell, N }
}

function gearGeometry(rRoot, rTip, rHole, teeth, depth) {
  const shape = new THREE.Shape()
  const step = (Math.PI * 2) / teeth
  for (let i = 0; i < teeth; i++) {
    const a = i * step
    const pts = [
      [rRoot, a], [rRoot, a + step * 0.22], [rTip, a + step * 0.34], [rTip, a + step * 0.66], [rRoot, a + step * 0.78],
    ]
    pts.forEach(([r, ang], j) => {
      const x = Math.cos(ang) * r, y = Math.sin(ang) * r
      if (i === 0 && j === 0) shape.moveTo(x, y)
      else shape.lineTo(x, y)
    })
  }
  shape.closePath()
  const hole = new THREE.Path()
  hole.absarc(0, 0, rHole, 0, Math.PI * 2, true)
  shape.holes.push(hole)
  const g = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: true, bevelThickness: depth * 0.18, bevelSize: depth * 0.18, bevelSegments: 2, curveSegments: 48 })
  g.translate(0, 0, -depth / 2)
  g.rotateX(Math.PI / 2)
  return g
}

const softPoint = /* glsl */ `
  vec2 c = gl_PointCoord - 0.5; float d = length(c);
  float a = (1.0 - smoothstep(0.0, 0.5, d));
`

// ---------- build ----------
export function createSpace({ tier }) {
  const low = tier === 'low'
  const oct = low ? 3 : 5
  const seg = low ? 48 : 96
  const scene = new THREE.Scene()
  const updaters = []
  const timeUniforms = []
  const tracked = {}
  const groups = {}

  scene.add(new THREE.HemisphereLight(0x8fa0d8, 0x2a2233, 0.4))
  const sun = new THREE.PointLight(0xffe2bd, 3.2, 0, 0)
  scene.add(sun)

  const sphere = (r) => new THREE.SphereGeometry(r, seg, seg / 2)
  const addBody = (id, frag, extra) => {
    const b = bodyById[id]
    const g = new THREE.Group()
    g.position.copy(b.pos)
    const mat = bodyMaterial(frag, b.pos, oct, extra)
    const mesh = new THREE.Mesh(sphere(b.radius), mat)
    g.add(mesh)
    scene.add(g)
    timeUniforms.push(mat.uniforms.uTime)
    groups[id] = g
    return { g, mesh, mat, b }
  }
  const addAtmo = (g, b, color, strength, scale) => {
    const a = atmosphere(b.radius, color, strength, scale)
    a.material.uniforms.uL.value.copy(lightDir(b.pos))
    g.add(a)
    return a
  }

  // ----- sky -----
  {
    const sky = new THREE.Mesh(
      new THREE.SphereGeometry(1800, 32, 16),
      new THREE.ShaderMaterial({
        defines: { FBM_OCT: low ? 3 : 5 },
        vertexShader: /* glsl */ `varying vec3 vDir; void main(){ vDir = normalize(position); vec4 mv = viewMatrix * vec4(mat3(modelMatrix) * position, 0.0); mv.w = 1.0; gl_Position = projectionMatrix * mv; gl_Position.z = gl_Position.w * 0.9999; }`,
        fragmentShader: /* glsl */ `
          precision highp float; varying vec3 vDir;
          ${NOISE}
          void main(){
            vec3 d = normalize(vDir);
            float n = fbm(d * 1.6 + 2.0);
            float n2 = fbm(d * 3.4 + vec3(n * 1.2, 0.0, 7.0));
            float bq = (d.y * 0.9 + d.x * 0.35 + n * 0.25) * 2.3; float band = exp(-bq * bq);
            vec3 ink = vec3(0.012, 0.018, 0.042);
            vec3 dusk = vec3(0.10, 0.15, 0.36);
            vec3 rose = vec3(0.50, 0.24, 0.26);
            vec3 col = ink;
            col += dusk * smoothstep(-0.1, 0.8, n2) * (0.10 + band * 0.42);
            col += rose * smoothstep(0.15, 0.9, n) * band * 0.22;
            // fine star dust
            vec3 g = d * 190.0; vec3 id = floor(g); vec3 f = fract(g) - 0.5;
            float h = hash31(id);
            float star = (1.0 - smoothstep(0.0, 0.16, length(f))) * step(0.992, h);
            col += vec3(0.9, 0.92, 1.0) * star * (0.35 + band * 0.6);
            gl_FragColor = vec4(col, 1.0);
          }`,
        side: THREE.BackSide, depthWrite: false, depthTest: false,
      }),
    )
    sky.renderOrder = -10
    sky.frustumCulled = false
    scene.add(sky)
  }

  // ----- bright stars -----
  {
    const n = low ? 1400 : 3200
    const pos = new Float32Array(n * 3), col = new Float32Array(n * 3), siz = new Float32Array(n), ph = new Float32Array(n)
    const c = new THREE.Color()
    for (let i = 0; i < n; i++) {
      const u = Math.random() * 2 - 1, t = Math.random() * Math.PI * 2, r = 700 + Math.random() * 500
      const s = Math.sqrt(1 - u * u)
      pos.set([Math.cos(t) * s * r, u * r, Math.sin(t) * s * r], i * 3)
      const k = Math.random()
      c.setHSL(k < 0.6 ? 0.6 : k < 0.85 ? 0.09 : 0.98, 0.5, 0.78 + Math.random() * 0.2)
      col.set([c.r, c.g, c.b], i * 3)
      siz[i] = 0.8 + Math.pow(Math.random(), 6) * 3.6
      ph[i] = Math.random() * 6.28
    }
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3))
    g.setAttribute('color', new THREE.BufferAttribute(col, 3))
    g.setAttribute('aSize', new THREE.BufferAttribute(siz, 1))
    g.setAttribute('aPhase', new THREE.BufferAttribute(ph, 1))
    const mat = new THREE.ShaderMaterial({
      uniforms: { uTime: { value: 0 }, uPx: { value: 1 } },
      vertexShader: /* glsl */ `attribute float aSize; attribute float aPhase; attribute vec3 color; uniform float uTime; uniform float uPx; varying vec3 vC; varying float vT;
        void main(){ vC = color; vT = 0.75 + 0.25 * sin(uTime * (0.6 + fract(aPhase) * 1.4) + aPhase);
          vec4 mv = viewMatrix * vec4(position, 0.0); mv.w = 1.0; gl_Position = projectionMatrix * mv; gl_Position.z = gl_Position.w * 0.9998;
          gl_PointSize = aSize * uPx * 1.6; }`,
      fragmentShader: /* glsl */ `precision highp float; varying vec3 vC; varying float vT; void main(){ ${softPoint} gl_FragColor = vec4(vC * a * a * vT * 1.5, 1.0); }`,
      blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, depthTest: false,
    })
    const pts = new THREE.Points(g, mat)
    pts.frustumCulled = false
    pts.renderOrder = -9
    scene.add(pts)
    timeUniforms.push(mat.uniforms.uTime)
    scene.userData.starPx = mat.uniforms.uPx
  }

  // ----- orbit lines -----
  {
    const mat = new THREE.LineBasicMaterial({ color: 0x9be8d8, transparent: true, opacity: 0.065, depthWrite: false })
    BODIES.slice(1).forEach((b) => {
      const r = Math.hypot(b.pos.x, b.pos.z)
      const pts = []
      for (let i = 0; i <= 256; i++) { const a = (i / 256) * Math.PI * 2; pts.push(new THREE.Vector3(Math.cos(a) * r, 0, Math.sin(a) * r)) }
      scene.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), mat))
    })
    scene.userData.orbitMat = mat
  }

  // ----- the star -----
  {
    const { g, b } = addBody('star', STAR_FRAG)
    const corona = new THREE.Mesh(
      new THREE.PlaneGeometry(b.radius * 9, b.radius * 9),
      new THREE.ShaderMaterial({
        defines: { FBM_OCT: 3 },
        uniforms: { uTime: { value: 0 } },
        vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
        fragmentShader: /* glsl */ `precision highp float; varying vec2 vUv; uniform float uTime;
          ${NOISE}
          void main(){
            vec2 q = (vUv - 0.5) * 2.0; float r = length(q) * 4.5; // r = 1 at the star's edge
            float ang = atan(q.y, q.x);
            float rays = fbm(vec3(cos(ang) * 2.2, sin(ang) * 2.2, uTime * 0.05 + r * 0.25)) * 0.5 + 0.5;
            float glow = exp(-max(r - 0.95, 0.0) * 3.4) * 0.42 + exp(-max(r - 0.95, 0.0) * 1.1) * 0.06 * (0.5 + rays);
            glow *= (1.0 - smoothstep(2.6, 4.5, r));
            gl_FragColor = vec4(vec3(1.0, 0.62, 0.30) * glow, 1.0);
          }`,
        blending: THREE.AdditiveBlending, transparent: true, depthWrite: false,
      }),
    )
    g.add(corona)
    timeUniforms.push(corona.material.uniforms.uTime)
    updaters.push((t, dt, cam) => { corona.quaternion.copy(cam.quaternion); g.children[0].rotation.y = t * 0.012 })
  }

  // ----- web: a city seen from orbit -----
  {
    const { g, mesh, b } = addBody('web', WEB_FRAG)
    addAtmo(g, b, 0x3f86e6, 0.55)
    mesh.rotation.z = 0.25
    updaters.push((t) => { mesh.rotation.y = t * 0.02 + 1.2 })
  }

  // ----- mobile: two moons -----
  {
    const { g, mesh, b } = addBody('mobile', MOBILE_FRAG)
    addAtmo(g, b, 0xff9c84, 0.8)
    mesh.rotation.z = -0.2
    const mk = (color, r) => new THREE.Mesh(new THREE.IcosahedronGeometry(r, 1), new THREE.MeshStandardMaterial({ color, roughness: 0.85, flatShading: true }))
    const m1 = mk(0x9b7bf2, 0.42), m2 = mk(0x58b7ee, 0.32)
    g.add(m1, m2)
    tracked.kotlin = m1; tracked.dart = m2
    updaters.push((t) => {
      mesh.rotation.y = t * 0.03
      const a1 = t * 0.16 + 0.6, a2 = -t * 0.11 + 2.6
      m1.position.set(Math.cos(a1) * b.radius * 1.9, Math.sin(a1 * 0.7) * 0.7, Math.sin(a1) * b.radius * 1.9)
      m2.position.set(Math.cos(a2) * b.radius * 2.5, Math.cos(a2) * 1.1, Math.sin(a2) * b.radius * 2.5)
      m1.rotation.y = t * 0.3; m2.rotation.x = t * 0.25
    })
  }

  // ----- backend: satellites and threads of light -----
  {
    const { g, mesh, b } = addBody('backend', BACKEND_FRAG)
    addAtmo(g, b, 0x7d6bff, 1.0)
    const tilt = new THREE.Group()
    tilt.rotation.set(0.42, 0, 0.22)
    g.add(tilt)
    // two thin dust rings
    const ringPts = (rIn, rOut, n) => {
      const p = new Float32Array(n * 3)
      for (let i = 0; i < n; i++) { const a = Math.random() * 6.283, r = rIn + Math.random() * (rOut - rIn); p.set([Math.cos(a) * r, (Math.random() - 0.5) * 0.05, Math.sin(a) * r], i * 3) }
      const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(p, 3)); return geo
    }
    const dustMat = new THREE.PointsMaterial({ color: 0x9be8d8, size: 0.035, transparent: true, opacity: 0.55, depthWrite: false, blending: THREE.AdditiveBlending })
    const r1 = new THREE.Points(ringPts(b.radius * 1.45, b.radius * 1.62, low ? 1500 : 4000), dustMat)
    const r2 = new THREE.Points(ringPts(b.radius * 1.75, b.radius * 1.80, low ? 600 : 1500), dustMat)
    tilt.add(r1, r2)
    // satellites
    const body = new THREE.BoxGeometry(0.16, 0.16, 0.24)
    const panelL = new THREE.BoxGeometry(0.34, 0.012, 0.16); panelL.translate(-0.27, 0, 0)
    const panelR = new THREE.BoxGeometry(0.34, 0.012, 0.16); panelR.translate(0.27, 0, 0)
    const paint = (geo, hex) => { const c = new THREE.Color(hex); const n = geo.attributes.position.count; const a = new Float32Array(n * 3); for (let i = 0; i < n; i++) a.set([c.r, c.g, c.b], i * 3); geo.setAttribute('color', new THREE.BufferAttribute(a, 3)); return geo }
    const satGeo = mergeGeometries([paint(body, 0xd9dde8), paint(panelL, 0x2b3f8f), paint(panelR, 0x2b3f8f)])
    const SAT = 9
    const sats = new THREE.InstancedMesh(satGeo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, metalness: 0.2 }), SAT)
    const satR = b.radius * 2.05
    tilt.add(sats)
    const threadGeo = new THREE.BufferGeometry()
    const threadPos = new Float32Array((SAT + 1) * 3)
    threadGeo.setAttribute('position', new THREE.BufferAttribute(threadPos, 3))
    const thread = new THREE.Line(threadGeo, new THREE.LineBasicMaterial({ color: 0x66f2d9, transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending, depthWrite: false }))
    thread.frustumCulled = false
    tilt.add(thread)
    const PUL = 14
    const pulseGeo = new THREE.BufferGeometry()
    const pulsePos = new Float32Array(PUL * 3)
    pulseGeo.setAttribute('position', new THREE.BufferAttribute(pulsePos, 3))
    const pulses = new THREE.Points(pulseGeo, new THREE.PointsMaterial({ color: 0xbffff2, size: 0.11, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }))
    pulses.frustumCulled = false
    tilt.add(pulses)
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), s1 = new THREE.Vector3(1, 1, 1), v = new THREE.Vector3()
    const satPos = Array.from({ length: SAT }, () => new THREE.Vector3())
    updaters.push((t) => {
      mesh.rotation.y = t * 0.018
      r1.rotation.y = t * 0.03; r2.rotation.y = -t * 0.02
      for (let i = 0; i < SAT; i++) {
        const a = (i / SAT) * Math.PI * 2 + t * 0.05
        const wob = Math.sin(i * 2.4 + t * 0.2) * 0.25
        satPos[i].set(Math.cos(a) * satR, wob, Math.sin(a) * satR)
        e.set(0, -a, Math.sin(t * 0.3 + i) * 0.3); q.setFromEuler(e)
        m4.compose(satPos[i], q, s1); sats.setMatrixAt(i, m4)
        threadPos.set([satPos[i].x, satPos[i].y, satPos[i].z], i * 3)
      }
      threadPos.set([satPos[0].x, satPos[0].y, satPos[0].z], SAT * 3)
      sats.instanceMatrix.needsUpdate = true
      threadGeo.attributes.position.needsUpdate = true
      for (let i = 0; i < PUL; i++) {
        const u = (((i / PUL) * SAT + t * (0.35 + (i % 3) * 0.12)) % SAT + SAT) % SAT
        const k = Math.min(SAT - 1, Math.floor(u)), f = u - k
        v.lerpVectors(satPos[k], satPos[(k + 1) % SAT], f)
        pulsePos.set([v.x, v.y, v.z], i * 3)
      }
      pulseGeo.attributes.position.needsUpdate = true
    })
  }

  // ----- games: a world made of blocks -----
  {
    const b = bodyById.games
    const g = new THREE.Group(); g.position.copy(b.pos); scene.add(g); groups.games = g
    const spin = new THREE.Group(); spin.rotation.z = 0.3; g.add(spin)
    const { mesh, cell } = buildVoxelPlanet(b.radius, low)
    mesh.material.uniforms.uL.value.copy(lightDir(b.pos)); mesh.material.uniforms.uCenter.value.copy(b.pos)
    spin.add(mesh)
    // a snake of bright blocks walking the equator
    const SN = 7
    const snake = new THREE.InstancedMesh(new THREE.BoxGeometry(cell, cell, cell), new THREE.MeshBasicMaterial({ color: 0xffd35e }), SN + 1)
    spin.add(snake)
    const m4 = new THREE.Matrix4()
    const food = new THREE.Color(0xff5a5a), bodyC = new THREE.Color(0xffd35e)
    for (let i = 0; i < SN; i++) snake.setColorAt(i, bodyC)
    snake.setColorAt(SN, food)
    const ringR = b.radius * 1.13
    const steps = 64
    const snap = (x) => Math.round(x / cell) * cell
    updaters.push((t) => {
      spin.rotation.y = t * 0.05
      const head = Math.floor(t * 4)
      for (let i = 0; i < SN; i++) {
        const a = ((head - i) / steps) * Math.PI * 2
        m4.makeTranslation(snap(Math.cos(a) * ringR), snap(Math.sin(a * 2) * 0.35), snap(Math.sin(a) * ringR))
        snake.setMatrixAt(i, m4)
      }
      const fa = ((Math.floor(head / 16) * 16 + 16) / steps) * Math.PI * 2
      m4.makeTranslation(snap(Math.cos(fa) * ringR), snap(Math.sin(fa * 2) * 0.35), snap(Math.sin(fa) * ringR))
      snake.setMatrixAt(SN, m4)
      snake.instanceMatrix.needsUpdate = true
    })
  }

  // ----- hardware: a circuit board with a gear ring -----
  {
    const { g, mesh, b } = addBody('hardware', HARDWARE_FRAG)
    addAtmo(g, b, 0x58d6a0, 0.28, 1.08)
    const tilt = new THREE.Group(); tilt.rotation.set(-1.0, 0, 0.42); g.add(tilt)
    const metal = new THREE.MeshStandardMaterial({ color: 0xd08a4e, roughness: 0.55, metalness: 0.15, flatShading: true })
    const metal2 = new THREE.MeshStandardMaterial({ color: 0xb9c0c8, roughness: 0.5, metalness: 0.15, flatShading: true })
    const teeth = 60
    const big = new THREE.Mesh(gearGeometry(b.radius * 1.5, b.radius * 1.585, b.radius * 1.4, teeth, 0.12), metal)
    tilt.add(big)
    const smallTeeth = 16
    const sr = (b.radius * 1.5425 * smallTeeth) / teeth
    const small = new THREE.Mesh(gearGeometry(sr - 0.0425 * b.radius, sr + 0.0425 * b.radius, sr * 0.4, smallTeeth, 0.12), metal2)
    const arm = new THREE.Group(); arm.rotation.y = 2.5; tilt.add(arm)
    small.position.set(b.radius * 1.5425 + sr, 0, 0)
    arm.add(small)
    tracked.gear = small
    updaters.push((t) => {
      mesh.rotation.y = t * 0.02
      big.rotation.y = t * 0.06
      small.rotation.y = -(t * 0.06 - 2.5) * (teeth / smallTeeth) + Math.PI / smallTeeth
    })
  }

  // ----- teaching: a lighthouse world with a ring of blocks -----
  {
    const { g, mesh, b } = addBody('teaching', TEACH_FRAG)
    addAtmo(g, b, 0xffc98a, 0.7)
    const tilt = new THREE.Group(); tilt.rotation.set(0.3, 0, -0.25); g.add(tilt)
    const colors = [0xf29c8a, 0x9be8d8, 0xffd35e, 0x8fa8ff, 0xf4f1e6]
    const blockGeo = new THREE.BoxGeometry(0.2, 0.2, 0.2)
    const blocks = new THREE.InstancedMesh(blockGeo, new THREE.MeshStandardMaterial({ roughness: 0.7 }), 26)
    const c = new THREE.Color()
    for (let i = 0; i < 26; i++) blocks.setColorAt(i, c.setHex(colors[i % colors.length]))
    tilt.add(blocks)
    // the lighthouse
    const tower = new THREE.Group()
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.11, 0.5, 10), new THREE.MeshStandardMaterial({ color: 0xf4f1e6, roughness: 0.8 }))
    shaft.position.y = 0.25
    const lampM = new THREE.Mesh(new THREE.SphereGeometry(0.075, 12, 8), new THREE.MeshBasicMaterial({ color: new THREE.Color(1, 0.8, 0.45).multiplyScalar(4) }))
    lampM.position.y = 0.56
    const beamMat = new THREE.ShaderMaterial({
      vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: `precision highp float; varying vec2 vUv; void main(){ float a = clamp(vUv.y, 0.0, 1.0); a = a * a * a; gl_FragColor = vec4(vec3(1.0, 0.82, 0.5) * a * 0.16, 1.0); }`,
      blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, side: THREE.DoubleSide,
    })
    const beamGeo = new THREE.ConeGeometry(0.36, 2.4, 24, 1, true); beamGeo.translate(0, -1.2, 0); beamGeo.rotateZ(-Math.PI / 2)
    const beam = new THREE.Mesh(beamGeo, beamMat); beam.position.y = 0.56
    const beam2 = beam.clone(); beam2.rotation.y = Math.PI
    const head = new THREE.Group(); head.add(beam, beam2)
    tower.add(shaft, lampM, head)
    const dir = new THREE.Vector3(0.35, 0.72, 0.6).normalize()
    tower.position.copy(dir).multiplyScalar(b.radius * 0.99)
    tower.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir)
    mesh.add(tower)
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), p = new THREE.Vector3(), s1 = new THREE.Vector3(1, 1, 1)
    updaters.push((t) => {
      mesh.rotation.y = t * 0.025 + 0.4
      head.rotation.y = t * 0.6
      for (let i = 0; i < 26; i++) {
        const a = (i / 26) * Math.PI * 2 + t * 0.07
        p.set(Math.cos(a) * b.radius * 1.75, Math.sin(i * 1.7 + t * 0.4) * 0.07, Math.sin(a) * b.radius * 1.75)
        e.set(t * 0.2 + i, t * 0.15 + i * 2, 0); q.setFromEuler(e)
        m4.compose(p, q, s1); blocks.setMatrixAt(i, m4)
      }
      blocks.instanceMatrix.needsUpdate = true
    })
  }

  // ----- projects: a hand-drawn map of a world, with its sheets in orbit -----
  if (HAS_PROJECTS) {
    const { g, mesh, b } = addBody('projects', PROJECTS_FRAG)
    addAtmo(g, b, 0xf0dcae, 0.45, 1.08)
    const tilt = new THREE.Group(); tilt.rotation.set(0.5, 0, 0.28); g.add(tilt)
    const c = document.createElement('canvas'); c.width = 128; c.height = 164
    const x = c.getContext('2d')
    x.fillStyle = '#f6efdc'; x.fillRect(0, 0, 128, 164)
    x.fillStyle = '#26315f'; x.fillRect(14, 18, 62, 9)
    x.fillStyle = 'rgba(38,49,95,0.45)'
    for (let i = 0; i < 6; i++) x.fillRect(14, 44 + i * 17, 100 - ((i * 37) % 44), 4)
    x.fillStyle = '#c24a35'; x.fillRect(14, 148, 30, 5)
    const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace
    const SH = 16
    const sheets = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.66, 0.85), new THREE.MeshStandardMaterial({ map: tex, side: THREE.DoubleSide, roughness: 0.95, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 0.1 }), SH)
    tilt.add(sheets)
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), p = new THREE.Vector3(), s1 = new THREE.Vector3(1, 1, 1)
    updaters.push((t) => {
      mesh.rotation.y = t * 0.022 + 2.0
      for (let i = 0; i < SH; i++) {
        const a = (i / SH) * Math.PI * 2 + t * 0.06
        const r = b.radius * (1.7 + ((i * 7) % 5) * 0.06)
        p.set(Math.cos(a) * r, Math.sin(i * 2.1 + t * 0.3) * 0.22, Math.sin(a) * r)
        e.set(0.5 + Math.sin(t * 0.25 + i) * 0.5, -a + t * 0.12 + i, Math.sin(t * 0.2 + i * 1.7) * 0.4); q.setFromEuler(e)
        m4.compose(p, q, s1); sheets.setMatrixAt(i, m4)
      }
      sheets.instanceMatrix.needsUpdate = true
    })
  }

  // ----- comet: certificates passing through -----
  {
    const b = bodyById.comet
    const g = new THREE.Group(); g.position.copy(b.pos); scene.add(g); groups.comet = g
    const nucleus = new THREE.Mesh(new THREE.IcosahedronGeometry(0.34, 1), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.75, 1.0, 0.98).multiplyScalar(1.5) }))
    g.add(nucleus)
    const away = b.pos.clone().normalize()
    const side = new THREE.Vector3(-away.z, 0.25, away.x).normalize()
    const mkTail = (n, len, spread, curve, color, size) => {
      const seeds = new Float32Array(n * 3)
      for (let i = 0; i < n * 3; i++) seeds[i] = Math.random()
      const geo = new THREE.BufferGeometry()
      geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3))
      geo.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 3))
      const mat = new THREE.ShaderMaterial({
        uniforms: { uTime: { value: 0 }, uDir: { value: away }, uSide: { value: side }, uLen: { value: len }, uSpread: { value: spread }, uCurve: { value: curve }, uColor: { value: new THREE.Color(color) }, uSize: { value: size }, uPx: scene.userData.starPx },
        vertexShader: /* glsl */ `attribute vec3 aSeed; uniform float uTime, uLen, uSpread, uCurve, uSize, uPx; uniform vec3 uDir, uSide; varying float vA;
          void main(){
            float t = fract(aSeed.x + uTime * (0.03 + aSeed.y * 0.05));
            vec3 up = normalize(cross(uDir, uSide));
            float ang = aSeed.z * 6.2831; float rr = sqrt(aSeed.y) * uSpread * (0.15 + t);
            vec3 pos = uDir * t * uLen + (uSide * cos(ang) + up * sin(ang)) * rr + uSide * t * t * uCurve;
            vA = pow(clamp(1.0 - t, 0.0, 1.0), 1.6);
            vec4 mv = modelViewMatrix * vec4(pos, 1.0);
            gl_Position = projectionMatrix * mv;
            gl_PointSize = uSize * uPx * (0.4 + (1.0 - t)) * 60.0 / max(-mv.z, 1.0);
          }`,
        fragmentShader: /* glsl */ `precision highp float; uniform vec3 uColor; varying float vA; void main(){ ${softPoint} gl_FragColor = vec4(uColor * a * vA * 0.6, 1.0); }`,
        blending: THREE.AdditiveBlending, transparent: true, depthWrite: false,
      })
      const pts = new THREE.Points(geo, mat); pts.frustumCulled = false
      timeUniforms.push(mat.uniforms.uTime)
      return pts
    }
    g.add(mkTail(low ? 1500 : 5000, 16, 1.3, 5.5, 0xffc79a, 0.8))
    g.add(mkTail(low ? 800 : 2600, 22, 0.3, 0, 0x8fd8ff, 0.65))
    const coma = new THREE.Mesh(new THREE.PlaneGeometry(4.2, 4.2), new THREE.ShaderMaterial({
      vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: `precision highp float; varying vec2 vUv; void main(){ float r = length(vUv - 0.5) * 2.0; float g = exp(-r * 7.0) * 0.9 + exp(-r * 3.0) * 0.10; g *= (1.0 - smoothstep(0.6, 1.0, r)); gl_FragColor = vec4(vec3(0.6, 0.95, 1.0) * g, 1.0); }`,
      blending: THREE.AdditiveBlending, transparent: true, depthWrite: false,
    }))
    g.add(coma)
    updaters.push((t, dt, cam) => { coma.quaternion.copy(cam.quaternion); nucleus.rotation.y = t * 0.4 })
  }

  // ----- proto: a world still forming -----
  {
    const b = bodyById.proto
    const g = new THREE.Group(); g.position.copy(b.pos); scene.add(g); groups.proto = g
    const coreR = 1.25
    const mat = bodyMaterial(PROTO_FRAG, b.pos, oct)
    const core = new THREE.Mesh(sphere(coreR), mat)
    g.add(core); timeUniforms.push(mat.uniforms.uTime)
    const tilt = new THREE.Group(); tilt.rotation.set(0.5, 0, -0.18); g.add(tilt)
    const n = low ? 2500 : 7000
    const a0 = new Float32Array(n * 4)
    for (let i = 0; i < n; i++) {
      const r = coreR * 1.5 + Math.pow(Math.random(), 1.6) * 6.5
      a0.set([r, Math.random() * 6.283, (Math.random() - 0.5) * (0.08 + r * 0.035), Math.random()], i * 4)
    }
    const geo = new THREE.BufferGeometry()
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3))
    geo.setAttribute('aOrb', new THREE.BufferAttribute(a0, 4))
    const dmat = new THREE.ShaderMaterial({
      uniforms: { uTime: { value: 0 }, uPx: scene.userData.starPx },
      vertexShader: /* glsl */ `attribute vec4 aOrb; uniform float uTime, uPx; varying vec3 vC;
        void main(){
          float r = aOrb.x; float a = aOrb.y + uTime * 0.9 / pow(r, 1.5);
          float clump = 0.5 + 0.5 * sin(a * 3.0 + r * 1.3);
          vec3 pos = vec3(cos(a) * r, aOrb.z, sin(a) * r);
          vC = mix(vec3(1.0, 0.62, 0.28), vec3(0.62, 0.72, 1.0), smoothstep(2.0, 7.5, r)) * (0.35 + clump * 0.65) * (0.5 + aOrb.w);
          vec4 mv = modelViewMatrix * vec4(pos, 1.0); gl_Position = projectionMatrix * mv;
          gl_PointSize = uPx * (0.5 + aOrb.w * 1.3) * 34.0 / max(-mv.z, 1.0);
        }`,
      fragmentShader: /* glsl */ `precision highp float; varying vec3 vC; void main(){ ${softPoint} gl_FragColor = vec4(vC * a * 0.8, 1.0); }`,
      blending: THREE.AdditiveBlending, transparent: true, depthWrite: false,
    })
    const disc = new THREE.Points(geo, dmat); disc.frustumCulled = false
    tilt.add(disc); timeUniforms.push(dmat.uniforms.uTime)
    updaters.push((t) => { core.rotation.y = t * 0.04 })
  }

  const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 4000)

  // ----- dust that streaks past while the camera travels, so speed can be felt -----
  {
    const N = low ? 160 : 420, S = 90
    const seeds = new Float32Array(N * 3)
    for (let i = 0; i < N * 3; i++) seeds[i] = Math.random() * S
    const pos = new Float32Array(N * 6), col = new Float32Array(N * 6)
    const geo = new THREE.BufferGeometry()
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3))
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3))
    const mat = new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false })
    const lines = new THREE.LineSegments(geo, mat)
    lines.frustumCulled = false
    scene.add(lines)
    const prev = new THREE.Vector3(), vel = new THREE.Vector3()
    let primed = false, shown = 0
    const wrap = (v) => ((v % S) + S) % S - S / 2
    updaters.push((t, dt, cam) => {
      if (!primed || dt <= 0) { prev.copy(cam.position); primed = true; lines.visible = false; return }
      vel.subVectors(cam.position, prev).divideScalar(dt); prev.copy(cam.position)
      const speed = vel.length()
      const want = speed > 900 ? 0 : Math.min(1, Math.max(0, (speed - 4) / 45))
      shown += (want - shown) * Math.min(1, dt * 6)
      lines.visible = shown > 0.01
      if (!lines.visible) return
      const k = Math.min(0.06, 3.2 / Math.max(speed, 1)) // streak length is capped
      for (let i = 0; i < N; i++) {
        const x = cam.position.x + wrap(seeds[i * 3] - cam.position.x)
        const y = cam.position.y + wrap(seeds[i * 3 + 1] - cam.position.y)
        const z = cam.position.z + wrap(seeds[i * 3 + 2] - cam.position.z)
        pos.set([x, y, z, x + vel.x * k, y + vel.y * k, z + vel.z * k], i * 6)
        const d = Math.hypot(x - cam.position.x, y - cam.position.y, z - cam.position.z) / (S / 2)
        const a = shown * 0.55 * Math.max(0, 1 - d) * Math.min(1, d * 6)
        col.set([0.62 * a, 0.9 * a, 0.86 * a, 0, 0, 0], i * 6)
      }
      geo.attributes.position.needsUpdate = true; geo.attributes.color.needsUpdate = true
    })
  }

  return {
    scene, camera, groups, tracked,
    setPixelScale(px) { scene.userData.starPx.value = px },
    update(t, dt) {
      for (const u of timeUniforms) u.value = t
      for (const fn of updaters) fn(t, dt, camera)
    },
  }
}

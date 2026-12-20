// The workshop: the desk everything was built at. Night on the way in, dawn on the way out.
// Modelled from primitives so there is nothing to download; the monitor is a live window onto the space scene.
import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { NOISE } from './glsl.js'

export const SCREEN = { w: 0.64, h: 0.4, center: new THREE.Vector3(0, 1.13, -0.9335) }
const DESK_Y = 0.76

const std = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.8, metalness: 0, ...o })

function woodTexture(base, dark, seed = 1) {
  const c = document.createElement('canvas'); c.width = 512; c.height = 512
  const g = c.getContext('2d')
  g.fillStyle = base; g.fillRect(0, 0, 512, 512)
  let s = seed
  const rnd = () => { s = (s * 16807) % 2147483647; return s / 2147483647 }
  for (let i = 0; i < 420; i++) {
    const y = rnd() * 512
    g.strokeStyle = rnd() > 0.5 ? dark : '#ffffff'
    g.globalAlpha = 0.03 + rnd() * 0.09
    g.lineWidth = 0.5 + rnd() * 2.2
    g.beginPath(); g.moveTo(0, y)
    const amp = rnd() * 5
    for (let x = 0; x <= 512; x += 32) g.lineTo(x, y + Math.sin(x * 0.012 + i) * amp)
    g.stroke()
  }
  g.globalAlpha = 1
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4
  return t
}

export function createWorkshop({ tier, portalTexture }) {
  const low = tier === 'low'
  const scene = new THREE.Scene()
  scene.background = new THREE.Color(0x05070d)
  const camera = new THREE.PerspectiveCamera(38, 1, 0.02, 60)
  const timeU = []
  const cast = (m, c = true, r = true) => { m.castShadow = c; m.receiveShadow = r; return m }
  const add = (m, parent = scene) => { parent.add(m); return m }
  const rbox = (w, h, d, mat, r = 0.01, seg = 3) => cast(new THREE.Mesh(new RoundedBoxGeometry(w, h, d, seg, Math.min(r, w / 2, h / 2, d / 2)), mat))
  const cyl = (rt, rb, h, mat, s = 24) => cast(new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, s), mat))
  const at = (m, x, y, z) => { m.position.set(x, y, z); return m }

  // ----- room -----
  const wallMat = std(0x858693, { roughness: 0.95 })
  const WX = -1.75, WZ = -1.2
  const win = { z0: -0.72, z1: 0.3, y0: 1.02, y1: 2.12 }
  {
    const back = cast(new THREE.Mesh(new THREE.BoxGeometry(6, 3.4, 0.1), wallMat), false)
    add(at(back, 1.2, 1.7, WZ - 0.05))
    // left wall with a window opening, built from four slabs
    const slab = (z0, z1, y0, y1) => { const m = cast(new THREE.Mesh(new THREE.BoxGeometry(0.1, y1 - y0, z1 - z0), wallMat)); add(at(m, WX - 0.05, (y0 + y1) / 2, (z0 + z1) / 2)) }
    slab(WZ - 0.1, win.z0, 0, 3.4); slab(win.z1, 3.2, 0, 3.4); slab(win.z0, win.z1, 0, win.y0); slab(win.z0, win.z1, win.y1, 3.4)
    const frameMat = std(0xe9e2d2, { roughness: 0.6 })
    const fz = (win.z0 + win.z1) / 2, fy = (win.y0 + win.y1) / 2, fw = win.z1 - win.z0, fh = win.y1 - win.y0
    const bar = (h, d, y, z) => add(at(cast(new THREE.Mesh(new THREE.BoxGeometry(0.06, h, d), frameMat)), WX - 0.03, y, z))
    bar(0.05, fw + 0.1, win.y0, fz); bar(0.05, fw + 0.1, win.y1, fz); bar(fh, 0.05, fy, win.z0); bar(fh, 0.05, fy, win.z1)
    bar(fh, 0.03, fy, fz); bar(0.03, fw, fy + 0.12, fz)
    add(at(rbox(0.16, 0.035, fw + 0.16, frameMat, 0.01), WX + 0.05, win.y0 - 0.03, fz))
    const floor = cast(new THREE.Mesh(new THREE.PlaneGeometry(8, 6), std(0x4a3a33, { map: woodTexture('#5a463c', '#2a1d18', 7), roughness: 0.75 })), false)
    floor.material.map.repeat.set(4, 3)
    floor.rotation.x = -Math.PI / 2; add(at(floor, 1.2, 0, 1.2))
    add(at(rbox(6, 0.09, 0.02, frameMat, 0.005), 1.2, 0.045, WZ + 0.01))
  }

  // outside the window: night sky that turns to dawn
  const outside = new THREE.Mesh(new THREE.PlaneGeometry(5, 4), new THREE.ShaderMaterial({
    uniforms: { uDawn: { value: 0 } },
    vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: /* glsl */ `precision highp float; varying vec2 vUv; uniform float uDawn;
      float h21(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
      void main(){
        float y = vUv.y;
        vec3 night = mix(vec3(0.03, 0.05, 0.12), vec3(0.006, 0.01, 0.03), y);
        vec2 g = vUv * vec2(90.0, 72.0); float s = step(0.985, h21(floor(g))) * (1.0 - smoothstep(0.0, 0.35, length(fract(g) - 0.5)));
        night += vec3(0.8, 0.85, 1.0) * s * 0.9;
        float moon = (1.0 - smoothstep(0.026, 0.03, distance(vUv * vec2(1.25, 1.0), vec2(0.72, 0.66))));
        night += vec3(0.9, 0.93, 1.0) * moon * 1.6;
        vec3 dawn = mix(vec3(1.0, 0.56, 0.30), vec3(0.98, 0.78, 0.62), smoothstep(0.25, 0.5, y));
        dawn = mix(dawn, vec3(0.55, 0.70, 0.92), smoothstep(0.45, 0.9, y));
        float sun = exp(-distance(vUv, vec2(0.5, 0.36)) * 7.0);
        dawn = dawn * 0.42 + vec3(1.0, 0.66, 0.36) * sun * 0.55;
        gl_FragColor = vec4(mix(night, dawn, uDawn), 1.0);
      }`,
  }))
  outside.rotation.y = Math.PI / 2
  add(at(outside, WX - 1.4, 1.6, -0.2))

  // ----- desk -----
  const woodMat = std(0xffffff, { map: woodTexture('#b98150', '#5b3419', 3), roughness: 0.62 })
  woodMat.map.repeat.set(1, 0.5)
  add(at(rbox(1.96, 0.045, 0.9, woodMat, 0.012), 0, DESK_Y - 0.0225, -0.72))
  const legMat = std(0x1c1f27, { roughness: 0.5, metalness: 0.4 })
  for (const [x, z] of [[-0.9, -1.1], [0.9, -1.1], [-0.9, -0.34], [0.9, -0.34]]) add(at(rbox(0.05, DESK_Y - 0.045, 0.05, legMat, 0.008), x, (DESK_Y - 0.045) / 2, z))
  add(at(rbox(1.8, 0.04, 0.03, legMat, 0.006), 0, 0.5, -1.1))
  // drawer unit
  {
    const body = add(at(rbox(0.42, 0.52, 0.6, std(0xd9d2c0, { roughness: 0.7 }), 0.012), 0.62, 0.45, -0.72))
    for (let i = 0; i < 3; i++) {
      add(at(rbox(0.38, 0.14, 0.01, std(0xe9e2d2, { roughness: 0.6 }), 0.006), 0.62, 0.28 + i * 0.165, -0.415))
      add(at(rbox(0.1, 0.012, 0.014, legMat, 0.004), 0.62, 0.30 + i * 0.165, -0.405))
    }
    body.castShadow = true
  }

  // ----- monitor (the portal) -----
  const plastic = std(0x15171c, { roughness: 0.45 })
  add(at(rbox(SCREEN.w + 0.035, SCREEN.h + 0.035, 0.03, plastic, 0.012), 0, SCREEN.center.y, -0.951))
  add(at(rbox(0.05, 0.22, 0.03, plastic, 0.008), 0, 0.9, -0.975))
  add(at(rbox(0.26, 0.014, 0.17, plastic, 0.006), 0, DESK_Y + 0.007, -0.955))
  const screenMat = new THREE.ShaderMaterial({
    uniforms: {
      tSpace: { value: portalTexture }, tCode: { value: null },
      uRes: { value: new THREE.Vector2(1, 1) }, uMix: { value: 0 }, uCode: { value: 1 }, uGain: { value: 1 },
    },
    vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: /* glsl */ `precision highp float; varying vec2 vUv;
      uniform sampler2D tSpace, tCode; uniform vec2 uRes; uniform float uMix, uCode, uGain;
      void main(){
        vec2 suv = gl_FragCoord.xy / uRes;
        float av = uRes.x / uRes.y; float am = ${(SCREEN.w / SCREEN.h).toFixed(4)};
        vec2 muv = vUv - 0.5;
        if (av > am) muv.y *= am / av; else muv.x *= av / am;
        muv += 0.5;
        vec2 uv = mix(muv, suv, uMix);
        vec3 col = texture2D(tSpace, uv).rgb;
        vec4 code = texture2D(tCode, vUv);
        col = mix(col, code.rgb, code.a * uCode);
        // a little glass: edge falloff that disappears as the screen becomes the world
        vec2 e = abs(vUv - 0.5) * 2.0;
        float vig = 1.0 - (1.0 - uMix) * 0.35 * pow(max(e.x, e.y), 5.0);
        gl_FragColor = vec4(col * vig * uGain, 1.0);
      }`,
  })
  const screen = new THREE.Mesh(new THREE.PlaneGeometry(SCREEN.w, SCREEN.h), screenMat)
  add(at(screen, SCREEN.center.x, SCREEN.center.y, SCREEN.center.z))
  const screenGlow = new THREE.PointLight(0x7fb8ff, 0.5, 2.4, 2)
  add(at(screenGlow, 0, 1.1, -0.72))
  // sticky notes on the bezel
  add(at(rbox(0.05, 0.05, 0.002, std(0xffd35e, { roughness: 0.9 }), 0.001), 0.29, 0.93, -0.934)).rotation.z = -0.08
  add(at(rbox(0.05, 0.05, 0.002, std(0xf29c8a, { roughness: 0.9 }), 0.001), 0.235, 0.925, -0.9335)).rotation.z = 0.1

  // ----- keyboard + mouse -----
  {
    const kb = new THREE.Group(); kb.position.set(-0.02, DESK_Y, -0.52); kb.rotation.y = 0.03; add(kb)
    kb.add(at(rbox(0.44, 0.018, 0.15, std(0xd8d0bd, { roughness: 0.6 }), 0.008), 0, 0.009, 0))
    const cols = 14, rows = 5, pitch = 0.0295
    const keyGeo = new RoundedBoxGeometry(0.025, 0.012, 0.025, 2, 0.004)
    const keys = new THREE.InstancedMesh(keyGeo, std(0xffffff, { roughness: 0.55 }), cols * rows)
    const m = new THREE.Matrix4(); const c = new THREE.Color()
    let i = 0
    for (let r = 0; r < rows; r++) for (let k = 0; k < cols; k++) {
      m.makeTranslation((k - (cols - 1) / 2) * pitch, 0.023, (r - (rows - 1) / 2) * pitch)
      keys.setMatrixAt(i, m)
      const accent = (r === 0 && k === 0) ? 0xe2573f : (r === 2 && k === 13) ? 0x3f8f86 : (r === 4 && k > 3 && k < 10) ? 0xcfc7b3 : (k === 0 || k === 13) ? 0xa69f8d : 0xd6d0c0
      keys.setColorAt(i++, c.setHex(accent))
    }
    keys.castShadow = true; keys.receiveShadow = true
    kb.add(keys)
    const mouse = cast(new THREE.Mesh(new THREE.SphereGeometry(0.034, 20, 12), std(0xe9e2d2, { roughness: 0.5 })))
    mouse.scale.set(1, 0.5, 1.55); add(at(mouse, 0.34, DESK_Y + 0.012, -0.5))
    add(at(rbox(0.26, 0.004, 0.22, std(0x232a3d, { roughness: 0.95 }), 0.002), 0.34, DESK_Y + 0.002, -0.5))
  }

  // ----- lamp (the "star" of the desk) -----
  const lampRed = std(0xd9573f, { roughness: 0.45, metalness: 0.1 })
  const lamp = new THREE.Group(); lamp.position.set(0.74, DESK_Y, -0.98); add(lamp)
  lamp.add(at(cyl(0.085, 0.095, 0.022, lampRed, 32), 0, 0.011, 0))
  const link = (a, b, r) => { const d = b.clone().sub(a); const m = cyl(r, r, d.length(), legMat, 10); m.position.copy(a).addScaledVector(d, 0.5); m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.clone().normalize()); lamp.add(m); return m }
  const J0 = new THREE.Vector3(0, 0.02, 0), J1 = new THREE.Vector3(0.1, 0.4, -0.03), J2 = new THREE.Vector3(-0.24, 0.63, 0.12)
  link(J0, J1, 0.008); link(J1, J2, 0.008)
  for (const j of [J0, J1, J2]) lamp.add(at(cast(new THREE.Mesh(new THREE.SphereGeometry(0.017, 12, 8), legMat)), j.x, j.y, j.z))
  const head = new THREE.Group(); head.position.copy(J2); lamp.add(head)
  const shadeGeo = new THREE.LatheGeometry([[0.02, 0.07], [0.03, 0.06], [0.062, 0.0], [0.094, -0.055], [0.1, -0.065]].map(([x, y]) => new THREE.Vector2(x, y)), 32)
  const shade = cast(new THREE.Mesh(shadeGeo, new THREE.MeshStandardMaterial({ color: 0xd9573f, roughness: 0.45, side: THREE.DoubleSide })))
  head.add(shade)
  const bulbMat = new THREE.MeshBasicMaterial({ color: 0xffffff })
  const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.03, 16, 10), bulbMat); bulb.position.y = -0.02; head.add(bulb)
  head.quaternion.setFromUnitVectors(new THREE.Vector3(0, -1, 0), new THREE.Vector3(0.12, DESK_Y, -0.56).sub(lamp.position.clone().add(J2)).normalize())
  const lampTarget = new THREE.Object3D(); lampTarget.position.set(0.12, DESK_Y, -0.56); add(lampTarget)
  const spot = new THREE.SpotLight(0xffb45e, 7.5, 4.5, 0.82, 0.75, 1.6)
  spot.castShadow = true
  spot.shadow.mapSize.set(low ? 512 : 1024, low ? 512 : 1024); spot.shadow.bias = -0.0015; spot.shadow.radius = 5; spot.shadow.camera.near = 0.08; spot.shadow.camera.far = 4
  scene.updateMatrixWorld(true)
  const bulbWorld = bulb.getWorldPosition(new THREE.Vector3())
  spot.position.copy(bulbWorld); spot.target = lampTarget; add(spot)
  // soft visible cone under the shade
  const coneGeo = new THREE.ConeGeometry(0.5, 0.75, 32, 1, true); coneGeo.translate(0, -0.375, 0)
  const cone = new THREE.Mesh(coneGeo, new THREE.ShaderMaterial({
    uniforms: { uA: { value: 1 } },
    vertexShader: `varying vec2 vUv; varying vec3 vN; varying vec3 vV; void main(){ vUv = uv; vec4 mv = modelViewMatrix * vec4(position, 1.0); vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `precision highp float; varying vec2 vUv; varying vec3 vN; varying vec3 vV; uniform float uA; void main(){ float along = pow(clamp(vUv.y, 0.0, 1.0), 2.2); float edge = pow(clamp(abs(dot(normalize(vN), normalize(vV))), 0.0, 1.0), 1.5); gl_FragColor = vec4(vec3(1.0, 0.72, 0.38) * along * edge * 0.16 * uA, 1.0); }`,
    blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, side: THREE.DoubleSide,
  }))
  cone.position.copy(bulbWorld)
  cone.quaternion.setFromUnitVectors(new THREE.Vector3(0, -1, 0), lampTarget.position.clone().sub(bulbWorld).normalize())
  add(cone)

  // ----- mug with steam -----
  {
    const mug = new THREE.Group(); mug.position.set(-0.4, DESK_Y, -0.48); add(mug)
    const prof = [[0.0, 0.0], [0.036, 0.0], [0.04, 0.006], [0.04, 0.086], [0.037, 0.09], [0.034, 0.086], [0.034, 0.012], [0.0, 0.01]].map(([x, y]) => new THREE.Vector2(x, y))
    mug.add(cast(new THREE.Mesh(new THREE.LatheGeometry(prof, 32), std(0x2f7a72, { roughness: 0.35, side: THREE.DoubleSide }))))
    const handle = cast(new THREE.Mesh(new THREE.TorusGeometry(0.024, 0.006, 8, 20, Math.PI), std(0x2f7a72, { roughness: 0.35 })))
    handle.rotation.z = -Math.PI / 2; handle.position.set(0.04, 0.047, 0); mug.add(handle)
    const coffee = new THREE.Mesh(new THREE.CircleGeometry(0.034, 24), std(0x24120a, { roughness: 0.2 })); coffee.rotation.x = -Math.PI / 2; coffee.position.y = 0.074; mug.add(coffee)
    mug.rotation.y = 2.2
    add(at(cyl(0.05, 0.05, 0.004, std(0xb07a4a, { roughness: 0.9 }), 24), -0.4, DESK_Y + 0.002, -0.48))
  }
  const steam = new THREE.Mesh(new THREE.PlaneGeometry(0.12, 0.3), new THREE.ShaderMaterial({
    defines: { FBM_OCT: 3 },
    uniforms: { uTime: { value: 0 }, uA: { value: 1 } },
    vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: /* glsl */ `precision highp float; varying vec2 vUv; uniform float uTime, uA;
      ${NOISE}
      void main(){
        vec2 q = vUv; float sway = snoise(vec3(q.y * 2.0, uTime * 0.25, 1.0)) * 0.16 * q.y;
        float n = fbm(vec3((q.x + sway) * 5.0, q.y * 3.0 - uTime * 0.35, uTime * 0.1)) * 0.5 + 0.5;
        float shape = (1.0 - smoothstep(0.0, 0.5, abs(q.x - 0.5 + sway))) * smoothstep(0.0, 0.15, q.y) * (1.0 - smoothstep(0.35, 1.0, q.y));
        gl_FragColor = vec4(vec3(1.0, 0.9, 0.8) * n * shape * 0.11 * uA, 1.0);
      }`,
    blending: THREE.AdditiveBlending, transparent: true, depthWrite: false,
  }))
  add(at(steam, -0.4, DESK_Y + 0.25, -0.48)); timeU.push(steam.material.uniforms.uTime)

  // ----- hardware on the bench -----
  {
    const hw = new THREE.Group(); hw.position.set(-0.62, DESK_Y, -0.82); hw.rotation.y = 0.32; add(hw)
    hw.add(at(rbox(0.36, 0.006, 0.3, std(0x545b66, { roughness: 0.9 }), 0.002), 0, 0.003, 0)) // anti-static mat
    const pcb = std(0x0f5a43, { roughness: 0.55 })
    hw.add(at(rbox(0.26, 0.008, 0.22, pcb, 0.003), 0, 0.012, 0))
    hw.add(at(rbox(0.055, 0.006, 0.055, std(0xc9cdd3, { roughness: 0.3, metalness: 0.7 }), 0.002), -0.03, 0.02, -0.02)) // cpu
    const fin = std(0xb9c0c8, { roughness: 0.35, metalness: 0.6 })
    for (let i = 0; i < 7; i++) hw.add(at(rbox(0.004, 0.035, 0.06, fin, 0.001), 0.06 + i * 0.009, 0.034, -0.05))
    for (let i = 0; i < 2; i++) { // RAM
      hw.add(at(rbox(0.11, 0.03, 0.005, std(0x16181d, { roughness: 0.5 }), 0.001), -0.03, 0.033, 0.055 + i * 0.016))
      hw.add(at(rbox(0.1, 0.004, 0.006, std(0xe2b23f, { roughness: 0.3, metalness: 0.8 }), 0.001), -0.03, 0.018, 0.055 + i * 0.016))
    }
    for (let i = 0; i < 4; i++) hw.add(at(cyl(0.007, 0.007, 0.016, std(0x23262d, { roughness: 0.4 }), 10), 0.085, 0.024, 0.02 + i * 0.022)) // capacitors
    const led = new THREE.Mesh(new THREE.SphereGeometry(0.004, 8, 6), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.3, 1, 0.7).multiplyScalar(3) }))
    hw.add(at(led, -0.11, 0.02, -0.09))
    // a loose fan
    const fan = new THREE.Group(); fan.position.set(0.25, 0.012, 0.14); fan.rotation.y = 0.5; hw.add(fan)
    fan.add(at(rbox(0.09, 0.02, 0.09, std(0x1a1c22, { roughness: 0.5 }), 0.006), 0, 0, 0))
    const blades = new THREE.Group(); blades.position.y = 0.012; fan.add(blades)
    for (let i = 0; i < 7; i++) { const b = rbox(0.034, 0.002, 0.016, std(0x3b3f48, { roughness: 0.4 }), 0.0008); b.position.set(Math.cos(i * 0.898) * 0.02, 0, Math.sin(i * 0.898) * 0.02); b.rotation.y = -i * 0.898; b.rotation.x = 0.35; blades.add(b) }
    blades.add(cyl(0.012, 0.012, 0.006, std(0x16181d), 16))
    // screwdriver + screws
    const sd = new THREE.Group(); sd.position.set(0.02, 0.012, 0.21); sd.rotation.set(0, 0.5, Math.PI / 2); hw.add(sd)
    sd.add(at(cyl(0.011, 0.012, 0.085, std(0xf0b93a, { roughness: 0.45 }), 12), 0, 0.04, 0))
    sd.add(at(cyl(0.003, 0.003, 0.1, std(0xc9cdd3, { roughness: 0.25, metalness: 0.8 }), 8), 0, -0.05, 0))
    for (const [x, z] of [[0.17, 0.02], [0.19, 0.05], [0.16, 0.07], [-0.15, 0.17]]) hw.add(at(cyl(0.004, 0.004, 0.003, fin, 8), x, 0.008, z))
  }

  // ----- phone on a stand -----
  {
    const ph = new THREE.Group(); ph.position.set(0.5, DESK_Y, -0.72); ph.rotation.y = -0.45; add(ph)
    ph.add(at(rbox(0.07, 0.01, 0.06, std(0xd8d0bd), 0.004), 0, 0.005, 0))
    const body = rbox(0.07, 0.145, 0.008, plastic, 0.008); body.position.set(0, 0.082, -0.012); body.rotation.x = -0.28; ph.add(body)
    const c = document.createElement('canvas'); c.width = 140; c.height = 290; const g = c.getContext('2d')
    g.fillStyle = '#101829'; g.fillRect(0, 0, 140, 290)
    g.fillStyle = '#f29c8a'; g.beginPath(); g.arc(70, 80, 30, 0, 7); g.fill()
    g.fillStyle = '#9b7bf2'; g.beginPath(); g.arc(112, 52, 7, 0, 7); g.fill()
    g.fillStyle = '#58b7ee'; g.beginPath(); g.arc(30, 118, 5, 0, 7); g.fill()
    g.fillStyle = '#efe6d2'; for (let i = 0; i < 3; i++) g.fillRect(20, 160 + i * 26, 100 - i * 22, 8)
    g.fillStyle = '#9be8d8'; g.fillRect(20, 246, 100, 20)
    const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace
    const scr = new THREE.Mesh(new THREE.PlaneGeometry(0.062, 0.135), new THREE.MeshBasicMaterial({ map: tex })); scr.position.set(0, 0.0835, -0.0068); scr.rotation.x = -0.28; ph.add(scr)
    scene.userData.phoneScreen = scr
  }

  // ----- shelf: books, rocket, plant -----
  {
    add(at(rbox(1.0, 0.03, 0.2, woodMat, 0.008), 0.95, 1.72, -1.09))
    const bc = [0xf29c8a, 0x3f8f86, 0xe9e2d2, 0x39477f, 0xf0b93a, 0x8a4f6b, 0x2f7a72]
    let x = 0.55
    bc.forEach((col, i) => { const w = 0.028 + (i % 3) * 0.008, h = 0.19 + ((i * 7) % 5) * 0.012; const b = rbox(w, h, 0.14, std(col, { roughness: 0.75 }), 0.003); b.position.set(x + w / 2, 1.735 + h / 2, -1.09); if (i === 6) { b.rotation.z = -0.22; b.position.x += 0.02 } add(b); x += w + 0.003 })
    // toy rocket
    const rk = new THREE.Group(); rk.position.set(1.02, 1.735, -1.08); add(rk)
    rk.add(at(cyl(0.028, 0.03, 0.11, std(0xf1ecdf, { roughness: 0.4 }), 20), 0, 0.085, 0))
    const nose = cast(new THREE.Mesh(new THREE.ConeGeometry(0.028, 0.06, 20), lampRed)); rk.add(at(nose, 0, 0.17, 0))
    for (let i = 0; i < 3; i++) { const f = rbox(0.004, 0.05, 0.035, lampRed, 0.001); const a = (i / 3) * Math.PI * 2; f.position.set(Math.cos(a) * 0.036, 0.045, Math.sin(a) * 0.036); f.rotation.y = -a + Math.PI / 2; rk.add(f) }
    rk.add(at(cast(new THREE.Mesh(new THREE.SphereGeometry(0.011, 12, 8), std(0x39477f, { roughness: 0.2 }))), 0, 0.105, 0.026))
    // plant
    const pl = new THREE.Group(); pl.position.set(1.3, 1.735, -1.08); add(pl)
    pl.add(at(cyl(0.05, 0.038, 0.075, std(0xc9825b, { roughness: 0.9 }), 20), 0, 0.0375, 0))
    const leaf = std(0x3f8f5c, { roughness: 0.8 })
    for (let i = 0; i < 9; i++) { const l = cast(new THREE.Mesh(new THREE.SphereGeometry(0.03, 8, 6), leaf)); const a = i * 2.4; l.scale.set(0.5, 1.9 + (i % 3) * 0.5, 0.22); l.position.set(Math.cos(a) * 0.022, 0.1 + (i % 3) * 0.018, Math.sin(a) * 0.022); l.rotation.set(Math.sin(a) * 0.55, a, Math.cos(a) * 0.55); pl.add(l) }
  }

  // ----- poster: a hand-drawn star map -----
  {
    const c = document.createElement('canvas'); c.width = 512; c.height = 680; const g = c.getContext('2d')
    g.fillStyle = '#18213f'; g.fillRect(0, 0, 512, 680)
    g.strokeStyle = 'rgba(239,230,210,0.5)'; g.lineWidth = 1.5
    for (let i = 1; i <= 6; i++) { g.beginPath(); g.ellipse(256, 300, i * 36, i * 22, -0.3, 0, 7); g.stroke() }
    g.fillStyle = '#ffb45e'; g.beginPath(); g.arc(256, 300, 16, 0, 7); g.fill()
    const dots = [['#4c9bff', 1, 0.6], ['#f29c8a', 2, 2.1], ['#9d8bff', 3, 3.6], ['#58b368', 4, 5.0], ['#e2b23f', 5, 0.2], ['#efe6d2', 6, 1.5]]
    dots.forEach(([col, i, a]) => { const x = Math.cos(a) * i * 36, y = Math.sin(a) * i * 22; const rx = x * Math.cos(-0.3) - y * Math.sin(-0.3), ry = x * Math.sin(-0.3) + y * Math.cos(-0.3); g.fillStyle = col; g.beginPath(); g.arc(256 + rx, 300 + ry, 7, 0, 7); g.fill() })
    g.fillStyle = 'rgba(239,230,210,0.85)'; for (let i = 0; i < 60; i++) g.fillRect((i * 97) % 512, (i * 211) % 680, 1.5, 1.5)
    g.fillRect(60, 560, 150, 4); g.fillRect(60, 580, 230, 3); g.fillRect(60, 596, 190, 3)
    const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4
    const p = cast(new THREE.Mesh(new THREE.PlaneGeometry(0.42, 0.56), std(0xffffff, { map: tex, roughness: 0.9 })), false)
    add(at(p, -0.78, 1.55, WZ + 0.004)).rotation.z = 0.02
    for (const [x, y] of [[-0.96, 1.81], [-0.6, 1.82]]) add(at(rbox(0.05, 0.022, 0.002, std(0xe9e2d2, { roughness: 0.9, transparent: true, opacity: 0.85 }), 0.001), x, y, WZ + 0.006)).rotation.z = x < -0.8 ? 0.7 : -0.7
  }

  // ----- cables -----
  {
    const tube = (pts, r, col) => add(cast(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p))), 40, r, 6), std(col, { roughness: 0.6 }))))
    tube([[-0.02, DESK_Y + 0.012, -0.6], [-0.1, DESK_Y + 0.006, -0.7], [-0.05, DESK_Y + 0.006, -0.86], [0.02, DESK_Y + 0.006, -1.0], [0.05, DESK_Y + 0.004, -1.12]], 0.004, 0x15171c)
    tube([[0.34, DESK_Y + 0.008, -0.55], [0.33, DESK_Y + 0.005, -0.7], [0.2, DESK_Y + 0.005, -0.9], [0.12, DESK_Y + 0.005, -1.1]], 0.003, 0xd8d0bd)
    tube([[0.74, DESK_Y + 0.006, -1.06], [0.8, DESK_Y + 0.005, -1.12], [0.9, DESK_Y + 0.005, -1.14]], 0.004, 0x15171c)
  }

  // ----- the note (only written at dawn) -----
  const noteCanvas = document.createElement('canvas'); noteCanvas.width = 640; noteCanvas.height = 800
  const noteTex = new THREE.CanvasTexture(noteCanvas); noteTex.colorSpace = THREE.SRGBColorSpace; noteTex.anisotropy = 8
  const note = cast(new THREE.Mesh(new THREE.PlaneGeometry(0.2, 0.25), std(0xffffff, { map: noteTex, roughness: 0.95 })), false)
  note.rotation.x = -Math.PI / 2; note.rotation.z = 0.14
  add(at(note, -0.68, DESK_Y + 0.0035, -0.47))
  const pen = new THREE.Group(); pen.position.set(-0.53, DESK_Y + 0.006, -0.4); pen.rotation.set(0, 1.25, Math.PI / 2); add(pen)
  pen.add(cyl(0.005, 0.005, 0.13, std(0x39477f, { roughness: 0.35 }), 10)); pen.add(at(cyl(0.0052, 0.001, 0.014, std(0xc9cdd3, { metalness: 0.7, roughness: 0.3 }), 10), 0, -0.072, 0))
  let noteState = { lang: 'en', written: false, lines: null }
  function drawNote() {
    const g = noteCanvas.getContext('2d')
    g.fillStyle = '#f6efdc'; g.fillRect(0, 0, 640, 800)
    g.strokeStyle = 'rgba(57,71,127,0.16)'; g.lineWidth = 2
    for (let y = 150; y < 780; y += 62) { g.beginPath(); g.moveTo(40, y); g.lineTo(600, y); g.stroke() }
    g.strokeStyle = 'rgba(226,87,63,0.35)'; g.beginPath(); g.moveTo(noteState.lang === 'ar' ? 560 : 80, 0); g.lineTo(noteState.lang === 'ar' ? 560 : 80, 800); g.stroke()
    if (!noteState.written || !noteState.lines) { noteTex.needsUpdate = true; return }
    const ar = noteState.lang === 'ar'
    g.fillStyle = '#26315f'; g.textBaseline = 'alphabetic'
    g.direction = ar ? 'rtl' : 'ltr'; g.textAlign = ar ? 'right' : 'left'
    const x = ar ? 540 : 104
    g.font = ar ? '700 84px "Aref Ruqaa", serif' : '700 96px "Caveat Variable", cursive'
    noteState.lines.slice(0, -1).forEach((l, i) => g.fillText(l, x, 270 + i * 124))
    g.font = ar ? '400 60px "Aref Ruqaa", serif' : '500 66px "Caveat Variable", cursive'
    g.fillStyle = '#c24a35'
    g.fillText(noteState.lines[noteState.lines.length - 1], x, 270 + (noteState.lines.length - 1) * 124 + 40)
    noteTex.needsUpdate = true
  }
  drawNote()

  // ----- light shafts + dust (dawn) -----
  const sunDir = new THREE.Vector3(6.1, -2.3, -1.7).normalize()
  const shaftMat = new THREE.ShaderMaterial({
    uniforms: { uA: { value: 0 }, uTime: { value: 0 } },
    vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `precision highp float; varying vec2 vUv; uniform float uA, uTime; void main(){ float a = smoothstep(0.0, 0.12, vUv.y) * (1.0 - smoothstep(0.88, 1.0, vUv.y)) * smoothstep(0.0, 0.05, vUv.x) * pow(clamp(1.0 - vUv.x, 0.0, 1.0), 1.4); a *= 0.8 + 0.2 * sin(vUv.y * 40.0 + uTime * 0.2); gl_FragColor = vec4(vec3(1.0, 0.74, 0.46) * a * 0.028 * uA, 1.0); }`,
    blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, side: THREE.DoubleSide,
  })
  timeU.push(shaftMat.uniforms.uTime)
  {
    const L = 3.6, n = low ? 4 : 8
    for (let i = 0; i < n; i++) {
      const z = win.z0 + 0.06 + ((win.z1 - win.z0 - 0.12) * (i + 0.5)) / n
      const a = new THREE.Vector3(WX, win.y0 + 0.03, z), b = new THREE.Vector3(WX, win.y1 - 0.03, z)
      const a2 = a.clone().addScaledVector(sunDir, L), b2 = b.clone().addScaledVector(sunDir, L)
      const geo = new THREE.BufferGeometry()
      geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array([a.x, a.y, a.z, a2.x, a2.y, a2.z, b.x, b.y, b.z, b2.x, b2.y, b2.z]), 3))
      geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), 2))
      geo.setIndex([0, 1, 2, 2, 1, 3])
      const m = new THREE.Mesh(geo, shaftMat); m.frustumCulled = false; add(m)
    }
  }
  const dustN = low ? 120 : 320
  const dustGeo = new THREE.BufferGeometry()
  {
    const p = new Float32Array(dustN * 3), s = new Float32Array(dustN)
    for (let i = 0; i < dustN; i++) { p.set([-1.5 + Math.random() * 2.6, 0.8 + Math.random() * 1.2, -1.1 + Math.random() * 1.1], i * 3); s[i] = Math.random() }
    dustGeo.setAttribute('position', new THREE.BufferAttribute(p, 3)); dustGeo.setAttribute('aSeed', new THREE.BufferAttribute(s, 1))
  }
  const dustMat = new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uPx: { value: 1 }, uColor: { value: new THREE.Color(1, 0.75, 0.45) }, uA: { value: 1 }, uLamp: { value: bulbWorld.clone() }, uDawn: { value: 0 } },
    vertexShader: /* glsl */ `attribute float aSeed; uniform float uTime, uPx, uDawn; uniform vec3 uLamp; varying float vA;
      void main(){ vec3 p = position; p.y += sin(uTime * 0.12 + aSeed * 40.0) * 0.05; p.x += sin(uTime * 0.08 + aSeed * 20.0) * 0.05; p.z += cos(uTime * 0.1 + aSeed * 31.0) * 0.04;
        float nearLamp = (1.0 - smoothstep(0.1, 0.75, distance(p, uLamp + vec3(0.05, -0.3, 0.12))));
        vA = mix(nearLamp, 0.3, uDawn) * (0.4 + 0.6 * sin(uTime * 0.5 + aSeed * 90.0) * 0.5 + 0.3);
        vec4 mv = modelViewMatrix * vec4(p, 1.0); gl_Position = projectionMatrix * mv; gl_PointSize = uPx * (1.0 + aSeed * 2.0) * 1.3 / max(-mv.z, 0.25); }`,
    fragmentShader: `precision highp float; uniform vec3 uColor; uniform float uA; varying float vA; void main(){ float d = length(gl_PointCoord - 0.5); float a = (1.0 - smoothstep(0.0, 0.5, d)); gl_FragColor = vec4(uColor * a * vA * uA * 0.7, 1.0); }`,
    blending: THREE.AdditiveBlending, transparent: true, depthWrite: false,
  })
  add(new THREE.Points(dustGeo, dustMat)); timeU.push(dustMat.uniforms.uTime)

  // ----- lights that change between night and dawn -----
  const hemi = new THREE.HemisphereLight(0x2b3359, 0x120f14, 0.5); add(hemi)
  const sunLight = new THREE.DirectionalLight(0x8fa6ff, 0.2)
  sunLight.position.set(-1.75, 1.6, -0.2).addScaledVector(sunDir, -5)
  sunLight.target.position.set(-1.75, 1.6, -0.2).addScaledVector(sunDir, 1); add(sunLight.target)
  sunLight.castShadow = true
  sunLight.shadow.mapSize.set(low ? 1024 : 2048, low ? 1024 : 2048)
  Object.assign(sunLight.shadow.camera, { left: -2.6, right: 2.6, top: 2.4, bottom: -2.4, near: 0.5, far: 12 })
  sunLight.shadow.bias = -0.0006; sunLight.shadow.normalBias = 0.012; sunLight.shadow.radius = 3
  add(sunLight)

  const cNight = { wallSky: new THREE.Color(0x2b3359), ground: new THREE.Color(0x120f14), sun: new THREE.Color(0x8fa6ff), bg: new THREE.Color(0x05070d) }
  const cDawn = { wallSky: new THREE.Color(0xb9aec4), ground: new THREE.Color(0x6b4a3a), sun: new THREE.Color(0xffb878), bg: new THREE.Color(0x1a1620) }
  let dawnNow = -1, fxNow = -1
  function setDawn(d, fx = 1) {
    if (Math.abs(d - dawnNow) < 0.001 && Math.abs(fx - fxNow) < 0.001) return
    if (Math.abs(d - dawnNow) >= 0.001) scene.userData.shadowsDirty = true
    dawnNow = d; fxNow = fx
    hemi.color.lerpColors(cNight.wallSky, cDawn.wallSky, d); hemi.groundColor.lerpColors(cNight.ground, cDawn.ground, d)
    hemi.intensity = THREE.MathUtils.lerp(0.5, 0.62, d)
    sunLight.color.lerpColors(cNight.sun, cDawn.sun, d); sunLight.intensity = THREE.MathUtils.lerp(0.22, 5.5, d)
    spot.intensity = THREE.MathUtils.lerp(7.5, 0, d); spot.visible = d < 0.98
    bulbMat.color.setRGB(1, 0.78, 0.5).multiplyScalar(THREE.MathUtils.lerp(5, 0.5, d))
    cone.material.uniforms.uA.value = (1 - d) * fx
    steam.material.uniforms.uA.value = (1 - d) * fx
    dustMat.uniforms.uA.value = fx
    screenGlow.intensity = THREE.MathUtils.lerp(0.5, 0.15, d)
    outside.material.uniforms.uDawn.value = d
    shaftMat.uniforms.uA.value = d * fx
    dustMat.uniforms.uDawn.value = d
    scene.background.lerpColors(cNight.bg, cDawn.bg, d)
    const written = d > 0.5
    if (written !== noteState.written) { noteState.written = written; drawNote() }
    pen.visible = true
  }
  setDawn(0)

  return {
    scene, camera, screenMat, screen,
    setDawn,
    setNote(lang, lines) { noteState.lang = lang; noteState.lines = lines; drawNote() },
    notePosition: note.position,
    setPixelScale(px) { dustMat.uniforms.uPx.value = px * 2.4 },
    update(t) { for (const u of timeU) u.value = t; steam.quaternion.copy(camera.quaternion) },
  }
}

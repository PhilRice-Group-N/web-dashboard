/**
 * The prototype's 3D model, ported from the team's "Prototype 3D model" viewer (screenshots/Team).
 * Geometry is built in code from the rig's dimensions in millimetres, so there is no model file to load.
 * Loaded on demand by ModelViewer, so three.js only downloads on the Hardware page.
 */
import * as THREE from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'

export type PartGroup = 'cover' | 'pi' | 'screen'

export interface PrototypeScene {
  setVisible: (group: PartGroup, visible: boolean) => void
  setExploded: (on: boolean) => void
  setWireframe: (on: boolean) => void
  setAutoRotate: (on: boolean) => void
  /** Multiply the camera distance: below 1 zooms in, above 1 zooms out. */
  zoom: (factor: number) => void
  reset: () => void
  /** Wheel zoom is off until the visitor clicks into the model, so scrolling the page never gets caught. */
  setWheelZoom: (on: boolean) => void
  /** Pause rendering while the model is off screen. */
  setActive: (on: boolean) => void
  dispose: () => void
}

const HOME = new THREE.Vector3(330, 320, 390)
const TARGET = new THREE.Vector3(0, 165, 0)
const NAMES = ['base', 'belt', 'enclosure', 'cover', 'cameras', 'pi', 'screen', 'hopper', 'drive', 'buttons'] as const
type Name = (typeof NAMES)[number]

export function createPrototypeScene(canvas: HTMLCanvasElement, opts: { background: string; grid: [string, string]; reducedMotion: boolean }): PrototypeScene {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true })
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
  const scene = new THREE.Scene()
  scene.background = new THREE.Color(opts.background)
  const camera = new THREE.PerspectiveCamera(40, 1, 1, 4000)
  camera.position.copy(HOME)
  const controls = new OrbitControls(camera, canvas)
  controls.target.copy(TARGET)
  controls.enableDamping = true
  controls.autoRotateSpeed = 1.2
  controls.minDistance = 180
  controls.maxDistance = 1400
  controls.enableZoom = false
  controls.update()

  scene.add(new THREE.HemisphereLight(0xdfe9f5, 0x1a222d, 0.9 * Math.PI))
  const sun = new THREE.DirectionalLight(0xffffff, 0.8 * Math.PI)
  sun.position.set(200, 500, 300)
  scene.add(sun)
  scene.add(new THREE.GridHelper(1000, 50, new THREE.Color(opts.grid[0]), new THREE.Color(opts.grid[1])))

  const materials: THREE.Material[] = []
  const mat = (c: number, r = 0.7, m = 0.1) => {
    const x = new THREE.MeshStandardMaterial({ color: c, roughness: r, metalness: m, side: THREE.DoubleSide })
    materials.push(x)
    return x
  }
  const M = {
    body: mat(0x7d838a),
    dark: mat(0x2a2e33, 0.8),
    belt: mat(0x3b4046, 0.9),
    motor: mat(0x44484d, 0.4, 0.6),
    steel: mat(0xb7bec6, 0.3, 0.8),
    cover: mat(0x8c9299),
    pcb: mat(0x1f7a3f, 0.6),
    black: mat(0x15171a, 0.6),
    gold: mat(0xc9a24a, 0.4, 0.7),
    sink: mat(0x9aa3ad, 0.4, 0.7),
    panel: new THREE.MeshStandardMaterial({ color: 0x0b1a2e, roughness: 0.2, metalness: 0.3, emissive: 0x0a2a4a }),
  }
  materials.push(M.panel)
  M.belt.transparent = true
  M.belt.opacity = 0.78
  const edgeMat = new THREE.LineBasicMaterial({ color: 0x14181d })
  materials.push(edgeMat)

  const G = Object.fromEntries(NAMES.map((n) => [n, new THREE.Group()])) as Record<Name, THREE.Group>
  NAMES.forEach((n) => scene.add(G[n]))
  const meshes: THREE.Mesh[] = []
  const geometries: THREE.BufferGeometry[] = []

  function add(g: THREE.Group, geo: THREE.BufferGeometry, m: THREE.Material, x: number, y: number, z: number, rot?: [number, number, number], edges = true) {
    const o = new THREE.Mesh(geo, m)
    o.position.set(x, y, z)
    if (rot) o.rotation.set(rot[0], rot[1], rot[2])
    g.add(o)
    meshes.push(o)
    geometries.push(geo)
    if (edges) {
      const eg = new THREE.EdgesGeometry(geo, 30)
      geometries.push(eg)
      const e = new THREE.LineSegments(eg, edgeMat)
      e.position.copy(o.position)
      e.rotation.copy(o.rotation)
      o.userData.edge = e
      g.add(e)
    }
    return o
  }
  const box = (g: THREE.Group, w: number, h: number, d: number, x: number, y: number, z: number, m: THREE.Material = M.body) => add(g, new THREE.BoxGeometry(w, h, d), m, x, y, z)
  const cylZ = (g: THREE.Group, r: number, len: number, x: number, y: number, z: number, m: THREE.Material = M.body, seg = 32) =>
    add(g, new THREE.CylinderGeometry(r, r, len, seg), m, x, y, z, [Math.PI / 2, 0, 0])
  const cylX = (g: THREE.Group, r: number, len: number, x: number, y: number, z: number, m: THREE.Material = M.body, seg = 32) =>
    add(g, new THREE.CylinderGeometry(r, r, len, seg), m, x, y, z, [0, 0, Math.PI / 2])
  const cylY = (g: THREE.Group, r: number, len: number, x: number, y: number, z: number, m: THREE.Material = M.body, seg = 24) =>
    add(g, new THREE.CylinderGeometry(r, r, len, seg), m, x, y, z)

  /* ---- dimensions (mm) ---- */
  const RY = 82.5,
    RX = 125,
    BT = 96 // roller height, roller x, belt top
  const RAIL = 51,
    TOP = 106 // rail z, rail top y

  /* base: two side rails, end beams, four legs */
  const B = G.base
  ;[-1, 1].forEach((s) => {
    box(B, 320, 36, 16, 0, 88, s * RAIL)
    ;[-135, 135].forEach((x) => box(B, 36, 70, 16, x, 35, s * RAIL))
  })
  ;[-152, 152].forEach((x) => box(B, 10, 12, 86, x, 76, 0))
  box(B, 170, 2, 86, 0, 93, 0, M.dark) // belt support plate
  ;[-120, 120].forEach((x) => [-1, 1].forEach((s) => box(B, 60, 3, 4, x, TOP - 3, s * (RAIL + 9), M.dark)))

  /* belt: closed loop around both rollers */
  const Bt = G.belt
  const R1 = 13.5,
    R0 = 12
  const sh = new THREE.Shape()
  sh.moveTo(-RX, RY + R1)
  sh.lineTo(RX, RY + R1)
  sh.absarc(RX, RY, R1, Math.PI / 2, -Math.PI / 2, true)
  sh.lineTo(-RX, RY - R1)
  sh.absarc(-RX, RY, R1, -Math.PI / 2, Math.PI / 2, true)
  const hole = new THREE.Path()
  hole.moveTo(-RX, RY + R0)
  hole.lineTo(RX, RY + R0)
  hole.absarc(RX, RY, R0, Math.PI / 2, -Math.PI / 2, true)
  hole.lineTo(-RX, RY - R0)
  hole.absarc(-RX, RY, R0, -Math.PI / 2, Math.PI / 2, true)
  sh.holes.push(hole)
  const bg = new THREE.ExtrudeGeometry(sh, { depth: 78, bevelEnabled: false, curveSegments: 28 })
  bg.translate(0, 0, -39)
  add(Bt, bg, M.belt, 0, 0, 0, undefined, false)
  ;[-RX, RX].forEach((x) => {
    cylZ(Bt, R0 - 1, 78, x, RY, 0, M.steel, 40) // wheel body inside the belt
    ;[-1, 1].forEach((s) => {
      cylZ(Bt, 16, 2.4, x, RY, s * 41, M.steel, 40)
      cylZ(Bt, 6, 3, x, RY, s * 43.5, M.dark, 20)
    }) // flanges and hubs
    cylZ(Bt, 4, 104, x, RY, 0, M.steel, 16) // axle
  })

  /* enclosure: open top and open front, belt passes under side walls */
  const E = G.enclosure,
    W = 166,
    D = 98,
    H = 110,
    t = 4
  box(E, W, H, t, 0, TOP + H / 2, -D / 2 + t / 2)
  box(E, t, H, D, -W / 2 + t / 2, TOP + H / 2, 0)
  box(E, t, H, D, W / 2 - t / 2, TOP + H / 2, 0)
  box(E, W, 6, 6, 0, TOP + H * 0.55, D / 2 - 3)
  box(E, W, 6, 6, 0, TOP + H - 3, D / 2 - 3)
  cylX(E, 2.2, W - 2 * t, 0, BT + 8, 0, M.dark, 16)
  ;[
    [-40, -24],
    [40, -24],
    [-40, 26],
    [40, 26],
  ].forEach(([x, z]) => box(E, 22, 0.8, 22, x!, BT + 1.6, z!, M.dark))
  const corners = [
    [-W / 2 + 12, -D / 2 + 12],
    [W / 2 - 12, -D / 2 + 12],
    [-W / 2 + 12, D / 2 - 12],
    [W / 2 - 12, D / 2 - 12],
  ] as const
  corners.forEach(([x, z]) => cylY(E, 6, 5, x, TOP + H - 8, z, M.body))

  /* top cover with two round ports, cable slot and screw holes */
  const C = G.cover,
    CW = 172,
    CD = 104,
    CT = 4,
    CY = TOP + H
  const cs = new THREE.Shape()
  cs.moveTo(-CW / 2, -CD / 2)
  cs.lineTo(CW / 2, -CD / 2)
  cs.lineTo(CW / 2, CD / 2)
  cs.lineTo(-CW / 2, CD / 2)
  cs.closePath()
  const circ = (x: number, y: number, r: number) => {
    const p = new THREE.Path()
    p.absarc(x, y, r, 0, Math.PI * 2, true)
    return p
  }
  const slot = new THREE.Path()
  slot.moveTo(-54, -4)
  slot.lineTo(-38, -4)
  slot.lineTo(-38, 4)
  slot.lineTo(-54, 4)
  slot.closePath()
  cs.holes.push(circ(-64, -18, 11), circ(-28, 18, 11), slot)
  corners.forEach(([x, z]) => cs.holes.push(circ(x, -z, 2.5)))
  const cg = new THREE.ExtrudeGeometry(cs, { depth: CT, bevelEnabled: false, curveSegments: 24 })
  cg.rotateX(-Math.PI / 2)
  add(C, cg, M.cover, 0, CY, 0)

  /* Raspberry Pi 5 on the right half of the cover (85 x 56 mm board) */
  const P = G.pi,
    PX = 42,
    PY = CY + CT + 6
  ;[
    [-39, -24.5],
    [19, -24.5],
    [-39, 24.5],
    [19, 24.5],
  ].forEach(([x, z]) => {
    cylY(P, 3, 6, PX + x!, CY + CT + 3, z!, M.gold, 6)
    cylY(P, 1.6, 1.4, PX + x!, PY + 2.3, z!, M.steel, 12)
  })
  box(P, 85, 1.6, 56, PX, PY + 0.8, 0, M.pcb)
  const pt = PY + 1.6
  box(P, 21, 13, 16, PX + 31, pt + 6.5, -19, M.steel) // Ethernet
  box(P, 21, 15.5, 13, PX + 31, pt + 7.7, -1, M.steel) // USB stack
  box(P, 21, 15.5, 13, PX + 31, pt + 7.7, 17, M.steel) // USB stack
  box(P, 51, 8.5, 5, PX - 9, pt + 4.2, -24.5, M.black) // GPIO header
  box(P, 20, 9, 20, PX - 6, pt + 4.5, 2, M.sink) // SoC heatsink
  box(P, 9, 3.4, 7.5, PX - 30, pt + 1.7, 26, M.steel) // USB-C power
  box(P, 7, 3, 6, PX - 18, pt + 1.5, 26, M.steel)
  box(P, 7, 3, 6, PX - 6, pt + 1.5, 26, M.steel) // micro HDMI
  box(P, 10, 3, 22, PX - 39, pt + 1.5, -6, M.black) // camera/display connector
  box(P, 10, 6, 6, PX + 10, pt + 3, -8, M.black) // RAM/PMIC area marker

  /* small control box with two push buttons beside the Pi */
  const Bx = G.buttons,
    BB = CY + CT
  box(Bx, 34, 14, 18, PX, BB + 7, -40, M.dark)
  ;(
    [
      [-8, 0xc0392b],
      [8, 0x27ae60],
    ] as const
  ).forEach(([dx, c]) => {
    cylY(Bx, 4.5, 2, PX + dx, BB + 15, -40, M.steel, 24)
    cylY(Bx, 3.5, 3, PX + dx, BB + 16.5, -40, mat(c, 0.4), 24)
  })

  /* open-top rectangular tray hopper with a lip and sloped floor, feeding the belt at the left end */
  const Hp = G.hopper
  box(Hp, 34, 24, 34, -125, 112, 0)
  ;[-1, 1].forEach((s) => {
    box(Hp, 2, 26, 60, -125 + s * 16, 137, 0) // end walls
    box(Hp, 34, 26, 2, -125, 137, s * 31) // side walls
    box(Hp, 38, 2, 4, -125, 151, s * 31)
    box(Hp, 4, 2, 64, -125 + s * 18, 151, 0) // top lip
  })
  add(Hp, new THREE.BoxGeometry(32, 2, 60), M.dark, -125, 130, 0, [0, 0, -0.35]) // sloped floor
  /* vibrator motor on the side of the box below the hopper */
  box(Hp, 2, 22, 26, -143, 112, 0, M.dark) // mounting plate
  cylZ(Hp, 8, 22, -152, 112, 0, M.motor) // motor body
  cylZ(Hp, 1.5, 6, -152, 112, 14, M.steel, 12) // shaft
  add(Hp, new THREE.CylinderGeometry(7, 7, 4, 20, 1, false, 0, Math.PI), M.steel, -152, 112, 18, [Math.PI / 2, 0, 0]) // eccentric weight

  /* NIR and RGB cameras hanging under the cover, lenses facing down through the ports */
  const Cm = G.cameras
  const cam = (x: number, z: number, glass: THREE.Material) => {
    box(Cm, 25, 1.6, 24, x, CY - 9, z, M.pcb)
    cylY(Cm, 8, 7, x, CY - 13.3, z, M.black, 28)
    cylY(Cm, 5.5, 0.6, x, CY - 17, z, glass, 28)
    ;[
      [-10, -9.5],
      [10, -9.5],
      [-10, 9.5],
      [10, 9.5],
    ].forEach(([dx, dz]) => cylY(Cm, 1.5, 8.2, x + dx!, CY - 4.1, z + dz!, M.gold, 10))
  }
  cam(-64, 18, mat(0x1b2a4a, 0.1, 0.5)) // RGB camera
  cam(-28, -18, mat(0x6b1216, 0.1, 0.5)) // NIR camera
  const rb = mat(0xc08a3e, 0.5, 0.2) // ribbon cables
  box(Cm, 6, 0.4, 18, -64, CY - 2, 9, rb)
  box(Cm, 18, 0.4, 6, -55, CY - 2, 0, rb)
  box(Cm, 6, 0.4, 18, -28, CY - 2, -9, rb)
  box(Cm, 18, 0.4, 6, -37, CY - 2, 0, rb)
  box(Cm, 6, CT + 4, 0.4, -46, CY + 1, 0, rb)
  box(Cm, 48, 0.4, 6, -22, CY + CT + 0.3, 0, rb)

  /* screen on the back wall of the box */
  const Sc = G.screen
  box(Sc, 121, 76, 6, 0, TOP + H / 2, -D / 2 - 3)
  box(Sc, 112, 64, 0.8, 0, TOP + H / 2, -D / 2 - 6.3, M.panel)

  /* ---- controls ---- */
  const lift: Record<Name, number> = { base: 0, belt: 0, enclosure: 25, cover: 70, cameras: 70, pi: 130, screen: 0, hopper: 50, drive: 0, buttons: 130 }
  const shiftX: Partial<Record<Name, number>> = { hopper: -70, drive: 60 }
  const shiftZ: Partial<Record<Name, number>> = { screen: -70 }
  let exploded = false
  let k = 0
  let active = true
  let frame = 0

  const resize = () => {
    const w = canvas.clientWidth,
      h = canvas.clientHeight
    if (!w || !h) return
    renderer.setSize(w, h, false)
    camera.aspect = w / h
    camera.fov = w < h ? 62 : 40
    camera.updateProjectionMatrix()
  }
  const ro = new ResizeObserver(resize)
  ro.observe(canvas)
  resize()

  const tick = () => {
    frame = 0
    if (!active) return
    const goal = exploded ? 1 : 0
    k = opts.reducedMotion ? goal : k + (goal - k) * 0.12
    NAMES.forEach((n) => G[n].position.set((shiftX[n] ?? 0) * k, lift[n] * k, (shiftZ[n] ?? 0) * k))
    controls.update()
    renderer.render(scene, camera)
    frame = requestAnimationFrame(tick)
  }
  tick()

  return {
    setVisible: (g, v) => {
      G[g].visible = v
    },
    setExploded: (on) => {
      exploded = on
    },
    setWireframe: (on) =>
      meshes.forEach((m) => {
        ;(m.material as THREE.MeshStandardMaterial).wireframe = on
        if (m.userData.edge) (m.userData.edge as THREE.LineSegments).visible = !on
      }),
    setAutoRotate: (on) => {
      controls.autoRotate = on
    },
    zoom: (factor) => {
      const offset = camera.position.clone().sub(controls.target)
      const len = THREE.MathUtils.clamp(offset.length() * factor, controls.minDistance, controls.maxDistance)
      camera.position.copy(controls.target).add(offset.setLength(len))
      controls.update()
    },
    reset: () => {
      camera.position.copy(HOME)
      controls.target.copy(TARGET)
      controls.update()
    },
    setWheelZoom: (on) => {
      controls.enableZoom = on
    },
    setActive: (on) => {
      if (on === active) return
      active = on
      if (on && !frame) tick()
    },
    dispose: () => {
      active = false
      cancelAnimationFrame(frame)
      ro.disconnect()
      controls.dispose()
      geometries.forEach((g) => g.dispose())
      materials.forEach((m) => m.dispose())
      renderer.dispose()
    },
  }
}

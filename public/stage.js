// The 3D theatre: Gus in his trunk, the player's mirror, the audience and the tomatoes.
import * as THREE from 'three'
import { RoundedBoxGeometry } from './vendor/RoundedBoxGeometry.js'

const TOMATO = '#b3140b', GOLD = '#d99a1c', CREAM = '#fff1d2', NIGHT = '#160c20', TEAL = '#0e6158'
const SHOTS = { gus: { x: -2.15, y: 3.2, w: 4.4, h: 5.7 }, duo: { x: 0.1, y: 3.15, w: 10.4, h: 5.9 } }
const FOV = 26, FRONT = Math.PI / 2
const calm = matchMedia('(prefers-reduced-motion: reduce)')

const paint = (color, extra) => new THREE.MeshPhysicalMaterial({ color, roughness: 0.42, clearcoat: 0.55, clearcoatRoughness: 0.3, ...extra })
const cloth = (color, extra) => new THREE.MeshPhysicalMaterial({ color, roughness: 0.92, sheen: 1, sheenRoughness: 0.45, sheenColor: new THREE.Color(color).lerp(new THREE.Color('#fff'), 0.35), ...extra })
const brass = new THREE.MeshStandardMaterial({ color: '#c8923a', metalness: 0.9, roughness: 0.32 })

function mesh(geometry, material, x = 0, y = 0, z = 0) {
  const object = new THREE.Mesh(geometry, material)
  object.position.set(x, y, z)
  object.castShadow = object.receiveShadow = true
  return object
}

function drawing(width, height, draw) {
  const canvas = Object.assign(document.createElement('canvas'), { width, height })
  draw(canvas.getContext('2d'), width, height)
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  texture.anisotropy = 8
  return texture
}

// Builds a surface from a function of u and v, both 0 to 1.
function surface(point, columns, rows) {
  const geometry = new THREE.PlaneGeometry(1, 1, columns, rows), position = geometry.attributes.position, at = new THREE.Vector3()
  for (let i = 0; i < position.count; i++) {
    point(position.getX(i) + 0.5, position.getY(i) + 0.5, at)
    position.setXYZ(i, at.x, at.y, at.z)
  }
  geometry.computeVertexNormals()
  return geometry
}

const onHead = (side, down, radius = 1) => new THREE.Vector3(Math.sin(side) * Math.sin(down), Math.cos(down), Math.cos(side) * Math.sin(down)).multiplyScalar(radius)
const facePatch = (radius, width, top, bottom) => new THREE.SphereGeometry(radius, 48, 32, FRONT - width / 2, width, top, bottom - top)
const strip = (points, thickness, material) => mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points), 32, thickness, 12), material)
const across = (from, to, down, radius) => Array.from({ length: 9 }, (_, i) => onHead(from + (to - from) * i / 8, down(i / 4 - 1), radius))

function limb(from, to, radius, material) {
  const a = new THREE.Vector3(...from), b = new THREE.Vector3(...to)
  const part = mesh(new THREE.CapsuleGeometry(radius, a.distanceTo(b), 8, 24), material)
  part.position.copy(a).lerp(b, 0.5)
  part.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.sub(a).normalize())
  return part
}

function grain(context, width, height, strength) {
  context.strokeStyle = `rgba(90, 40, 15, ${strength})`
  for (let i = 0; i < 130; i++) {
    const x = Math.random() * width, bend = Math.random() * 40 - 20
    context.lineWidth = 0.5 + Math.random() * 2.5
    context.beginPath()
    context.moveTo(x, 0)
    context.bezierCurveTo(x + bend, height / 3, x - bend, height * 2 / 3, x + bend / 2, height)
    context.stroke()
  }
}

function makeHead() {
  const head = new THREE.Group(), skull = new THREE.Group()
  skull.scale.set(1, 1.16, 0.98)
  head.add(skull)
  const skin = '#e2a271', dark = paint('#2b130d', { roughness: 0.3, clearcoat: 0.9 }), lip = paint('#b32a22')
  const wood = paint('#fff', { map: drawing(512, 512, (c, w, h) => { c.fillStyle = skin; c.fillRect(0, 0, w, h); grain(c, w, h, 0.07) }) })
  const face = paint('#fff', {
    map: drawing(2048, 1024, (c, w, h) => {
      c.fillStyle = skin
      c.fillRect(0, 0, w, h)
      grain(c, w, h, 0.07)
      for (const u of [0.25 - 0.088, 0.25 + 0.088]) {
        const blush = c.createRadialGradient(u * w, 0.585 * h, 8, u * w, 0.585 * h, 88)
        blush.addColorStop(0, 'rgba(214, 58, 38, .75)')
        blush.addColorStop(0.55, 'rgba(214, 58, 38, .42)')
        blush.addColorStop(1, 'rgba(214, 58, 38, 0)')
        c.fillStyle = blush
        c.fillRect(0, 0, w, h)
      }
    }),
  })
  skull.add(mesh(new THREE.SphereGeometry(1, 96, 64), face))

  // The jaw is a slice of the head that slides over a dark mouth, like a real ventriloquist's figure.
  const mouth = new THREE.MeshStandardMaterial({ color: '#1a0508', roughness: 0.9 })
  skull.add(mesh(facePatch(1.006, 1.0, 1.86, 2.8), mouth))
  skull.add(mesh(facePatch(1.016, 0.78, 1.9, 2.02), paint('#fff6e2', { roughness: 0.25 })))
  skull.add(strip(across(-0.5, 0.5, u => 1.885 + 0.03 * u * u - 0.008 * Math.cos(u * 6) * (1 - u * u), 1.02), 0.045, lip))
  const jaw = new THREE.Group()
  jaw.add(mesh(facePatch(1.04, 0.9, 1.985, 2.85), wood), strip(across(-0.43, 0.43, () => 1.985, 1.03), 0.05, lip))
  for (const side of [-0.45, 0.45]) jaw.add(strip(Array.from({ length: 6 }, (_, i) => onHead(side, 1.985 + i * 0.16, 1.02)), 0.022, wood))
  skull.add(jaw)

  const eyeMap = drawing(1024, 512, (c, w, h) => {
    c.fillStyle = '#fffaf0'
    c.fillRect(0, 0, w, h)
    const dot = (radius, color, dx = 0, dy = 0) => { c.fillStyle = color; c.beginPath(); c.arc(w / 4 + dx, h / 2 + dy, radius, 0, 7); c.fill() }
    dot(92, '#0b3a36'); dot(82, '#1d8f82'); dot(46, '#0a0a0f'); dot(17, '#fff', -28, -32)
  })
  const eyes = [], lids = [], brows = new THREE.Group()
  for (const side of [-0.37, 0.37]) {
    const socket = new THREE.Group()
    socket.position.copy(onHead(side, 1.4, 0.87))
    const eye = mesh(new THREE.SphereGeometry(0.27, 48, 32), paint('#fff', { map: eyeMap, roughness: 0.12, clearcoat: 1 }))
    const lid = mesh(new THREE.SphereGeometry(0.29, 48, 24, 0, Math.PI * 2, 0, Math.PI / 2), wood)
    lid.material = wood.clone()
    lid.material.side = THREE.DoubleSide
    socket.add(eye, lid)
    skull.add(socket)
    eyes.push(eye)
    lids.push(lid)
    const inner = side * 0.42, outer = side * 1.72
    brows.add(strip(across(inner, outer, u => 1.02 - 0.07 * (1 - u * u) + 0.05 * u, 1.03), 0.058, dark))
  }
  skull.add(brows)
  const nose = mesh(new THREE.SphereGeometry(0.19, 32, 24), paint('#d97f52'))
  nose.position.copy(onHead(0, 1.64, 1.06))
  nose.scale.set(1, 0.92, 1.15)
  skull.add(nose)
  for (const side of [-1, 1]) {
    const ear = mesh(new THREE.SphereGeometry(0.27, 32, 24), wood, side * 1.0, -0.02, -0.02)
    ear.scale.set(0.42, 1, 0.78)
    const hollow = mesh(new THREE.SphereGeometry(0.15, 24, 16), paint('#c47a4d'), side * 1.085, -0.01, 0.07)
    hollow.scale.set(0.3, 1, 0.8)
    skull.add(ear, hollow)
  }

  const hair = new THREE.Group()
  hair.rotation.x = -0.46
  const edge = 1.24
  const rim = mesh(new THREE.TorusGeometry(1.06 * Math.sin(edge), 0.055, 16, 80), dark, 0, 1.06 * Math.cos(edge), 0)
  rim.rotation.x = Math.PI / 2
  hair.add(mesh(new THREE.SphereGeometry(1.08, 64, 32, 0, Math.PI * 2, 0, edge), dark), rim)
  skull.add(hair)
  // Carved locks swept across from a side parting.
  for (let i = 0; i < 6; i++) {
    const t = i / 5, lock = []
    for (let k = 0; k <= 8; k++) {
      const s = k / 8
      lock.push(onHead(-0.62 + s * (1.5 + 0.1 * i), 0.76 - t * 0.55 - 0.16 * Math.sin(s * Math.PI) + s * 0.18, 1.07 + 0.13 * Math.sin(s * Math.PI) * (1 - t * 0.5)))
    }
    skull.add(strip(lock, 0.115 - 0.008 * i, dark))
  }
  return { head, jaw, eyes, lids, brows }
}

function makeGus() {
  const gus = new THREE.Group(), body = new THREE.Group(), parts = makeHead()
  const suitMap = drawing(256, 256, (c, w, h) => {
    c.fillStyle = TEAL; c.fillRect(0, 0, w, h)
    c.fillStyle = 'rgba(4, 40, 38, .55)'; c.fillRect(0, 0, w / 2, h); c.fillRect(0, 0, w, h / 2)
    c.fillStyle = 'rgba(240, 180, 60, .75)'; c.fillRect(w * 0.74, 0, 5, h); c.fillRect(0, h * 0.74, w, 5)
  })
  suitMap.wrapS = suitMap.wrapT = THREE.RepeatWrapping
  const suit = cloth('#fff', { map: suitMap, sheenColor: new THREE.Color('#3f8f86'), sheen: 0.5 })
  const sleeve = suit.clone()
  suitMap.repeat.set(9, 3)
  sleeve.map = suitMap.clone()
  sleeve.map.repeat.set(3, 2)

  const radius = y => y < 1.1 ? 0.94 + 0.1 * y : 0.3 + 0.75 * Math.sqrt(Math.max(0, 1 - ((y - 1.1) / 0.58) ** 2))
  const chest = (angle, y, lift, at) => at.set(Math.sin(angle) * (radius(y) + lift), y, Math.cos(angle) * (radius(y) + lift) * 0.68)
  const wrap = (left, right, from, to, lift, material) => mesh(surface((u, v, at) => { const y = from + v * (to - from); chest(left(y) + u * (right(y) - left(y)), y, lift, at) }, 48, 48), material)
  body.add(wrap(() => -Math.PI, () => Math.PI, 0, 1.679, 0, suit))
  const open = y => 0.03 + 0.62 * Math.max(0, (y - 0.25) / 1.4) ** 1.2
  body.add(wrap(y => -open(y), open, 0.25, 1.66, 0.012, cloth(CREAM)))
  const lapel = cloth('#0a3f3a', { side: THREE.DoubleSide })
  const flare = y => open(y) + 0.3 * Math.sin(Math.PI * Math.min(1, Math.max(0, (y - 0.25) / 1.45))) ** 0.7
  body.add(wrap(open, flare, 0.25, 1.62, 0.05, lapel), wrap(y => -flare(y), y => -open(y), 0.25, 1.62, 0.05, lapel))
  body.add(mesh(new THREE.CylinderGeometry(0.27, 0.3, 0.5, 32), paint('#d99766'), 0, 1.8, 0))
  body.add(mesh(new THREE.TorusGeometry(0.33, 0.09, 16, 40).rotateX(FRONT), cloth(CREAM), 0, 1.68, 0))
  for (const y of [0.5, 0.85]) body.add(mesh(new THREE.SphereGeometry(0.045, 16, 12), brass, 0, y, radius(y) * 0.68 + 0.03))

  const red = cloth(TOMATO, { roughness: 0.55 }), tie = new THREE.Group()
  tie.position.set(0, 1.6, 0.5)
  for (const side of [-1, 1]) {
    const wing = mesh(new THREE.ConeGeometry(0.27, 0.56, 40), red, side * 0.27, 0, 0)
    wing.rotation.z = side * FRONT
    wing.scale.z = 0.45
    tie.add(wing)
  }
  tie.add(mesh(new RoundedBoxGeometry(0.17, 0.2, 0.2, 4, 0.06), red, 0, 0, 0.04))
  body.add(tie)

  const hand = paint('#dd9c6b')
  for (const side of [-1, 1]) {
    body.add(limb([side * 1.0, 1.2, 0], [side * 1.32, 0.45, 0.3], 0.25, sleeve), limb([side * 1.32, 0.45, 0.3], [side * 1.02, 0.2, 0.86], 0.22, sleeve))
    body.add(limb([side * 1.0, 0.18, 0.9], [side * 0.97, 0.16, 0.97], 0.235, cloth(CREAM)))
    body.add(mesh(new THREE.SphereGeometry(0.2, 24, 16), hand, side * 0.94, 0.13, 1.08))
    for (let f = 0; f < 4; f++) body.add(limb([side * (0.8 + f * 0.095), 0.14, 1.16], [side * (0.8 + f * 0.095), -0.12, 1.2], 0.052, hand))
  }
  body.position.y = 1.5
  parts.head.position.y = 3.12
  body.add(parts.head)
  gus.add(body)

  const leather = new THREE.MeshPhysicalMaterial({ color: '#6b2f1b', roughness: 0.6, clearcoat: 0.25, clearcoatRoughness: 0.5 })
  gus.add(mesh(new RoundedBoxGeometry(3.3, 1.5, 2.1, 5, 0.09), leather, 0, 0.75, 0))
  const lid = mesh(new RoundedBoxGeometry(3.3, 1.9, 0.4, 5, 0.09), leather, 0, 2.25, -1.25)
  lid.rotation.x = -0.24
  const lining = mesh(new RoundedBoxGeometry(3.0, 1.6, 0.05, 3, 0.02), cloth('#7c1f2b'), 0, 0, 0.2)
  lid.add(lining)
  gus.add(lid)
  for (const x of [-1.12, 1.12]) {
    gus.add(mesh(new RoundedBoxGeometry(0.22, 1.52, 2.14, 3, 0.03), new THREE.MeshStandardMaterial({ color: '#3b1810', roughness: 0.7 }), x, 0.75, 0))
    gus.add(mesh(new RoundedBoxGeometry(0.3, 0.22, 0.08, 3, 0.03), brass, x, 1.02, 1.09))
  }
  for (const x of [-1.6, 1.6]) for (const y of [0.1, 1.4]) gus.add(mesh(new THREE.SphereGeometry(0.13, 20, 16), brass, x, y, 1.0))
  const label = drawing(768, 384, (c, w, h) => {
    c.fillStyle = '#6b2f1b'; c.fillRect(0, 0, w, h)
    c.fillStyle = '#f3c667'; c.font = '250px Shrikhand, serif'; c.textAlign = 'center'; c.textBaseline = 'middle'
    c.fillText('Gus', w / 2, h / 2 + 14)
  })
  gus.add(mesh(new THREE.PlaneGeometry(1.7, 0.85), new THREE.MeshStandardMaterial({ map: label, roughness: 0.6 }), 0, 0.72, 1.056))
  gus.position.set(-2.15, 0, 0)
  return { gus, body, ...parts }
}

const glowMap = () => drawing(128, 128, (c, w) => {
  const g = c.createRadialGradient(w / 2, w / 2, 2, w / 2, w / 2, w / 2)
  g.addColorStop(0, 'rgba(255,255,255,.9)'); g.addColorStop(0.25, 'rgba(255,255,255,.28)'); g.addColorStop(1, 'rgba(255,255,255,0)')
  c.fillStyle = g; c.fillRect(0, 0, w, w)
})

function makeMirror(video) {
  const mirror = new THREE.Group(), frame = paint('#7c1f2b', { roughness: 0.35, clearcoat: 0.9 }), glow = glowMap(), bulbs = []
  mirror.add(mesh(new RoundedBoxGeometry(5.1, 4.1, 0.3, 6, 0.14), frame))
  mirror.add(mesh(new RoundedBoxGeometry(4.2, 3.2, 0.1, 4, 0.05), brass, 0, 0, 0.13))
  const standIn = Object.assign(document.createElement('canvas'), { width: 640, height: 480 })
  const standInMap = new THREE.CanvasTexture(standIn), videoMap = new THREE.VideoTexture(video)
  standInMap.colorSpace = videoMap.colorSpace = THREE.SRGBColorSpace
  const glass = new THREE.Mesh(new THREE.PlaneGeometry(4, 3), new THREE.MeshBasicMaterial({ map: standInMap, toneMapped: false }))
  glass.position.z = 0.19
  mirror.add(glass)
  const add = (x, y, level) => {
    const bulb = mesh(new THREE.SphereGeometry(0.125, 24, 16), new THREE.MeshStandardMaterial({ color: '#fff3dc', roughness: 0.2, emissive: '#ffb95a' }), x, y, 0.26)
    const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glow, color: '#ffb95a', blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }))
    halo.scale.setScalar(1.0)
    halo.position.set(x, y, 0.42)
    mirror.add(bulb, halo, mesh(new THREE.CylinderGeometry(0.1, 0.13, 0.1, 20).rotateX(FRONT), brass, x, y, 0.17))
    bulbs.push({ bulb, halo, level })
  }
  for (let i = 0; i < 5; i++) for (const side of [-1, 1]) add(side * 2.32, -1.6 + i * 0.8, i / 9)
  for (let i = 0; i < 5; i++) add(-1.55 + i * 0.775, 1.82, (9 - Math.abs(i - 2) * 1.6) / 9.5)
  for (const x of [-1.7, 1.7]) mirror.add(mesh(new THREE.CylinderGeometry(0.1, 0.1, 1.4, 20), brass, x, -2.6, 0), mesh(new RoundedBoxGeometry(0.9, 0.16, 1.3, 4, 0.06), frame, x, -3.22, 0))
  mirror.position.set(2.75, 3.3, -0.2)
  mirror.rotation.y = -0.1
  return { mirror, glass, bulbs, standIn, standInMap, videoMap }
}

function makeRoom(scene) {
  const folds = (width, height, count, depth) => surface((u, v, at) => {
    const wave = Math.sin(u * count * Math.PI * 2) + 0.35 * Math.sin(u * count * 4.7 + 1)
    at.set((u - 0.5) * width, v * height, wave * depth * (1.15 - 0.4 * v))
  }, 500, 6)
  const velvet = new THREE.MeshStandardMaterial({ color: '#e0a526', roughness: 0.85 })
  scene.add(mesh(folds(34, 17, 27, 0.26), velvet, 0, 0, -3.6))
  const floor = mesh(new THREE.PlaneGeometry(40, 16), new THREE.MeshStandardMaterial({
    roughness: 0.45,
    map: drawing(2048, 1024, (c, w, h) => {
      for (let i = 0; i < 32; i++) {
        c.fillStyle = `hsl(${18 + Math.random() * 6}, 55%, ${26 + Math.random() * 9}%)`
        c.fillRect(i * w / 32, 0, w / 32, h)
        c.fillStyle = 'rgba(10, 3, 5, .7)'
        c.fillRect(i * w / 32, 0, 3, h)
        c.fillRect(i * w / 32, Math.random() * h, w / 32, 3)
      }
    }),
  }), 0, 0, 2)
  floor.rotation.x = -FRONT
  scene.add(floor)
}

function splatShape() {
  const points = [], lobes = 9
  for (let i = 0; i < lobes * 2; i++) {
    const angle = (i + Math.random() * 0.5) / (lobes * 2) * Math.PI * 2, r = i % 2 ? 0.5 + Math.random() * 0.08 : 0.66 + Math.random() * 0.3
    points.push(new THREE.Vector2(Math.cos(angle) * r, Math.sin(angle) * r))
  }
  const shape = new THREE.Shape()
  shape.setFromPoints(new THREE.SplineCurve([...points, points[0]]).getPoints(140))
  return new THREE.ExtrudeGeometry(shape, { depth: 0.02, bevelEnabled: true, bevelSize: 0.05, bevelThickness: 0.06, bevelSegments: 5 })
}

export async function createStage(canvas, video, labels) {
  await document.fonts.load('250px Shrikhand', 'Gus')
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' })
  let sharpness = Math.min(devicePixelRatio, 1.25)
  renderer.setPixelRatio(sharpness)
  renderer.toneMapping = THREE.ACESFilmicToneMapping
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = THREE.PCFSoftShadowMap

  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(FOV, 1, 0.1, 80)
  scene.background = new THREE.Color(NIGHT)
  makeRoom(scene)
  const { gus, body, head, jaw, eyes, lids, brows } = makeGus()
  const { mirror, glass, bulbs, standIn, standInMap, videoMap } = makeMirror(video)
  scene.add(gus, mirror, camera)

  // A few glowing panels give the varnish and brass something to reflect.
  const softboxes = new THREE.Scene()
  for (const [x, y, z, w, h, color, power] of [[-5, 6, 5, 5, 3, '#ffe2b0', 9], [6, 4, 4, 2, 5, '#ffd0a0', 5], [0, 6, -7, 12, 2, '#ff9d5c', 2]]) {
    const panel = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(power), side: THREE.DoubleSide }))
    panel.position.set(x, y, z)
    panel.lookAt(0, 0, 0)
    softboxes.add(panel)
  }
  scene.environment = new THREE.PMREMGenerator(renderer).fromScene(softboxes, 0.03).texture
  scene.environmentIntensity = 0.35

  const spot = (from, to, angle, power, color, shadow) => {
    const light = new THREE.SpotLight(color, power, 0, angle, 0.28)
    light.position.set(...from)
    light.target.position.set(...to)
    light.castShadow = shadow
    light.shadow.mapSize.setScalar(1024)
    light.shadow.bias = -0.0004
    light.shadow.normalBias = 0.03
    light.shadow.radius = 5
    scene.add(light, light.target)
    return light
  }
  spot([-6.5, 9, 12], [-2.15, 3.2, 0], 0.24, 1050, '#ffe6bd', true)
  const mirrorLight = spot([7, 9.5, 12], [2.75, 3.1, 0], 0.27, 700, '#ffdcae', true)
  mirrorLight.shadow.autoUpdate = false // The mirror never moves, so one shadow drawing is enough.
  mirrorLight.shadow.needsUpdate = true
  scene.add(new THREE.HemisphereLight('#c79a8a', '#3a1510', 0.5))
  const bulbLight = new THREE.PointLight('#ffb95a', 14, 9)
  bulbLight.position.set(2.4, 3.6, 1.6)
  scene.add(bulbLight)

  const crowdGroup = new THREE.Group(), people = [], shadow = new THREE.MeshBasicMaterial({ color: '#0a0510' })
  for (let i = 0; i < 26; i++) {
    const person = new THREE.Group(), size = 0.9 + Math.random() * 0.25
    person.add(new THREE.Mesh(new THREE.SphereGeometry(0.105 * size, 24, 16), shadow))
    const shoulders = new THREE.Mesh(new THREE.SphereGeometry(0.2 * size, 24, 16), shadow)
    shoulders.scale.set(1, 0.8, 0.5)
    shoulders.position.y = -0.22 * size
    person.add(shoulders)
    person.position.x = (i - 12.5) * 0.34 + Math.random() * 0.06
    person.userData = { phase: Math.random() * 6, height: Math.random() * 0.05 }
    crowdGroup.add(person)
    people.push(person)
  }
  crowdGroup.position.z = -5
  camera.add(crowdGroup)

  const splats = new THREE.Group(), juice = paint(TOMATO, { roughness: 0.18, clearcoat: 1, clearcoatRoughness: 0.08 }), flying = []
  mirror.add(splats)
  function splat(spot) {
    const mark = mesh(splatShape(), juice)
    mark.position.copy(spot)
    mark.rotation.z = Math.random() * 6
    const size = 0.72 + Math.random() * 0.22
    mark.userData = { size, born: performance.now() }
    mark.scale.set(size, size, 1)
    splats.add(mark)
    for (let i = 0; i < 3; i++) {
      const drip = mesh(new THREE.CapsuleGeometry(0.045 + Math.random() * 0.03, 1, 6, 12).translate(0, -0.5, 0), juice)
      drip.position.set(spot.x + (i - 1) * 0.24 + Math.random() * 0.1, spot.y - 0.2, spot.z + 0.03)
      drip.scale.set(1, 0.01, 0.5)
      drip.userData = { born: performance.now(), drip: 0.35 + Math.random() * 0.5 }
      splats.add(drip)
    }
  }

  const goal = new THREE.Vector3(0, 3, 20), point = new THREE.Vector3()
  let shot = 'gus', panel = null, jawGoal = 0, jawNow = 0, lipLevel = null, shockUntil = 0, crowdMood = null, crowdUntil = 0, nextBlink = 1500, placed = false

  // Frames the subject in whatever part of the window the text leaves free.
  function reframe() {
    const width = innerWidth, height = innerHeight, box = panel.getBoundingClientRect(), beside = box.width < width * 0.6 && box.height > 0 && shot === 'gus'
    const x0 = beside ? box.right / width : 0, y1 = beside ? 0.94 : Math.max(0.3, box.top / height), y0 = 0.05
    const subject = SHOTS[shot], aspect = width / height
    const tall = Math.max(subject.h / (y1 - y0), subject.w / ((1 - x0) * aspect))
    goal.set(subject.x - ((x0 + 1) / 2 - 0.5) * tall * aspect, subject.y + ((y0 + y1) / 2 - 0.5) * tall, tall / 2 / Math.tan(THREE.MathUtils.degToRad(FOV / 2)))
    renderer.setSize(width, height, false)
    camera.aspect = aspect
    camera.updateProjectionMatrix()
    if (!placed || calm.matches) camera.position.copy(goal)
    placed = true
  }
  addEventListener('resize', reframe)

  const pin = (label, object, x, y, z, edge = 0, ceiling = 0) => {
    point.set(x, y, z)
    object.localToWorld(point).project(camera)
    label.style.left = `${Math.max(edge, (point.x + 1) * innerWidth / 2)}px`
    label.style.top = `${Math.max(ceiling, (1 - point.y) * innerHeight / 2)}px`
  }

  let before = performance.now(), slow = 0
  renderer.setAnimationLoop(() => {
    const now = performance.now()
    // Thirty drawings a second leave room for the camera, whose frames matter more than the scenery.
    if (now - before < 30) return
    slow = now - before > 45 ? slow + 1 : Math.max(0, slow - 0.25)
    if (slow > 12 && sharpness > 0.75) {
      slow = 0
      renderer.setPixelRatio(sharpness = Math.max(0.75, sharpness - 0.25))
    }
    const step = Math.min(0.05, (now - before) / 1000), s = now / 1000, still = calm.matches
    before = now
    camera.position.lerp(goal, 1 - Math.exp(-step * 3.2))
    jawNow += (jawGoal - jawNow) * (1 - Math.exp(-step * 32))
    jaw.rotation.x = jawNow * 0.34
    const shocked = now < shockUntil
    body.rotation.z = still ? 0 : Math.sin(s * 0.9) * 0.018
    head.rotation.set(still ? 0 : Math.sin(s * 0.7) * 0.025 - jawNow * 0.05, shocked ? 0.38 : still ? 0 : Math.sin(s * 0.43) * 0.12, still ? 0 : Math.sin(s * 0.61) * 0.035)
    const look = shocked ? 0.5 : still ? 0 : Math.round(Math.sin(s * 0.5) * 1.4) * 0.22
    for (const eye of eyes) eye.rotation.y += (look - eye.rotation.y) * 0.25
    if (now > nextBlink + 130) nextBlink = now + 1800 + Math.random() * 3200
    const lid = now > nextBlink ? 1.05 : shocked ? -0.75 : -0.5
    for (const eyelid of lids) eyelid.rotation.x += (lid - eyelid.rotation.x) * 0.5
    brows.position.y += ((shocked ? 0.13 : 0) - brows.position.y) * 0.3

    const caught = lipLevel !== null && lipLevel >= 2 / 3
    for (const { bulb, halo, level } of bulbs) {
      const lit = lipLevel === null || caught || level < lipLevel * 1.4
      bulb.material.emissive.set(caught ? '#ff1e0a' : '#ffb95a')
      bulb.material.emissiveIntensity = lit ? 2.4 : 0.04
      halo.material.color.set(caught ? '#ff2a12' : '#ffb95a')
      halo.material.opacity = lit ? 0.75 : 0
    }
    bulbLight.color.set(caught ? '#ff2a12' : '#ffb95a')

    const floorLine = -5 * Math.tan(THREE.MathUtils.degToRad(FOV / 2)), mood = now < crowdUntil ? crowdMood : null
    for (const person of people) {
      const { phase, height } = person.userData
      const lift = still ? 0 : mood === 'cheer' ? Math.abs(Math.sin(s * 11 + phase)) * 0.09 : Math.sin(s * 0.8 + phase) * 0.006
      person.position.y = floorLine + 0.02 + height + lift
      person.rotation.z = !still && mood === 'boo' ? Math.sin(s * 9 + phase) * 0.16 : 0
    }

    for (const thrown of [...flying]) {
      const t = Math.min(1, (now - thrown.born) / 420)
      thrown.tomato.position.lerpVectors(thrown.from, thrown.to, t)
      thrown.tomato.position.y += Math.sin(t * Math.PI) * 0.9
      thrown.tomato.rotation.set(t * 9, t * 5, 0)
      if (t < 1) continue
      scene.remove(thrown.tomato)
      flying.splice(flying.indexOf(thrown), 1)
      if (!thrown.cancelled) splat(thrown.spot)
    }
    for (const mark of splats.children) {
      const { born, size, drip } = mark.userData, age = (now - born) / 1000
      if (size) mark.scale.setScalar(size * (still ? 1 : 1 + 0.5 * Math.exp(-age * 9) * Math.cos(age * 26))).setZ(1)
      else mark.scale.y = drip * (still ? 1 : 1 - Math.exp(-age * 0.9)) + 0.01
    }
    pin(labels.bubble, head, -1.12, 0.62, 0, labels.bubble.offsetWidth + 16, labels.bubble.offsetHeight + 60)
    pin(labels.hint, mirror, 0, -1.5, 0.2)
    renderer.render(scene, camera)
  })

  const tomatoBody = new THREE.SphereGeometry(0.34, 32, 24).scale(1, 0.85, 1), leaf = new THREE.ConeGeometry(0.2, 0.12, 5), green = paint('#2f7d32')
  return {
    frame(name, element) { shot = name; panel = element; reframe() },
    jaw(open) { jawGoal = open },
    lips(level) { lipLevel = level },
    useCamera() {
      glass.material.map = videoMap
      glass.scale.x = -1
      glass.material.side = THREE.DoubleSide
      glass.material.needsUpdate = true
    },
    // Practice mode has no camera, so a drawn face shows what the keys are doing.
    drawFace(open) {
      const c = standIn.getContext('2d')
      c.fillStyle = '#2b1a3d'; c.fillRect(0, 0, 640, 480)
      c.fillStyle = CREAM; c.beginPath(); c.ellipse(320, 235, 128, 158, 0, 0, 7); c.fill()
      c.fillStyle = NIGHT
      for (const x of [272, 368]) { c.beginPath(); c.arc(x, 205, 13, 0, 7); c.fill() }
      c.beginPath(); c.ellipse(320, 305, 42, 4 + open * 34, 0, 0, 7); c.fill()
      standInMap.needsUpdate = true
    },
    tomato() {
      const angle = Math.random() * Math.PI * 2 // Lands around the edge so the player's mouth stays visible.
      const landing = new THREE.Vector3(Math.cos(angle) * 1.45, Math.sin(angle) * 0.95, 0.2)
      shockUntil = performance.now() + 900
      if (calm.matches) return splat(landing)
      const tomato = new THREE.Group()
      tomato.add(mesh(tomatoBody, juice), mesh(leaf, green, 0, 0.3, 0))
      const from = camera.localToWorld(new THREE.Vector3(Math.random() * 2 - 1, -1.4, -5))
      scene.add(tomato)
      flying.push({ tomato, from, to: mirror.localToWorld(landing.clone()), spot: landing, born: performance.now() })
    },
    clear() {
      for (const thrown of flying) thrown.cancelled = true
      for (const mark of splats.children) mark.geometry.dispose()
      splats.clear()
    },
    crowd(mood) { crowdMood = mood; crowdUntil = performance.now() + 1800 },
  }
}

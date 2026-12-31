import * as T from 'three'
import { level, waterfallX, waterfallZ } from './faroe-water.js'
import { makeNoise } from './kit/textures.js'

const smooth = T.MathUtils.smoothstep
const mix = T.MathUtils.lerp
const bell = (x, r) => Math.exp(-((x / r) ** 2))
const noise = makeNoise(6204)
const n = (x, z) => noise(x, z) - 0.5

export const lightX = 0.495
export const lightZ = 0.148
export const archX = 0.74
export const archZ = 0.40
export const finX = 1.05
export const finZ = 0.11

// Gentle S-curve single-lane village road sweeping through Gásadalur toward the lower green slope.
export const faroeRoad = new T.CatmullRomCurve3([
  new T.Vector3(-0.92, 0.36, -0.05),
  new T.Vector3(-0.56, 0.35, 0.04),
  new T.Vector3(-0.30, 0.34, 0.07),
  new T.Vector3(-0.08, 0.33, 0.03),
  new T.Vector3(0.14, 0.36, -0.05),
  new T.Vector3(0.24, 0.40, -0.02),
], false, 'catmullrom', 0.45)

const roadSamples = Array.from({ length: 140 }, (_, i) => faroeRoad.getPointAt(i / 139))

export function surveyRoad(x, z) {
  if (x < -0.96 || x > 0.44 || z < -0.22 || z > 0.18) return null
  let best = null, bestD2 = Infinity
  for (let i = 0; i < roadSamples.length; i++) {
    const p = roadSamples[i]
    const d2 = (x - p.x) ** 2 + (z - p.z) ** 2
    if (d2 < bestD2) { bestD2 = d2; best = i }
  }
  const d = Math.sqrt(bestD2)
  if (d > 0.11) return null
  const u = best / (roadSamples.length - 1)
  const tan = faroeRoad.getTangentAt(u)
  const pt = roadSamples[best]
  // Signed offset (+ seaward/south-right)
  const side = (x - pt.x) * (-tan.z) + (z - pt.z) * tan.x
  return { u, offset: side, dist: d, y: pt.y }
}

// 360-degree closed Faroese coastline with Múlafossur cliff cove and Kallur cuesta spit.
export function distanceToSea(x, z) {
  const kallurTip = 0.25 * bell(z - 0.12, 0.22)
  const east = 0.38 + kallurTip + 0.18 * bell(z + 0.55, 0.34) + 0.22 * bell(z + 1.15, 0.45)
  const wfNotch = -0.028 * bell(x - waterfallX, 0.068)
  const bayCove = -0.068 * bell(x - 0.19, 0.17)
  const kallurSouth = 0.11 * bell(x - 0.48, 0.15)
  const south = 0.265 + wfNotch + bayCove + kallurSouth + 0.16 * smooth(-x, 0.45, 0.95) - 0.28 * smooth(-x, 1.05, 1.55)
  const west = -1.26 - 0.22 * bell(z + 0.38, 0.52)
  const north = -1.62 - 0.18 * bell(x + 0.12, 0.62)
  const a = x - east, b = z - south, c = west - x, e = north - z
  const d = Math.max(a, b, c, e) + 0.022 * bell(a - b, 0.08)
  const r = 1 + 0.72 * smooth(-z, 0.35, 1.15)
  return d + r * (0.048 * n(x * 6, z * 6) + 0.022 * n(x * 19, z * 19) + 0.011 * n(x * 52, z * 52))
}

// Footprint for offshore basalt arch (Drangarnir), shark-fin islet (Tindhólmur), and skerries so ocean surf rings them.
export function stackDistance(x, z) {
  const dArch = Math.hypot((x - archX) / 0.082, (z - archZ) / 0.052) * 0.065 - 0.058
  const finRx = (x - finX) * 0.85 + (z - finZ) * 0.52
  const finRz = -(x - finX) * 0.52 + (z - finZ) * 0.85
  const dFin = Math.hypot(finRx / 0.165, finRz / 0.092) * 0.11 - 0.105
  const s1 = Math.hypot(x - 0.46, z - 0.35) - 0.024
  const s2 = Math.hypot(x + 0.33, z - 0.34) - 0.022
  return Math.min(dArch, dFin, s1, s2)
}

function terrain(x, z, road, dist) {
  const s = -dist
  const north = smooth(-z, 0.20, 1.12)
  const valley = bell(x + 0.22, 0.45) * bell(z - 0.03, 0.26)

  // Árnafjall stepped basalt amphitheater mountain behind Gásadalur valley.
  const arna = 0.46 * bell(x + 0.18, 0.58) * bell(z + 0.78, 0.46)
    + 0.22 * bell(x - 0.24, 0.42) * bell(z + 0.88, 0.42)
    + 0.19 * bell(x + 0.68, 0.44) * bell(z + 0.62, 0.44)
  // Asymmetric tilted cuesta spur for Kalsoy / Kallur headland on the right:
  // gentle grassy inner flank (du < 0) snapping across a razor ridge into a sheer basalt face (du > 0).
  const spineX = 0.445 + 0.065 * Math.sin(z * 2.8 + 0.4)
  const du = x - spineX
  const cuestaFlank = du < 0 ? Math.exp(-(((Math.abs(du) / 0.28) ** 1.45))) : Math.exp(-(((du / 0.078) ** 2.1)))
  const cuesta = 0.195 * cuestaFlank * smooth(-z, -0.36, 0.05) * (1 - smooth(-z, 0.48, 0.96))

  const folds = 0.12 * n(x * 3.5, z * 3.2) + 0.068 * n(x * 7.5, z * 6.8) + 0.032 * n(x * 16, z * 15) + 0.014 * n(x * 36, z * 34)
  let h = 0.315 + arna + cuesta + 0.08 * smooth(-x, 0.45, 1.25) + folds * (0.20 + 0.58 * north)
  h = mix(h, 0.325 + 0.045 * smooth(-z, -0.2, 0.35) + folds * 0.11, 0.62 * valley)

  // Horizontal Paleogene basalt "traprock" benches along mid-to-upper slopes.
  const trapBand = smooth(h, 0.36, 0.80) * (1 - smooth(dist, -0.08, 0.02))
  h += 0.0075 * trapBand * Math.sin(h * 150 + 2.5 * n(x * 5, z * 5))

  // Múlafossur glacial stream gully feeding straight to the waterfall cliff lip.
  const streamX = waterfallX - 0.055 * smooth(-z, -0.15, 0.45)
  const inStream = bell(x - streamX, 0.034) * smooth(z, -0.45, -0.15) * (1 - smooth(z, waterfallZ + 0.008, waterfallZ + 0.032))
  h -= 0.018 * inStream

  // Keep Kallur lighthouse peak base tidy right on the cuesta crest.
  const lightFlat = 1 - smooth(Math.hypot(x - lightX, z - lightZ), 0.008, 0.022)
  h = mix(h, Math.max(h, 0.395), lightFlat * 0.65)

  // Flatten coastal single-lane road smoothly without carving a quarry wall at its eastern end.
  if (road) {
    const bridgeSpot = Math.hypot(x + 0.175, z - 0.055) < 0.036 ? 0.006 : 0
    const endFade = 1 - smooth(road.u, 0.72, 1.0)
    const influence = (1 - smooth(Math.max(Math.abs(road.offset), road.dist), 0.020, 0.060)) * smooth(s, 0.02, 0.055) * endFade
    h = mix(h, road.y - 0.002 + bridgeSpot, influence)
  }

  // Sheer vertical sea cliffs around Múlafossur and outer Kallur seaward face, gentle lush slope inside the bay cove.
  const sheerZones = Math.max(
    bell(x - waterfallX, 0.16) * smooth(z, 0.12, 0.28),
    smooth(x, 0.48, 0.62) * smooth(z, -0.35, 0.28)
  )
  const coveSlope = 0.125 * bell(x - 0.25, 0.20) * smooth(z, -0.16, 0.26)
  const edge = mix(0.058 + 0.044 * n(x * 4, z * 4) + 0.048 * smooth(-x, 0.85, 1.38) + coveSlope, 0.028, sheerZones)
  h = level + (h - level) * smooth(s, -0.008, edge)
  h += smooth(s, -0.006, 0.014) * (1 - smooth(s, 0.018, edge + 0.018)) * (0.022 * n(34 * x, 34 * z) + 0.009 * n(82 * x, 82 * z))

  return mix(Math.max(level + 0.018, h), 0.047, smooth(dist, -0.003, 0.036))
}

export function height(x, z) {
  return terrain(x, z, surveyRoad(x, z), distanceToSea(x, z))
}

function surfaceDetail() {
  const size = 256, data = new Uint8Array(size * size)
  for (let j = 0; j < size; j++) for (let i = 0; i < size; i++) {
    const v = 0.55 * noise(i / 14, j / 14, 16) + 0.28 * noise(i / 4, j / 4, 64) + 0.17 * noise(i * 0.75, j * 0.75, 192)
    data[j * size + i] = Math.min(255, Math.max(0, 255 * v))
  }
  const tex = new T.DataTexture(data, size, size, T.RedFormat)
  tex.wrapS = tex.wrapT = T.RepeatWrapping
  tex.generateMipmaps = true
  tex.minFilter = T.LinearMipmapLinearFilter
  tex.magFilter = T.LinearFilter
  tex.needsUpdate = true
  return tex
}

export function buildFaroeLand(parent, rand) {
  const cols = 236, rows = 224, stride = cols + 1
  const geo = new T.PlaneGeometry(1, 1, cols, rows), p = geo.attributes.position
  const stretch = t => 0.0080 * t + Math.sign(t) * Math.max(0, Math.abs(t) - 76) ** 2 * 0.00112
  const elevations = new Float32Array(p.count), colors = [], indices = []

  // Vivid Faroese moss-emerald tundra + deep peat heather + dark stratified basalt traprock.
  const grass = new T.Color('#5c7e2a')
  const moss = new T.Color('#2d4a1e')
  const heather = new T.Color('#5f562f')
  const basalt = new T.Color('#2b2d31')

  for (let i = 0; i < p.count; i++) {
    const x = stretch(i % stride - 122) - 0.04, z = stretch(Math.floor(i / stride) - 128) - 0.10
    const road = surveyRoad(x, z), d = distanceToSea(x, z)
    const h = terrain(x, z, road, d)
    p.setXYZ(i, x, h, z)
    elevations[i] = road && Math.abs(road.offset) < 0.022 ? road.y : h < level ? -level : h

    const cover = smooth(noise(7 * x, 7 * z) + 0.36 * n(x * 28, z * 28), 0.18, 0.85)
    const moor = smooth(noise(4.5 * x + 11, 4.5 * z - 7), 0.48, 0.82) * 0.38
    const c = grass.clone().lerp(moss, cover).lerp(heather, moor)
    c.lerp(basalt, 1 - smooth(-d, 0.010, 0.048))
    c.multiplyScalar(0.86 + rand() * 0.18 + 0.25 * n(x * 58, z * 58))
    colors.push(c.r, c.g, c.b)
  }

  for (let i = 0; i < geo.index.count; i += 3) {
    const a = geo.index.getX(i), b = geo.index.getX(i + 1), c = geo.index.getX(i + 2)
    if (Math.max(p.getY(a), p.getY(b), p.getY(c)) > level - 0.014) indices.push(a, b, c)
  }
  geo.setIndex(indices)
  geo.computeVertexNormals()

  const normal = geo.attributes.normal, stone = basalt.toArray()
  for (let i = 0; i < p.count; i++) {
    const gradient = normal.getY(i)
    const y = p.getY(i)
    // Expose dark basalt on sheer cliff walls AND horizontal traprock cliff stripes.
    const steep = 1 - smooth(gradient, 0.42, 0.82)
    const foot = 1 - smooth(y, 0.152, 0.225)
    const trapShelf = smooth(Math.sin(y * 145 + noise(p.getX(i) * 8, p.getZ(i) * 8) * 3.2), 0.55, 0.94) * (1 - smooth(gradient, 0.65, 0.90))
    const cliff = Math.max(steep, 0.55 * foot, 0.72 * trapShelf)
    const stratum = 0.50 + 0.52 * noise(10 * p.getX(i), 92 * y) + 0.18 * rand()
    for (let j = 0; j < 3; j++) colors[3 * i + j] = mix(colors[3 * i + j], stone[j] * stratum, cliff)
  }
  geo.setAttribute('color', new T.Float32BufferAttribute(colors, 3))

  const detail = surfaceDetail()
  const terrainUniforms = {
    crag: { value: detail },
    uWet: { value: 0 },
    uSnow: { value: 0 },
    uWinter: { value: 0 },
    uSeasonTint: { value: new T.Color('#ffffff') },
  }
  const ground = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.93 })
  ground.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, terrainUniforms)
    shader.vertexShader = 'varying vec3 ridgePos;\n' + shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nridgePos = position;')
    shader.fragmentShader = `
      uniform sampler2D crag;
      uniform float uWet, uSnow, uWinter;
      uniform vec3 uSeasonTint;
      varying vec3 ridgePos;
    ` + shader.fragmentShader
      .replace('#include <color_fragment>', `
        #include <color_fragment>
        vec2 st = ridgePos.xz + ridgePos.y * vec2(0.45, 0.75);
        float rock = texture2D(crag, st * 2.5).r;
        float grit = texture2D(crag, st * 12.1).r;
        float trap = sin(290. * ridgePos.y + ridgePos.x * 16. + 8. * rock);
        float colCracks = texture2D(crag, vec2(ridgePos.x * 19. + ridgePos.z * 16., ridgePos.y * 1.8 + rock * .08)).r;
        float cliff = 1. - smoothstep(0.38, 0.78, abs(normalize(cross(dFdx(ridgePos), dFdy(ridgePos))).y));
        float ledge = smoothstep(0.55, 0.92, trap) * cliff;
        float vertCrack = smoothstep(0.40, 0.70, colCracks) * cliff;

        // Apply seasonal grass warmth/frost only to vegetated turf, keeping basalt cliffs neutral slate.
        diffuseColor.rgb *= mix(uSeasonTint, vec3(1.0), cliff);
        diffuseColor.rgb *= max(0.18, 1.0 + 1.15 * (rock - 0.5) + 0.85 * (grit - 0.5) - 0.36 * ledge - 0.25 * vertCrack);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.032, 0.034, 0.038), cliff * smoothstep(0.28, 0.68, rock) * 0.45);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.055, 0.115, 0.030), 0.32 * cliff * smoothstep(0.56, 0.80, grit));

        // Atlantic rain wets rock & moss (deeper slate reflection).
        diffuseColor.rgb *= 1.0 - 0.26 * uWet;

        // Real 62°N Faroe snowline: Gulf Stream keeps sea-level shore mostly bare while peaks & traprock ledges snow over!
        float nSurf = abs(normalize(cross(dFdx(ridgePos), dFdy(ridgePos))).y);
        float elevLine = mix(0.29, 0.185, uSnow);
        float snowMask = smoothstep(elevLine - 0.05, elevLine + 0.11, ridgePos.y + 0.04 * (rock - 0.5))
          * smoothstep(0.25, 0.68, nSurf + 0.24 * ledge);
        float snowCover = clamp(max(uSnow, 0.68 * uWinter) * snowMask, 0.0, 0.94);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.92, 0.95, 0.99), snowCover);
      `)
      .replace('#include <roughnessmap_fragment>', `
        #include <roughnessmap_fragment>
        roughnessFactor = mix(roughnessFactor, 0.34, uWet * 0.85);
      `)
  }
  ground.customProgramCacheKey = () => 'faroe-basalt-snowline-v1'

  const mesh = new T.Mesh(geo, ground)
  mesh.name = '法罗岛礁 · 玄武悬崖'
  mesh.receiveShadow = true
  mesh.castShadow = true
  parent.add(mesh)

  // Sculpted offshore Drangarnir Sea Arch (real open stone arch with grassy top!)
  const archGroup = buildDrangarnirArch(ground, rand)
  parent.add(archGroup)

  // Sculpted offshore Tindhólmur Shark-Fin Islet (tilted stratified basalt wedge with grassy flank!)
  const finMesh = buildTindholmur(ground, rand)
  parent.add(finMesh)

  function hit(x, z) {
    const a = (x + 0.04) / 0.0080, b = (z + 0.10) / 0.0080
    if (a < -122 || a > 114 || b < -128 || b > 96 || Math.max(Math.abs(a), Math.abs(b)) > 76) {
      const y = height(x, z)
      return y < level ? -level : y
    }
    return elevations[(Math.round(b) + 128) * stride + Math.round(a) + 122]
  }

  return { mesh, ground, terrainUniforms, hit }
}

function buildDrangarnirArch(groundMat, rand) {
  const g = new T.Group()
  g.name = '德朗加尼尔 · 海蚀拱门'

  // Single simple closed horseshoe arch polygon (no Shape.holes!) so Earcut tessellates a 100% open daylight vault.
  const archShape = new T.Shape()
  archShape.moveTo(-0.078, -0.015)
  archShape.lineTo(-0.068, 0.055)
  archShape.lineTo(-0.058, 0.104)
  archShape.bezierCurveTo(-0.052, 0.136, -0.036, 0.138, -0.016, 0.124)
  archShape.bezierCurveTo(0.008, 0.110, 0.032, 0.104, 0.054, 0.094)
  archShape.lineTo(0.068, 0.052)
  archShape.lineTo(0.076, -0.015)
  archShape.lineTo(0.036, -0.015)
  archShape.bezierCurveTo(0.038, 0.048, 0.030, 0.082, 0.008, 0.084)
  archShape.bezierCurveTo(-0.014, 0.084, -0.034, 0.048, -0.034, -0.015)
  archShape.closePath()

  const archGeo = new T.ExtrudeGeometry(archShape, {
    depth: 0.026,
    bevelEnabled: true,
    bevelThickness: 0.005,
    bevelSize: 0.004,
    bevelSegments: 4,
    curveSegments: 22,
  })
  archGeo.translate(0, 0, -0.013)

  function finishStackGeo(geo, grassThresholdY = 0.088) {
    const pos = geo.attributes.position
    const cols = []
    const dark = new T.Color('#27292e'), moss = new T.Color('#4b6d24')
    for (let i = 0; i < pos.count; i++) {
      let vx = pos.getX(i), vy = pos.getY(i), vz = pos.getZ(i)
      const rockDisplace = 0.005 * Math.sin(vy * 72 + vx * 42) + 0.004 * Math.cos(vz * 68 + vy * 30) + 0.0025 * noise(vx * 40 + 5, vy * 40)
      vx += rockDisplace
      vz += rockDisplace * 0.85
      pos.setXYZ(i, vx, vy, vz)
    }
    geo.computeVertexNormals()
    const nrm = geo.attributes.normal
    for (let i = 0; i < pos.count; i++) {
      const vy = pos.getY(i), ny = nrm.getY(i)
      const topness = smooth(vy, grassThresholdY - 0.018, grassThresholdY + 0.012) * smooth(ny, 0.36, 0.82)
      const c = dark.clone().lerp(moss, topness).multiplyScalar(0.84 + 0.24 * rand())
      cols.push(c.r, c.g, c.b)
    }
    geo.setAttribute('color', new T.Float32BufferAttribute(cols, 3))
    const m = new T.Mesh(geo, groundMat)
    m.castShadow = true
    m.receiveShadow = true
    return m
  }

  const archMesh = finishStackGeo(archGeo, 0.095)
  archMesh.position.set(archX, level - 0.008, archZ)
  archMesh.rotation.y = -0.14

  // Companion narrow sea needle stack beside the main arch
  const needleGeo = new T.CylinderGeometry(0.007, 0.022, 0.088, 12, 6)
  const needleMesh = finishStackGeo(needleGeo, 0.028)
  needleMesh.position.set(archX + 0.068, level + 0.032, archZ - 0.032)

  g.add(archMesh, needleMesh)
  return g
}

function buildTindholmur(groundMat, rand) {
  const geo = new T.PlaneGeometry(0.36, 0.22, 56, 36)
  geo.rotateX(-Math.PI / 2)
  const p = geo.attributes.position
  const cols = []
  const grass = new T.Color('#5a7c29'), basalt = new T.Color('#282a2f')

  for (let i = 0; i < p.count; i++) {
    const u = p.getX(i) / 0.18 // [-1, 1]
    const v = p.getZ(i) / 0.11 // [-1, 1]
    // Asymmetric swept shark-fin islet: smooth long left ramp ascending to ONE bold pinnacle + 2 jagged shoulders!
    const crestV = -0.34 + 0.10 * u
    const ramp = smooth(u, -0.92, 0.44) * (1 - smooth(u, 0.44, 0.86))
    const mainPeak = 0.235 * Math.exp(-(((u - 0.32) / 0.34) ** 2))
    const sh1 = 0.092 * Math.exp(-(((u + 0.06) / 0.20) ** 2))
    const sh2 = 0.055 * Math.exp(-(((u + 0.42) / 0.22) ** 2))
    const micro = 0.012 * Math.max(0, Math.sin(u * 23. + 0.6)) * smooth(u, -0.5, 0.45)
    const hull = 1 - smooth(Math.abs(u), 0.68, 0.98)
    const spineH = (mainPeak * 0.78 + 0.095 * ramp + sh1 + sh2 + micro) * hull
    const flank = v > crestV
      ? Math.exp(-(((v - crestV) / 0.85) ** 1.32))
      : Math.exp(-(((crestV - v) / 0.22) ** 2.1))
    const edgeSubmerge = 1 - smooth(Math.max(Math.abs(u), Math.abs(v)), 0.76, 1.0)
    const ledge = 0.008 * Math.sin((flank * 0.22) * 140 + u * 2.5)
    const h = level - 0.036 + (0.028 * edgeSubmerge + spineH * flank + ledge * flank) * edgeSubmerge
    p.setXYZ(i, p.getX(i), h, p.getZ(i))
  }
  geo.computeVertexNormals()
  const norm = geo.attributes.normal
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i), ny = norm.getY(i)
    const turf = smooth(y, level + 0.014, level + 0.055) * smooth(ny, 0.45, 0.84)
    const c = basalt.clone().lerp(grass, turf).multiplyScalar(0.84 + 0.22 * rand())
    cols.push(c.r, c.g, c.b)
  }
  geo.setAttribute('color', new T.Float32BufferAttribute(cols, 3))

  const mesh = new T.Mesh(geo, groundMat)
  mesh.position.set(finX, 0, finZ)
  mesh.rotation.y = -0.46
  mesh.castShadow = true
  mesh.receiveShadow = true
  mesh.name = '廷德霍尔姆 · 鲨鱼鳍岛'
  return mesh
}

// Helper: build a continuous terrain-hugging dry-stone pasture wall ribbon without comb gaps.
function buildStoneWall(pts, steps, stoneMat, rand, thickness = 0.0038, wallH = 0.0075) {
  const geo = new T.BufferGeometry()
  const pos = [], col = [], idx = []
  const baseC = [new T.Color('#4a4e52'), new T.Color('#585c60'), new T.Color('#3f4347')]
  for (let i = 0; i <= steps; i++) {
    const t = i / steps
    const p = pts(t)
    const p2 = pts(Math.min(1, t + 0.01))
    const p1 = pts(Math.max(0, t - 0.01))
    const tx = p2[0] - p1[0], tz = p2[1] - p1[1], len = Math.hypot(tx, tz) || 1
    const nx = -tz / len, nz = tx / len
    const x = p[0], z = p[1], y = height(x, z) - 0.002
    const topY = y + wallH + 0.0018 * Math.sin(t * 53)
    const shade = baseC[Math.floor(rand() * baseC.length)]
    // 4-point cross-section (bottom-L, top-L, top-R, bottom-R)
    const hw = thickness * 0.5
    pos.push(
      x - nx * hw, y, z - nz * hw,
      x - nx * hw * 0.78, topY, z - nz * hw * 0.78,
      x + nx * hw * 0.78, topY, z + nz * hw * 0.78,
      x + nx * hw, y, z + nz * hw
    )
    for (let k = 0; k < 4; k++) {
      const m = k === 1 || k === 2 ? 1.06 : 0.78
      col.push(shade.r * m, shade.g * m, shade.b * m)
    }
    if (i < steps) {
      const a = i * 4, b = (i + 1) * 4
      for (let f = 0; f < 3; f++) {
        idx.push(a + f, b + f, a + f + 1, a + f + 1, b + f, b + f + 1)
      }
    }
  }
  geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
  geo.setAttribute('color', new T.Float32BufferAttribute(col, 3))
  geo.setIndex(idx)
  geo.computeVertexNormals()
  const mesh = new T.Mesh(geo, stoneMat)
  mesh.castShadow = true
  mesh.receiveShadow = true
  return mesh
}

// Build wettable asphalt village road, continuous dry-stone walls, turf-roofed village, church, Kallur lighthouse & Faroese sheep.
export function buildFaroeProps(parent, w, rand, wetRef) {
  const { make, box, tube, pebble, tiles, stone } = w
  const pick = arr => arr[Math.floor(rand() * arr.length)]

  const turfRoofMat = new T.MeshStandardMaterial({ roughness: 0.94, flatShading: false })
  const roadMat = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.86, side: T.DoubleSide })
  const wallMat = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.94, flatShading: true })

  // Tight duplicate vertices at ±0.0014 isolate crisp narrow center line dashes without bleaching asphalt lanes!
  const segs = 130, roadGeo = new T.BufferGeometry()
  const rPos = [], rCol = [], rIdx = []
  const asphalt = new T.Color('#2d3136'), stripe = new T.Color('#e3e8ea'), curb = new T.Color('#474c52')
  const roadOffsets = [-0.0155, -0.013, -0.0015, -0.0014, 0.0014, 0.0015, 0.013, 0.0155]
  for (let i = 0; i <= segs; i++) {
    const u = i / segs
    const pt = faroeRoad.getPointAt(u)
    const tan = faroeRoad.getTangentAt(u)
    const rx = -tan.z, rz = tan.x
    const dash = Math.sin(u * 210) > 0.1
    for (let j = 0; j < roadOffsets.length; j++) {
      const off = roadOffsets[j]
      const x = pt.x + rx * off, z = pt.z + rz * off
      const y = height(x, z) + 0.0016
      rPos.push(x, y, z)
      const col = (j === 3 || j === 4) && dash ? stripe : (j === 0 || j === 7) ? curb : asphalt
      rCol.push(col.r, col.g, col.b)
    }
    if (i < segs) {
      const base = i * 8
      for (let j = 0; j < 7; j++) {
        rIdx.push(base + j, base + 8 + j, base + j + 1, base + j + 1, base + 8 + j, base + 8 + j + 1)
      }
    }
  }
  roadGeo.setAttribute('position', new T.Float32BufferAttribute(rPos, 3))
  roadGeo.setAttribute('color', new T.Float32BufferAttribute(rCol, 3))
  roadGeo.setIndex(rIdx)
  roadGeo.computeVertexNormals()
  const roadMesh = new T.Mesh(roadGeo, roadMat)
  roadMesh.receiveShadow = true
  roadMesh.name = '法罗村道 · 湿润柏油路'
  parent.add(roadMesh)

  // Continuous low dry-stone village walls along both road margins + slim roadside markers
  for (const side of [-1, 1]) {
    const wall = buildStoneWall(
      t => {
        const u = 0.12 + 0.68 * t
        const pt = faroeRoad.getPointAt(u), tan = faroeRoad.getTangentAt(u)
        return [pt.x + (-tan.z) * side * 0.0205, pt.z + tan.x * side * 0.0205]
      },
      75, wallMat, rand, 0.0038, 0.0072
    )
    parent.add(wall)
  }
  for (let i = 6; i < segs - 4; i += 8) {
    const u = i / segs, pt = faroeRoad.getPointAt(u), tan = faroeRoad.getTangentAt(u)
    const rx = -tan.z, rz = tan.x
    const px = pt.x + rx * 0.0175, pz = pt.z + rz * 0.0175
    make(box, px, height(px, pz) + 0.0042, pz, 0.0014, 0.008, 0.0014, '#e4e8ea')
  }

  // Ground-hugging sinuous glacial stream ribbon curving seamlessly over the cliff brow!
  const streamSegs = 68, streamGeo = new T.BufferGeometry()
  const sPos = [], sCol = [], sIdx = []
  const deepS = new T.Color('#4d8398'), foamS = new T.Color('#dceff5')
  const streamEndZ = waterfallZ - 0.022
  for (let i = 0; i <= streamSegs; i++) {
    const t = i / streamSegs
    const sz = mix(-0.62, streamEndZ, t)
    const sx = waterfallX - 0.055 * smooth(-sz, -0.15, 0.45) + 0.012 * Math.sin(sz * 11) * (1 - smooth(t, 0.78, 1.0))
    const hw = 0.003 + 0.011 * smooth(t, 0.25, 1.0)
    const foamMix = smooth(t, 0.78, 1.0) * 0.72 + (t < 0.25 ? 0.35 : 0)
    const c = deepS.clone().lerp(foamS, foamMix)
    for (const s of [-1, 1]) {
      const wx = sx + s * hw
      const wy = height(wx, sz) + 0.0032
      sPos.push(wx, wy, sz)
      sCol.push(c.r, c.g, c.b)
    }
    if (i < streamSegs) {
      const b = i * 2
      sIdx.push(b, b + 2, b + 1, b + 1, b + 2, b + 3)
    }
  }
  streamGeo.setAttribute('position', new T.Float32BufferAttribute(sPos, 3))
  streamGeo.setAttribute('color', new T.Float32BufferAttribute(sCol, 3))
  streamGeo.setIndex(sIdx)
  streamGeo.computeVertexNormals()
  const streamMesh = new T.Mesh(streamGeo, new T.MeshStandardMaterial({
    vertexColors: true, roughness: 0.52, metalness: 0.02, transparent: true, opacity: 0.88,
  }))
  streamMesh.name = '加萨达鲁尔 · 溪流'
  parent.add(streamMesh)

  const bx = -0.175, bz = 0.056, by = height(bx, bz)
  make(box, bx, by + 0.001, bz, 0.036, 0.011, 0.038, '#5a5d60', 0, 1.32)

  // Kallur Cliff Lighthouse perched on razor-edge promontory (photo #1)
  const ly = height(lightX, lightZ)
  make(box, lightX, ly + 0.005, lightZ, 0.026, 0.012, 0.026, '#505356')
  make(box, lightX, ly + 0.030, lightZ, 0.015, 0.046, 0.015, '#f2f4f5')
  make(tube, lightX, ly + 0.058, lightZ, 0.0095, 0.008, 0.0095, 'glass')
  make(tube, lightX, ly + 0.065, lightZ, 0.011, 0.007, 0.011, '#d33827')
  make(tube, lightX, ly + 0.072, lightZ, 0.0012, 0.008, 0.0012, '#1f2326')

  // Village tracking list so sheep, stone walls & houses never collide
  const occupied = [[lightX, lightZ, 0.035]]
  function clear(x, z, r) {
    if (occupied.some(([a, b, s]) => (x - a) ** 2 + (z - b) ** 2 < (s + r) ** 2)) return false
    const rd = surveyRoad(x, z)
    if (rd && Math.abs(rd.offset) < 0.028 + r) return false
    return Math.abs(x - waterfallX) > 0.034 + r || z < -0.35
  }

  // Faroese White & Green-Spire Parish Church (Kirkja, photo #2 left!)
  const chX = -0.365, chZ = -0.028, chY = height(chX, chZ), chA = 0.24, chS = 0.018
  occupied.push([chX, chZ, 0.044])
  const spireGeo = new T.ConeGeometry(0.707, 1, 4)
  function chPart(geo, u, v, d, sx, sy, sz, c, rx = 0, ry = 0, mat = stone) {
    make(geo, chX + u * Math.cos(chA) + d * Math.sin(chA), chY + v, chZ + d * Math.cos(chA) - u * Math.sin(chA), sx, sy, sz, c, rx, chA + ry, 0, mat)
  }
  chPart(box, 0, -0.01, 0, chS * 2.8, 0.02, chS * 1.9, '#4c4f52')
  chPart(box, 0, chS * 0.56 - 0.01, 0, chS * 2.35, chS * 1.12 + 0.02, chS * 1.32, '#f0f2ef')
  for (const s of [-1, 1]) {
    chPart(box, 0, chS * 1.24, s * chS * 0.36, chS * 2.48, 0.005, chS * 0.82, '#2d3235', s * 0.42)
    chPart(box, -0.4 * chS, chS * 0.55, s * chS * 0.67, chS * 0.28, chS * 0.38, 0.002, 'glass')
    chPart(box, 0.4 * chS, chS * 0.55, s * chS * 0.67, chS * 0.28, chS * 0.38, 0.002, 'glass')
  }
  chPart(box, 0, chS * 1.18, 0, chS * 2.34, chS * 0.24, chS * 0.52, '#f0f2ef')
  chPart(box, -chS * 0.82, chS * 1.48, 0, chS * 0.64, chS * 0.62, chS * 0.64, '#f0f2ef')
  chPart(spireGeo, -chS * 0.82, chS * 2.02, 0, chS * 0.68, chS * 0.55, chS * 0.68, '#3f6c61', 0, Math.PI / 4)

  // Traditional Faroese Turf-Roof Village Houses (black tarred wood, Nordic red, slate, white + living turf roofs!)
  const wallPalette = ['#1d2023', '#1d2023', '#8c2d23', '#364857', '#eceee9', '#25292d']
  for (const [cx, cz, count, yaw] of [
    [-0.44, 0.14, 6, 0.18], [-0.26, -0.02, 6, -0.14], [-0.04, 0.12, 5, 0.12],
    [-0.58, -0.09, 5, 0.28], [0.06, -0.15, 4, -0.22],
  ]) {
    for (let k = 0; k < count * 8; k++) {
      const x = cx + (rand() - 0.5) * 0.22, z = cz + (rand() - 0.5) * 0.16
      const size = 0.015 + 0.008 * rand()
      if (!clear(x, z, size * 1.45) || distanceToSea(x, z) > -0.075) continue
      const y = height(x, z)
      if (Math.abs(height(x + size, z) - height(x - size, z)) > 0.024 || Math.abs(height(x, z + size) - height(x, z - size)) > 0.028) continue
      occupied.push([x, z, size * 1.5])
      const a = yaw + 0.18 * (rand() - 0.5), h = size * (0.76 + 0.38 * rand())
      function part(u, v, d, sx, sy, sz, c, rx = 0, mat = stone) {
        make(box, x + u * Math.cos(a) + d * Math.sin(a), y + v, z + d * Math.cos(a) - u * Math.sin(a), sx, sy, sz, c, rx, a, 0, mat)
      }
      const wall = pick(wallPalette)
      const isDark = wall !== '#eceee9'
      part(0, -0.006, 0, 2.08 * size, 0.014, 1.56 * size, '#4c4f52')
      part(0, h * 0.5 - 0.012, 0, 1.94 * size, h + 0.024, 1.40 * size, wall)
      // Turf roof (thick emerald sod mat over dark timber fascia)
      const turfColor = pick(['#4d7226', '#5a7e2c', '#3d6121', '#658431'])
      for (const s of [-1, 1]) {
        part(0, h + size * 0.13, s * 0.39 * size, 2.10 * size, 0.003, 0.90 * size, '#212426', s * 0.42)
        part(0, h + size * 0.165, s * 0.39 * size, 2.06 * size, 0.0055, 0.87 * size, turfColor, s * 0.42, turfRoofMat)
        for (const dx of [-0.52, 0.52]) {
          const lit = (occupied.length + (dx > 0 ? 1 : 0)) % 2 === 0
          part(dx * size, h * 0.58, s * size * 0.708, 0.0075, 0.009, 0.0018, '#f5f6f3')
          part(dx * size, h * 0.58, s * size * 0.713, 0.0052, 0.0068, 0.0014, lit ? 'glass' : '#25343c')
        }
      }
      part(0, h + 0.06 * size, 0, 1.94 * size, 0.16 * size, 0.58 * size, wall)
      part(0, h + 0.30 * size, 0, 2.06 * size, 0.004, 0.16 * size, turfColor, 0, turfRoofMat)
      if (isDark) part(0, h * 0.48, size * 0.706, 0.0065, 0.015, 0.0018, '#f2f3ef')
      if (occupied.filter(([u, v]) => Math.abs(u - cx) < 0.12 && Math.abs(v - cz) < 0.09).length >= count) break
    }
  }

  // Faroese Basalt Shoreline Boulders (NO forest trees!)
  for (let i = 0; i < 2200; i++) {
    const x = -1.55 + 2.45 * rand(), z = -1.75 + 2.35 * rand(), d = distanceToSea(x, z)
    if (Math.abs(d) > 0.055) continue
    const r = 0.004 + 0.026 * rand() ** 2
    if (!clear(x, z, r)) continue
    const y = Math.max(level - r * 0.35, Math.min(level + r * 0.65, height(x, z) - r * 0.48))
    make(pebble, x, y, z, r, r * (0.48 + rand() * 0.78), r * 0.76, pick(['#2a2d32', '#34373c', '#3c3f44', '#222529']), rand(), rand() * 6, 0.14)
  }

  // Continuous dry-stone pasture walls hugging the emerald hillsides cleanly
  for (const [x0, z0, x1, z1] of [
    [-0.58, 0.16, -0.32, 0.19], [-0.46, -0.14, -0.14, -0.18], [-0.10, -0.16, 0.22, -0.22],
    [0.24, -0.02, 0.36, 0.14], [-0.62, -0.26, -0.34, -0.28],
  ]) {
    const wall = buildStoneWall(t => [mix(x0, x1, t), mix(z0, z1, t)], 26, wallMat, rand, 0.0038, 0.0072)
    parent.add(wall)
  }

  // Tiny sheltered village shrubs tucked right beside walls/houses + grass tussocks on cliffs
  for (let i = 0; i < 420; i++) {
    const x = -0.82 + 1.44 * rand(), z = -0.88 + 1.18 * rand()
    if (distanceToSea(x, z) > -0.032 || surveyRoad(x, z)?.dist < 0.024) continue
    const y = height(x, z)
    if (y > 0.52) continue
    const r = 0.0018 + rand() ** 2 * 0.0038
    make(pebble, x, y + r * 0.12, z, r * 1.4, r * 0.65, r * 1.2, pick(['#4c6e24', '#5b7d2b', '#3a591c', '#6a5f32']), rand(), rand() * 6, 0.1)
  }

  // Free-roaming Faroese Sheep ("Føroyar" — tiny woolly cream, charcoal & pied sheep across the emerald slopes!)
  const sheepCoats = ['#ece7da', '#ebe6d8', '#2a2a2d', '#494540', '#d8cfc0']
  let sheepPlaced = 0
  for (let i = 0; i < 650 && sheepPlaced < 68; i++) {
    const x = -0.92 + 1.54 * rand(), z = -0.78 + 1.06 * rand()
    if (distanceToSea(x, z) > -0.036 || !clear(x, z, 0.012)) continue
    const y = height(x, z)
    if (y > 0.58 || Math.abs(height(x + 0.008, z) - height(x - 0.008, z)) > 0.020) continue
    const dir = rand() * Math.PI * 2, coat = pick(sheepCoats), s = 0.0034 + rand() * 0.0011
    make(box, x, y + s * 0.62, z, s * 1.1, s * 0.92, s * 1.65, coat, 0, dir)
    make(box, x + Math.sin(dir) * s * 0.95, y + s * 0.85, z + Math.cos(dir) * s * 0.95, s * 0.52, s * 0.52, s * 0.65, coat === '#2a2a2d' ? '#1e1e20' : '#2a2826', 0.25, dir)
    sheepPlaced++
  }

  return {
    turfRoofMat,
    roadMat,
    update(wet, snow, winter) {
      roadMat.roughness = mix(0.86, 0.16, wet)
      turfRoofMat.emissive.setScalar(snow * 0.58 + (winter ? 0.36 : 0))
    },
    updateSeason(season) {
      turfRoofMat.color.set(({
        summer: '#d8f0c8',
        spring: '#e8f4c8',
        autumn: '#d6a45c',
        winter: '#bfd4c8',
      })[season] || '#ffffff')
    },
  }
}

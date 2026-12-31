import * as T from 'three'
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js'
import { survey } from './island-road.js'
import { level } from './coast-water.js'
import { makeNoise } from './kit/textures.js'
import { merge as mergeGeometries } from './kit/geo.js'

// A compressed, east-facing composition inspired by the view from Curtado,
// Faial, Madeira. The headlands, road and hamlets are original, not DEM data.
const smooth = T.MathUtils.smoothstep, mix = T.MathUtils.lerp
const bell = (x, r) => Math.exp(-((x / r) ** 2))
const noise = makeNoise(3092)
const n = (x, z) => noise(x, z) - .5
export const houseX = -.365, houseZ = .119, deck = .364, lightX = .177, lightZ = .167
export const houseScale = .395, lightScale = .324
const platforms = [
  [houseX, houseZ + .014, .082, .06, deck],
  [lightX, lightZ, .035, .035, .323]
]

// Separate the coastline from the road. A cut in the foreground forms the
// mouth of the ravine; successive spurs project further into the Atlantic.
export function distanceToSea(x, z) {
  const east = .185 + .355 * bell(z - .178, .196) + .13 * bell(z + .19, .226)
    + .514 * bell(z + 1.157, .405) + .24 * bell(z + 1.93, .43)
  const south = .418 + .077 * bell(x - .207, .136) - .272 * bell(x + .071, .108)
    + .073 * bell(x + .584, .157) + .24 * smooth(-x, .72, 1.18) - .32 * smooth(-x, 1.18, 1.72)
  const west = -1.36 - .24 * bell(z + .45, .62) - .16 * bell(z + 1.25, .48)
  const north = -1.96 - .18 * bell(x - .15, .68)
  const a = x - east, b = z - south, c = west - x, e = north - z
  const d = Math.max(a, b, c, e) + .026 * bell(a - b, .086)
  const r = 1 + .86 * smooth(-z, .41, 1.28)
  return d + r * (.064 * n(x * 6, z * 6) + .027 * n(x * 19, z * 19) + .013 * n(x * 53, z * 53))
}

function terrain(x, z, road, dist) {
  const s = -dist
  const upland = smooth(-x, .41, 1.97)
  const north = smooth(-z, .36, 1.3)
  const massif = Math.exp(-(Math.abs((x - .054 + .12 * (z + 1.15)) / .587) ** 4 + Math.abs((z + 1.163) / .43) ** 4))
  const massifPlateau = Math.min(1, Math.pow(massif, .72) * 1.15)
  const buttress = Math.abs(Math.sin(z * 11.5 + x * 4.)) * .022 * massif
  const ridge = .335 * massifPlateau + buttress + .135 * bell(x + .066, .48) * bell(z + 1.211, .446)
    + .104 * bell(z + 2.07, .45) * bell(x - .23, .72)
  const folds = .195 * n(x * 3, z * 2) + .112 * n(x * 6, z * 4.5) + .065 * n(x * 13, z * 12) + .026 * n(x * 31, z * 29)
  const local = .097 * bell(x + .33, .35) * bell(z + .043, .23) + .067 * bell(x - .036, .147) * bell(z + .123, .17)
  let h = .275 + local + ridge + .269 * upland + .062 * north + folds * (.185 + .46 * north + .39 * upland)
  h += .048 * smooth(-x, .15, .31) + .044 * bell(x - .171, .176) * bell(z - .161, .115)
  // Broad terraces in sheltered parts of the valley.
  const plots = smooth(s, .094, .2) * (1 - north) * (1 - upland)
  h += .005 * plots * Math.sin(215 * h + 4 * x)
  const edge = .068 + .077 * n(x * 4, z * 4) + .055 * north + .075 * smooth(-x, .95, 1.55)
  h = level + (h - level) * smooth(s, -.009, edge)
  h += smooth(s, -.008, .014) * (1 - smooth(s, .02, edge + .02)) * (.028 * n(32 * x, 32 * z) + .011 * n(78 * x, 78 * z))
  // Lower the exposed lips of the headlands, keeping the ocean in sight.
  h -= .111 * smooth(z, .289, .405) * (1 - smooth(-x, .71, 1.14))
  h -= .071 * smooth(x, .313, .448) * (1 - smooth(-z, .004, .27))
  // The hillside falls away to the sea in front of the villa.
  h = mix(h, mix(deck, .237, smooth(z, .181, .28)), bell(x - houseX, .118) * smooth(z, .117, .19) * (1 - smooth(z, .298, .387)))
  for (const [a, b, w, d, y] of platforms) {
    h = mix(y, h, smooth(Math.max(Math.abs(x - a) - w, Math.abs(z - b) - d), 0, .038))
  }
  if (road) {
    const side = road.offset
    const seaward = side > 0 && (z > .148 || x > .193)
    const influence = (1 - smooth(Math.abs(side), .029, seaward ? .175 : .11)) * smooth(s, .015, .046)
    const grade = seaward ? Math.min(h, road.y - .006 - .51 * Math.max(0, side - .024)) : road.y - .003
    h = mix(h, mix(road.y - .003, grade, smooth(side, .029, .067)), influence)
  }
  return mix(Math.max(level + .02, h), .047, smooth(dist, -.003, .038))
}
function routeNear(x, z) {
  return x > -.745 && x < .49 && z < .41 && z > -.421 ? survey(x, z) : null
}
export function height(x, z) {
  return terrain(x, z, routeNear(x, z), distanceToSea(x, z))
}

function surfaceDetail() {
  const size = 256, data = new Uint8Array(size * size)
  for (let j = 0; j < size; j++)for (let i = 0; i < size; i++) {
    const v = .57 * noise(i / 16, j / 16, 16) + .26 * noise(i / 4, j / 4, 64) + .17 * noise(i * .75, j * .75, 192)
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

export function buildLand(parent, rand) {
  // Concentrate vertices around the bend and the village; the distant coast
  // has much coarser spacing, without seams between terrain tiles.
  const cols = 240, rows = 232, stride = cols + 1
  const geo = new T.PlaneGeometry(1, 1, cols, rows), p = geo.attributes.position
  const stretch = t => .0082 * t + Math.sign(t) * Math.max(0, Math.abs(t) - 73) ** 2 * .00115
  const elevations = new Float32Array(p.count), colors = [], indices = []
  const grass = new T.Color('#6d8642'), pine = new T.Color('#28462c'), basalt = new T.Color('#3a3634')
  for (let i = 0; i < p.count; i++) {
    const x = stretch(i % stride - 125) - .062, z = stretch(Math.floor(i / stride) - 132) - .08
    const road = routeNear(x, z), d = distanceToSea(x, z)
    const h = terrain(x, z, road, d)
    p.setXYZ(i, x, h, z)
    elevations[i] = road && Math.abs(road.offset) < .024 ? road.y : h < level ? -level : h
    const cover = smooth(noise(7 * x, 7 * z) + .41 * n(x * 31, z * 31), .19, .86)
    const c = grass.clone().lerp(pine, cover)
    c.lerp(basalt, 1 - smooth(-d, .014, .067))
    c.multiplyScalar(.85 + rand() * .21 + .31 * n(x * 62, z * 59))
    colors.push(c.r, c.g, c.b)
  }
  for (let i = 0; i < geo.index.count; i += 3) {
    const a = geo.index.getX(i), b = geo.index.getX(i + 1), c = geo.index.getX(i + 2)
    if (Math.max(p.getY(a), p.getY(b), p.getY(c)) > level - .014) indices.push(a, b, c)
  }
  geo.setIndex(indices)
  geo.computeVertexNormals()
  const normal = geo.attributes.normal, stone = basalt.toArray()
  for (let i = 0; i < p.count; i++) {
    const gradient = normal.getY(i)
    const steep = 1 - smooth(gradient, .44, .82)
    const foot = 1 - smooth(p.getY(i), .155, .24)
    const cliff = Math.max(steep, .48 * foot)
    const colWall = noise(28 * p.getX(i) + 6 * p.getZ(i), 14 * p.getY(i))
    const layer = .48 + .66 * noise(9 * p.getX(i), 73 * p.getY(i)) + .18 * colWall + .18 * rand()
    for (let j = 0; j < 3; j++)colors[3 * i + j] = mix(colors[3 * i + j], stone[j] * layer, cliff)
  }
  geo.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  const detail = surfaceDetail()
  const ground = new T.MeshStandardMaterial({ vertexColors: true, roughness: .94 })
  ground.onBeforeCompile = shader => {
    shader.uniforms.crag = { value: detail }
    shader.vertexShader = 'varying vec3 ridgePos;\n' + shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nridgePos=position;')
    shader.fragmentShader = 'uniform sampler2D crag; varying vec3 ridgePos;\n' + shader.fragmentShader.replace('#include <color_fragment>', `
      #include <color_fragment>
      vec2 st=ridgePos.xz+ridgePos.y*vec2(.55,.82);
      float rock=texture2D(crag,st*2.6).r;
      float grit=texture2D(crag,st*11.3).r;
      float seams=texture2D(crag,vec2(st.x*.7+st.y*.4,ridgePos.y*9.+rock*.06)).r;
      float colSeams=texture2D(crag,vec2(ridgePos.x*18.+ridgePos.z*14.,ridgePos.y*1.9+rock*.08)).r;
      float moss=texture2D(crag,st*5.1+rock*.064).r;
      float strata=sin(349.*ridgePos.y+ridgePos.x*31.+11.*rock+5.*seams);
      float cliff=1.-smoothstep(.40,.80,abs(normalize(cross(dFdx(ridgePos),dFdy(ridgePos))).y));
      float ledge=smoothstep(.66,.93,strata)*cliff;
      float colShade=smoothstep(.36,.68,colSeams)*cliff;
      diffuseColor.rgb*=max(.18,1.+1.32*(rock-.5)+1.02*(grit-.5)+.85*(seams-.5)-.34*ledge-.26*colShade);
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.036,.038,.040),cliff*smoothstep(.28,.66,rock)*.48);
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.048,.102,.030),(.36+.22*cliff)*smoothstep(.52,.78,moss));
    `)
  }
  ground.addEventListener('dispose', () => detail.dispose())
  const mesh = new T.Mesh(geo, ground)
  mesh.name = '北岸 · 火山海岬'
  mesh.receiveShadow = true
  mesh.castShadow = true
  parent.add(mesh)
  function hit(x, z) {
    const a = (x + .062) / .0082, b = (z + .08) / .0082
    if (Math.max(Math.abs(a), Math.abs(b)) > 73) {
      const y = height(x, z)
      return y < level ? -level : y
    }
    return elevations[(Math.round(b) + 132) * stride + Math.round(a) + 125]
  }
  return { mesh, ground, hit }
}

function makeCoastalFoliage(lobes, seed) {
  let s = seed
  const r = () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296)
  const parts = []
  for (const [cx, cy, cz, rx, ry, rz] of lobes) {
    const raw = new T.SphereGeometry(1, 10, 7)
    raw.deleteAttribute('uv')
    const g = mergeVertices(raw, 1e-4)
    const p = g.attributes.position
    for (let i = 0; i < p.count; i++) {
      const px = p.getX(i), py = p.getY(i), pz = p.getZ(i)
      const w = 1 + 0.13 * Math.sin(px * 4.7 + py * 3.9 + seed) + 0.09 * Math.cos(pz * 5.2 - px * 2.8)
      p.setXYZ(i, px * rx * w, py * ry * w, pz * rz * w)
    }
    g.rotateY(r() * 6.28)
    g.computeVertexNormals()
    g.translate(cx, cy, cz)
    parts.push(g)
  }
  return mergeGeometries(parts)
}

export function garden(w, rand) {
  const { make, box, tube, pebble, leaves, tiles } = w
  const pick = arr => arr[Math.floor(rand() * arr.length)]
  const roofs = ['#ac5033', '#b4512d', '#d16a3b', '#954132', '#bd6643']
  const bushGeo = makeCoastalFoliage([
    [0.00, 0.05, 0.00, 0.72, 0.68, 0.72],
    [-0.45, -0.05, 0.30, 0.56, 0.54, 0.56],
    [0.44, -0.02, -0.25, 0.54, 0.52, 0.54],
    [0.12, 0.42, 0.22, 0.48, 0.46, 0.48],
    [-0.25, 0.28, -0.32, 0.50, 0.48, 0.50],
  ], 101)
  const treeCrownGeo = makeCoastalFoliage([
    [0.00, 0.78, 0.00, 0.76, 0.58, 0.76],
    [-0.48, 0.58, 0.34, 0.58, 0.46, 0.58],
    [0.46, 0.62, -0.30, 0.56, 0.45, 0.56],
    [0.10, 1.18, 0.16, 0.55, 0.46, 0.55],
    [-0.22, 1.05, -0.28, 0.52, 0.44, 0.52],
    [0.24, 0.48, 0.42, 0.50, 0.40, 0.50],
    [-0.30, 0.50, -0.38, 0.48, 0.40, 0.48],
  ], 202)
  const greens = ['#2d4a29', '#3f5c30', '#243d24', '#4d6634', '#37522c', '#1e331f']
  const village = []
  const panes = new T.MeshStandardMaterial({ color: '#34474a', emissive: '#ff9b4a', emissiveIntensity: 0 })
  function clear(x, z, r) {
    if (platforms.some(([a, b, w, d]) => Math.abs(x - a) < w + r && Math.abs(z - b) < d + r)) return false
    if (village.some(([a, b, size]) => (x - a) ** 2 + (z - b) ** 2 < (size + r) ** 2)) return false
    const road = routeNear(x, z)
    return !road || Math.abs(road.offset) > .027 + r
  }
  // White Madeira parish church (Igreja + slender bell tower) on the flattest clear central valley terrace.
  let bestChurch = null, bestSlope = 1e9
  for (let gx = -5; gx <= 4; gx++) {
    for (let gz = -5; gz <= 3; gz++) {
      const cx = -.26 + gx * .038, cz = -.26 + gz * .038
      if (!clear(cx, cz, .036) || distanceToSea(cx, cz) > -.12) continue
      const slope = Math.abs(height(cx + .024, cz) - height(cx - .024, cz)) + Math.abs(height(cx, cz + .024) - height(cx, cz - .024))
      if (slope < .065 && slope < bestSlope) { bestSlope = slope; bestChurch = [cx, cz] }
    }
  }
  if (bestChurch) {
    const [cx, cz] = bestChurch
    const y = height(cx, cz), a = .24, s = .023
    village.push([cx, cz, .048])
    const spireGeo = new T.ConeGeometry(.707, 1, 4)
    spireGeo.deleteAttribute('uv')
    function cpart(geo, u, v, d, sx, sy, sz, color, rx = 0, ry = 0, mat) {
      make(geo, cx + u * Math.cos(a) + d * Math.sin(a), y + v, cz + d * Math.cos(a) - u * Math.sin(a), sx, sy, sz, color, rx, a + ry, 0, mat)
    }
    const white = '#faf7f0', trim = '#4a4542'
    cpart(box, 0, -.016, 0, s * 3.0, .032, s * 2.0, '#9f937f')
    cpart(box, 0, s * .68 - .018, 0, s * 2.45, s * 1.36 + .036, s * 1.35, white)
    for (const side of [-1, 1]) {
      cpart(box, 0, s * 1.46, side * s * .37, s * 2.58, .004, s * .84, '#b85430', side * .38, 0, tiles)
    }
    cpart(box, 0, s * 1.38, 0, s * 2.44, s * .24, s * .56, white)
    cpart(box, s * 1.23, s * .42, 0, .002, s * .76, s * .44, trim)
    cpart(box, s * .95, s * 1.50 - .016, s * .62, s * .74, s * 3.0 + .032, s * .74, white)
    cpart(box, s * .95, s * .74, s * .62, s * .77, s * 1.48, s * .77, trim)
    for (const bs of [-1, 1]) {
      cpart(box, s * .95, s * 2.44, s * .62 + bs * s * .375, s * .24, s * .42, .002, '#ffffff', 0, 0, panes)
      cpart(box, s * .95 + bs * s * .375, s * 2.44, s * .62, .002, s * .42, s * .24, '#ffffff', 0, 0, panes)
    }
    cpart(spireGeo, s * .95, s * 3.36, s * .62, s * .78, s * .74, s * .78, '#b85430', 0, Math.PI / 4, tiles)
  }
  // Clusters, with a common ridge direction for each terrace.
  for (const [cx, cz, count, yaw] of [
    [-.528, .034, 11, .23], [-.291, .002, 9, -.22], [-.093, -.126, 10, .2],
    [-.574, -.499, 13, -.38], [-.323, -.487, 12, .32], [.014, -.476, 10, .41], [-.93, .22, 13, .49],
    [-.41, -.25, 11, .16], [-.18, -.28, 9, -.28], [-.68, -.22, 10, .34], [-.75, -.58, 9, -.18], [-.12, -.66, 8, .37]
  ]) {
    for (let k = 0; k < count * 8; k++) {
      const x = cx + (rand() - .5) * .224, z = cz + (rand() - .5) * .165
      const size = .014 + .011 * rand()
      if (!clear(x, z, size * 1.32) || distanceToSea(x, z) > -.108) continue
      const y = height(x, z)
      if (Math.abs(height(x + size, z) - height(x - size, z)) > .029 || Math.abs(height(x, z + size) - height(x, z - size)) > .038) continue
      village.push([x, z, size * 1.44])
      const a = yaw + .14 * (rand() - .5), h = size * (.83 + .6 * rand())
      function part(u, v, d, sx, sy, sz, color, rx = 0, mat) {
        make(box, x + u * Math.cos(a) + d * Math.sin(a), y + v, z + d * Math.cos(a) - u * Math.sin(a), sx, sy, sz, color, rx, a, 0, mat)
      }
      const wall = pick(['#ffe8c9', '#ebd9b9', '#dec99d', '#fff2d9'])
      part(0, h * .5 - .023, 0, 2 * size, h + .046, 1.45 * size, wall)
      const roof = pick(roofs)
      for (const s of [-1, 1]) {
        part(0, h + size * .139, s * .399 * size, 2.16 * size, .003, .918 * size, roof, s * .405, tiles)
        for (const dx of [-.56, .56]) {
          const lit = (village.length + (dx > 0 ? 1 : 0)) % 3 !== 0
          part(dx * size, h * .61, s * size * .733, .006, .008, .0015, lit ? '#ffffff' : '#34515a', 0, lit ? panes : undefined)
        }
      }
      part(0, h + .069 * size, 0, 2 * size, .18 * size, .61 * size, wall)
      part(size * .52, h + .29 * size, -.007, .005, .014, .006, wall)
      part(0, .003, size * .734, .007, .024, .0016, '#526266')
      part(0, -.008, 0, 2.18 * size, .009, 1.72 * size, '#afa18b')
      part(.62 * size, h + .008, 0, .006, .018, .005, wall)
      for (const s of [-1, 1]) {
        part(s * size, h * .67, 0, .0015, .007, .008, '#355266')
        part(s * size, h * .51, 0, .003, .001, .011, '#e7d7b4')
      }
      if (village.filter(([u, v]) => Math.abs(u - cx) < .113 && Math.abs(v - cz) < .084).length >= count) break
    }
  }
  // Basalt boulders at the foot of the cliffs.
  for (let i = 0; i < 3400; i++) {
    const x = -1.78 + 2.68 * rand(), z = -2.18 + 2.98 * rand(), d = distanceToSea(x, z)
    if (Math.abs(d) > .064) continue
    const r = .005 + .036 * rand() ** 2
    if (!clear(x, z, r)) continue
    const y = Math.max(level - r * .38, Math.min(level + r * .8, height(x, z) - r * .56))
    make(pebble, x, y, z, r, r * (.52 + rand() * .9), r * .76, pick(['#4e4844', '#554f4d', '#554d48', '#69605a']), rand(), rand() * 6, .16)
  }

  // Tree crowns follow gullies, leaving the road and the open fields visible.
  for (let i = 0; i < 8600; i++) {
    const x = -1.65 + 2.30 * rand(), z = -1.95 + 2.60 * rand()
    if (distanceToSea(x, z) > -.034 || !clear(x, z, .016)) continue
    const cluster = noise(x * 9, z * 8) + n(x * 34, z * 34) * .3
    if (cluster < .39 && rand() > .18) continue
    if (Math.abs(x - houseX) < .023 && z > .17 && z < .31) continue
    const y = height(x, z)
    const r = (.0048 + rand() ** 2 * .0115) * (z < -.52 ? .86 : 1)
    const tall = cluster > .46 && rand() > .56 && z < .22
    const h = tall ? r * 1.83 : r
    if (Math.abs(height(x + .008, z) - height(x - .008, z)) > .032 || Math.abs(height(x, z + .008) - height(x, z - .008)) > .032) continue
    if (tall) {
      make(tube, x, y + h * .28, z, r * .18, h * .62, r * .18, '#5b4331', .06, rand() * 6, .05)
      make(treeCrownGeo, x, y + h * .06, z, r * 1.08, h * .95, r * 1.02, pick(greens), .08, rand() * 6, .06, leaves)
    } else {
      make(bushGeo, x, y + h * .24, z, r, h, r * .95, pick(greens), .14, rand() * 6, .12, leaves)
    }
  }
  // Irregular verge plants at road level, in one batch.
  for (let i = 0; i < 1800; i++) {
    const x = rand() * 1.14 - .69, z = rand() * .76 - .372
    const { offset } = survey(x, z)
    if (Math.abs(offset) < .03 || Math.abs(offset) > .076 || distanceToSea(x, z) > -.042 || Math.abs(x - houseX) < .02) continue
    const r = .002 + rand() ** 2 * .005
    const y = height(x, z)
    make(bushGeo, x, y + r * .25, z, r, r * 1.25, r, pick(greens), .15, rand() * 6, .20, leaves)
    if (rand() < .27) make(pebble, x, y + r * 1.12, z, .0016, .0015, .0016, pick(['#fff9c6', '#f6b934', '#b7b6e3']))
  }
  // Path to the main house.
  for (let i = 0; i < 23; i++) {
    const z = .196 + .0039 * i
    make(box, houseX, height(houseX, z) - .009, z, .023, .027, .004, '#b6a27f')
  }
  // Narrow, dry-stone field boundaries.
  for (const [x, z, width, slope] of [[-.531, .152, .082, -.19], [-.476, .188, .117, -.08],
  [-.293, .195, .133, -.24], [-.224, .17, .147, .19], [-.164, .075, .128, .06],
  [-.407, -.148, .22, .1], [-.392, -.183, .185, .085], [-.35, -.21, .15, .1]]) {
    for (let i = 0; i < 30; i++) {
      const u = x + i * width / 30, v = z + i * width * slope / 30
      if (!clear(u, v, .002)) continue
      make(box, u, height(u, v) - .004, v, width / 29, .015, .004, '#7c745d', 0, -slope)
    }
  }
  return panes
}

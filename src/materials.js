// 材质中心：为展示箱、地质剖面、高山岩石、树林与流动水体提供标准 PBR 材质。
// 全工程唯一材质入口，无 DOM 贴图（使用 DataTexture + Procedural Noise）。
import * as THREE from 'three'
import {
  dataTexture, makeNoise, normalFromHeight, fbm, rng,
} from './kit/textures.js'

function waterNormal({ seed = 42, size = 256 }) {
  const n = makeNoise(seed)
  const key = `water:${seed}`
  const heights = new Float32Array(size * size)
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const u = x / size, v = y / size
    heights[y * size + x] = fbm(n, u * 9, v * 9, 4, 3) * 0.65
      + fbm(n, u * 22, v * 22, 3, 2) * 0.35
  }
  return normalFromHeight(key + ':n', size, heights, 1.6)
}

function brushedMetal(seed = 81) {
  const size = 256, n = makeNoise(seed), key = `brushed:${seed}`
  const heights = new Float32Array(size * size)
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    heights[y * size + x] = n(x / size * 160, y / size * 3, 160, 3)
  }
  return {
    map: dataTexture(key + ':c', size, (u, v) => {
      const t = 0.82 + (n(u * 160, v * 3, 160, 3) - 0.5) * 0.10
      return [t * 1.02, t * 0.96, t * 0.88]
    }),
    normalMap: normalFromHeight(key + ':n', size, heights, 0.38),
    roughnessMap: dataTexture(key + ':r', size, (u, v) => {
      const r = 0.24 + n(u * 160, v * 3, 160, 3) * 0.18
      return [r, r, r]
    }, { srgb: false }),
  }
}

function iceSurface(seed = 77) {
  const size = 512, n = makeNoise(seed), key = `ice-detail:${seed}`
  const height = (u, v) => {
    const crack = Math.abs(fbm(n, u, v, 4, 3) - 0.5)
    return fbm(n, u, v, 12, 4) * 0.35 + (crack < 0.006 ? -0.65 : 0)
  }
  const heights = new Float32Array(size * size)
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) heights[y * size + x] = height(x / size, y / size)
  return {
    map: dataTexture(key + ':c', size, (u, v) => {
      const base = 0.84 + (fbm(n, u, v, 5, 4) - 0.5) * 0.18
      const crack = Math.abs(fbm(n, u, v, 4, 3) - 0.5) < 0.006 ? 0.14 : 0
      const t = Math.min(1, base + crack)
      return [t * 0.94, t * 0.98, t]
    }),
    normalMap: normalFromHeight(key + ':n', size, heights, 1.25),
    roughnessMap: dataTexture(key + ':r', size, (u, v) => {
      const r = 0.1 + fbm(n, u, v, 8, 3) * 0.26
      return [r, r, r]
    }, { srgb: false }),
  }
}

// 暗室展陈环境贴图：顶部暖色灯带 + 一侧冷光，供黄铜与玻璃反射
export function createStudioEnvironment() {
  const w = 256, h = 128, data = new Uint8Array(w * h * 4)
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const v = y / (h - 1), u = x / (w - 1)
    let r = 40 + v * 24, g = 38 + v * 22, b = 34 + v * 20
    const topLight = Math.exp(-((v - 0.88) ** 2) / 0.015)
    r += topLight * 220
    g += topLight * 195
    b += topLight * 145
    const sideLight = Math.exp(-((u - 0.22) ** 2) / 0.03) * Math.exp(-((v - 0.5) ** 2) / 0.08)
    r += sideLight * 90
    g += sideLight * 110
    b += sideLight * 140
    const i = (y * w + x) * 4
    data[i] = Math.min(255, r)
    data[i + 1] = Math.min(255, g)
    data[i + 2] = Math.min(255, b)
    data[i + 3] = 255
  }
  const tex = new THREE.DataTexture(data, w, h)
  tex.mapping = THREE.EquirectangularReflectionMapping
  tex.colorSpace = THREE.SRGBColorSpace
  tex.needsUpdate = true
  return tex
}

// 暖色展陈背景：中心有柔和的艺术馆展厅柔光，向四周平滑过渡到深邃暖炭黑
export function createBackdrop() {
  const w = 256, h = 256, data = new Uint8Array(w * h * 4)
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const u = x / (w - 1), v = y / (h - 1)
    // 展陈聚光灯中心微偏上方
    const dx = (u - 0.5) * 1.4, dy = (v - 0.56) * 1.8
    const dist = Math.hypot(dx, dy)
    const spot = Math.exp(-dist * dist * 1.8)
    // 中心暖柔灰褐 -> 边缘深沉暖炭黑
    const r = THREE.MathUtils.lerp(32, 78, spot)
    const g = THREE.MathUtils.lerp(27, 68, spot)
    const b = THREE.MathUtils.lerp(23, 58, spot)
    const i = (y * w + x) * 4
    data[i] = r; data[i + 1] = g; data[i + 2] = b; data[i + 3] = 255
  }
  const tex = new THREE.DataTexture(data, w, h)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.needsUpdate = true
  return tex
}

export function createMaterials() {
  const brushed = brushedMetal(81)
  const iceTex = iceSurface(77)

  // 木质贴图
  const woodNoise = makeNoise(19)
  const woodGrain = dataTexture('base:wood:grain', 256, (u, v) => {
    const ring = Math.sin(v * 28 + fbm(woodNoise, u * 3, v * 12, 3, 2) * 5)
    const c = 0.68 + ring * 0.16 + (woodNoise(u * 80, v * 6, 80, 6) - 0.5) * 0.08
    return [c * 0.72, c * 0.44, c * 0.28]
  })

  // 地质与岩石贴图
  const rockNoise = makeNoise(31)
  const mineral = {
    map: dataTexture('strata:mineral', 256, (u, v) => {
      const g = 0.78 + (fbm(rockNoise, u * 12, v * 12, 4, 3) - 0.5) * 0.22
      return [g * 1.02, g * 0.99, g * 0.95]
    }),
    normalMap: normalFromHeight('strata:norm', 256, (() => {
      const h = new Float32Array(256 * 256)
      for (let y = 0; y < 256; y++) for (let x = 0; x < 256; x++) {
        h[y * 256 + x] = fbm(rockNoise, x / 256 * 16, y / 256 * 16, 4, 3)
      }
      return h
    })(), 0.95),
    roughnessMap: dataTexture('strata:rough', 256, (u, v) => {
      const r = 0.75 + rockNoise(u * 16, v * 16, 16, 3) * 0.2
      return [r, r, r]
    }, { srgb: false }),
  }

  // 树叶与树皮贴图（细腻自然的树冠叶团肌理）
  const leafNoise = makeNoise(63)
  const leafTex = {
    normalMap: normalFromHeight('broadleaf:foliage:n', 256, (() => {
      const h = new Float32Array(256 * 256)
      for (let y = 0; y < 256; y++) for (let x = 0; x < 256; x++) {
        h[y * 256 + x] = fbm(leafNoise, x / 256 * 28, y / 256 * 28, 4, 2)
      }
      return h
    })(), 0.75),
  }

  const needleNoise = makeNoise(63)
  const needleTex = {
    map: dataTexture('pine:needles:v3', 128, (u, v) => {
      const ridge = Math.abs(Math.sin(u * Math.PI * 16.0 + needleNoise(u * 16, v * 8, 16, 2) * 2.0))
      const c = 0.72 + ridge * 0.28
      return [c * 0.85, c * 1.08, c * 0.90]
    }),
    normalMap: normalFromHeight('pine:needles:n:v3', 128, (() => {
      const h = new Float32Array(128 * 128)
      for (let y = 0; y < 128; y++) for (let x = 0; x < 128; x++) {
        h[y * 128 + x] = Math.abs(Math.sin((x / 128) * Math.PI * 16.0)) * 0.75 + needleNoise(x / 128 * 24, y / 128 * 24, 24, 2) * 0.25
      }
      return h
    })(), 0.75),
  }
  const barkNoise = makeNoise(52)
  const barkTex = {
    map: dataTexture('pine:bark', 128, (u, v) => {
      const c = 0.75 + (barkNoise(u * 60, v * 8, 60, 4) - 0.5) * 0.22
      return [c, c * 0.88, c * 0.75]
    }),
    normalMap: normalFromHeight('pine:bark:n', 128, (() => {
      const h = new Float32Array(128 * 128)
      for (let y = 0; y < 128; y++) for (let x = 0; x < 128; x++) {
        h[y * 128 + x] = barkNoise(x / 128 * 40, y / 128 * 8, 40, 3)
      }
      return h
    })(), 1.1),
  }

  const snowNoise = makeNoise(91)
  const snowTex = {
    normalMap: normalFromHeight('snow:fine:n', 128, (() => {
      const h = new Float32Array(128 * 128)
      for (let y = 0; y < 128; y++) for (let x = 0; x < 128; x++) {
        h[y * 128 + x] = snowNoise(x / 128 * 24, y / 128 * 24, 24, 2)
      }
      return h
    })(), 0.45),
  }

  // 展陈木质地板
  const floorTex = dataTexture('floor:parquet', 256, (u, v) => {
    const plank = Math.floor(v * 8)
    const seam = (v * 8) % 1 < 0.04 ? 0.35 : 1
    const shift = (plank % 2) * 0.5
    const headSeam = ((u + shift) * 3) % 1 < 0.02 ? 0.4 : 1
    const grain = 0.72 + (woodNoise((u + shift) * 40, v * 12, 40, 4) - 0.5) * 0.18
    const val = grain * seam * headSeam
    return [val * 0.48, val * 0.34, val * 0.22]
  })

  // 原型图 3D 小屋雪松木瓦屋顶贴图 (Overlapping Cedar Shakes)
  const shingleNoise = makeNoise(88)
  const roofShingleTex = (() => {
    const size = 256
    const heightMap = new Float32Array(size * size)
    const map = dataTexture('roof:shingles:v4', size, (u, v) => {
      const numCourses = 12.0
      const courseY = v * numCourses
      const courseIdx = Math.floor(courseY)
      const inCourseY = courseY - courseIdx
      const offset = (courseIdx % 2 === 0) ? 0.0 : 0.5
      const shingleX = u * 16.0 + offset
      const shingleIdx = Math.floor(shingleX)
      const inShingleX = shingleX - shingleIdx
      const isSeam = inShingleX < 0.05 || inShingleX > 0.95
      const isLap = inCourseY < 0.16
      const shingleId = courseIdx * 31 + shingleIdx * 17
      const tone = 0.82 + (shingleNoise(shingleId * 5, shingleId * 11, 32, 2) - 0.5) * 0.28
      const grain = (fbm(shingleNoise, u * 48, v * 12, 3, 2) - 0.5) * 0.12
      // 瓦片底部边缘微倒角高光与搭接阴影
      const bevel = inCourseY > 0.88 ? 1.15 : (inCourseY < 0.14 ? 0.55 : 1.0)
      const val = (tone + grain) * (isSeam ? 0.42 : 1.0) * bevel
      const hVal = (1.0 - inCourseY * 0.85) * (isSeam ? 0.25 : 1.0)
      heightMap[Math.floor(v * size) * size + Math.floor(u * size)] = hVal
      return [val * 0.95, val * 0.85, val * 0.75]
    })
    const normalMap = normalFromHeight('roof:shingles:n:v4', size, heightMap, 1.8)
    return { map, normalMap }
  })()

  // 原型图原木小屋外墙 (Stacked Horizontal Timber Logs)
  const logNoise = makeNoise(53)
  const logWallTex = (() => {
    const size = 256
    const heightMap = new Float32Array(size * size)
    const map = dataTexture('cabin:log:wall:v4', size, (u, v) => {
      const numLogs = 8.0
      const logY = v * numLogs
      const inLogY = logY - Math.floor(logY)
      const logCyl = Math.sin(inLogY * Math.PI)
      const isChink = inLogY < 0.09 || inLogY > 0.91
      const grain = (fbm(logNoise, u * 32.0, v * 6.0, 3, 2) - 0.5) * 0.15
      const val = (0.80 + grain) * (0.65 + logCyl * 0.35) * (isChink ? 0.40 : 1.0)
      heightMap[Math.floor(v * size) * size + Math.floor(u * size)] = logCyl * 0.90
      return [val * 1.0, val * 0.76, val * 0.50]
    })
    const normalMap = normalFromHeight('cabin:log:n:v4', size, heightMap, 1.4)
    return { map, normalMap }
  })()

  // 原型图乱石烟囱与基座贴图 (Fieldstone Masonry)
  const stoneNoise = makeNoise(91)
  const stoneMasonryTex = (() => {
    const size = 256
    const heightMap = new Float32Array(size * size)
    const map = dataTexture('stone:masonry:v3', size, (u, v) => {
      const cu = u * 8.0, cv = v * 12.0
      const iu = Math.floor(cu), iv = Math.floor(cv)
      const fu = cu - iu, fv = cv - iv
      const isMortar = fu < 0.08 || fu > 0.92 || fv < 0.08 || fv > 0.92
      const stoneId = iu * 13 + iv * 29
      const tone = 0.65 + (stoneNoise(stoneId * 7, stoneId * 11, 32, 2) - 0.5) * 0.28
      const rough = (fbm(stoneNoise, u * 32, v * 32, 3, 2) - 0.5) * 0.15
      const hVal = isMortar ? 0.15 : (0.75 + rough)
      heightMap[Math.floor(v * size) * size + Math.floor(u * size)] = hVal
      if (isMortar) return [0.22, 0.21, 0.20]
      const val = Math.max(0.2, tone + rough)
      return [val * 0.56, val * 0.53, val * 0.48]
    })
    const normalMap = normalFromHeight('stone:masonry:n:v3', size, heightMap, 1.3)
    return { map, normalMap }
  })()

  // ---- 材质声明 ----

  // 抛光金黄铜
  const brass = new THREE.MeshStandardMaterial({
    name: '展陈 · 抛光金黄铜', color: '#E8BF65', metalness: 0.90, roughness: 0.24,
    ...brushed, normalScale: new THREE.Vector2(0.24, 0.24),
  })
  const brassDark = new THREE.MeshStandardMaterial({
    name: '展陈 · 沉稳暗古铜', color: '#886835', metalness: 0.85, roughness: 0.38,
    ...brushed, normalScale: new THREE.Vector2(0.3, 0.3),
  })
  const baseWoodMat = new THREE.MeshStandardMaterial({
    name: '展陈 · 胡桃木底座', color: '#563824', map: woodGrain, roughness: 0.45, metalness: 0.03,
  })
  const floor = new THREE.MeshStandardMaterial({
    name: '展陈 · 深色木地板', map: floorTex, roughness: 0.38, metalness: 0.04,
  })
  const glass = new THREE.MeshPhysicalMaterial({
    name: '展陈 · 超白展示玻璃', color: '#FFFFFF', transmission: 1.0, opacity: 1,
    transparent: true, roughness: 0.0, ior: 1.48, thickness: 0.001,
    specularIntensity: 0.25, envMapIntensity: 0.02, depthWrite: false,
  })

  // 真实地层材质库：从下至上分别为 [基岩(0), 碎石(1), 黏土(2), 表土(3)]
  // 严格对照原型图色彩：基岩冷灰沉稳、碎石石英卵石点缀、黏土暖砖红沉积带、表土深润腐殖质
  const strataColors = ['#4D5058', '#747A86', '#B25E35', '#503826']
  const strataNames = ['基岩', '碎石', '黏土', '表土']
  const strata = strataColors.map((c, i) => {
    const size = 256, n = makeNoise(103 + i * 37)
    const map = dataTexture(`strata:layer:${i}`, size, (u, v) => {
      let t = 0.82
      if (i === 0) {
        // 基岩：坚密灰岩与页岩，带有清晰水平节理裂隙与矿脉
        const bed = Math.sin(v * Math.PI * 6.0 + fbm(n, u * 2.0, v * 2.0, 3, 2) * 2.0) * 0.06
        const grain = (fbm(n, u * 12, v * 12, 4, 3) - 0.5) * 0.12
        const vein = Math.abs(fbm(n, u * 8 + 3, v * 3 + 1, 4, 2) - 0.5) < 0.035 ? 0.18 : 0
        t += bed + grain + vein
      } else if (i === 1) {
        // 碎石层：密布大小卵石与石英粒（自然散布的圆形与椭圆鹅卵石）
        const cu = u * 8.0, cv = v * 8.0
        const idU = Math.floor(cu), idV = Math.floor(cv)
        const fu = cu - idU - 0.5, fv = cv - idV - 0.5
        const jitterU = (n(idU * 17, idV * 13, 32, 2) - 0.5) * 0.35
        const jitterV = (n(idU * 11 + 5, idV * 19 + 7, 32, 2) - 0.5) * 0.35
        const pRad = 0.22 + n(idU * 23, idV * 31, 32, 2) * 0.18
        const pDist = Math.hypot(fu - jitterU, fv - jitterV)
        if (pDist < pRad) {
          const pEdge = THREE.MathUtils.smoothstep(pDist / pRad, 1.0, 0.8)
          const pTone = (n(idU * 7 + 3, idV * 29 + 11, 32, 2) - 0.5) * 0.32
          t += (pTone + 0.05) * pEdge
        } else {
          t += (fbm(n, u * 20, v * 20, 4, 2) - 0.5) * 0.12
        }
      } else if (i === 2) {
        // 黏土层：微波状沉积色带，温润砖红层理
        const silt = Math.sin(v * Math.PI * 10.0 + (fbm(n, u * 3.0, v * 3.0, 3, 2) - 0.5) * 2.0) * 0.08
        const micro = (fbm(n, u * 12, v * 12, 3, 2) - 0.5) * 0.10
        t += silt + micro
      } else {
        // 表土层：富含有机质的腐殖质与植物微根系纤维
        const humus = (fbm(n, u * 12, v * 12, 4, 2) - 0.5) * 0.14
        const fibers = (fbm(n, u * 24, v * 8, 4, 2) - 0.5) * 0.08
        t += humus + fibers
      }
      const val = THREE.MathUtils.clamp(t, 0.2, 1.0)
      return [val, val * 0.98, val * 0.95]
    })
    return new THREE.MeshStandardMaterial({
      name: `地层 · ${strataNames[i]}`, color: c, map,
      normalMap: mineral.normalMap, normalScale: new THREE.Vector2(0.25, 0.25),
      roughnessMap: mineral.roughnessMap, roughness: 0.78,
    })
  })

  const terrain = new THREE.MeshStandardMaterial({
    name: '地形 · 岩雪与草甸', vertexColors: true, roughness: 0.86, metalness: 0.02,
    map: mineral.map, normalMap: mineral.normalMap, normalScale: new THREE.Vector2(0.85, 0.85),
    roughnessMap: mineral.roughnessMap,
  })
  const rock = new THREE.MeshStandardMaterial({
    name: '散石 · 灰岩', color: '#888278', ...mineral, roughness: 0.88,
    normalScale: new THREE.Vector2(0.65, 0.65),
  })
  const pine = new THREE.MeshStandardMaterial({
    name: '松树 · 针叶', color: '#FFFFFF', ...needleTex, roughness: 0.44, metalness: 0.01,
    normalScale: new THREE.Vector2(0.55, 0.55),
  })
  const pineSnow = new THREE.MeshStandardMaterial({
    name: '松树 · 枝头积雪', color: '#E8ECEF', ...snowTex, roughness: 0.9,
    normalScale: new THREE.Vector2(0.32, 0.32),
  })
  const bark = new THREE.MeshStandardMaterial({
    name: '树干 · 褐树皮', color: '#4A3626', ...barkTex, roughness: 0.94,
    normalScale: new THREE.Vector2(0.72, 0.72),
  })
  const deadwood = new THREE.MeshStandardMaterial({
    name: '枯树 · 暗褐枝杈', color: '#3E3229', ...barkTex, roughness: 0.96,
    normalScale: new THREE.Vector2(0.8, 0.8),
  })
  const cabinWall = new THREE.MeshStandardMaterial({
    name: '小屋 · 原木墙', color: '#BD8048', ...logWallTex, roughness: 0.60,
    normalScale: new THREE.Vector2(1.3, 1.3),
  })
  const cabinRoof = new THREE.MeshStandardMaterial({
    name: '小屋 · 屋顶雪松木瓦', color: '#A28E7C', ...roofShingleTex, roughness: 0.68,
    normalScale: new THREE.Vector2(1.6, 1.6),
  })
  const roofSnow = new THREE.MeshStandardMaterial({
    name: '小屋 · 屋顶积雪', color: '#E8ECEF', ...snowTex, roughness: 0.9,
  })
  const stone = new THREE.MeshStandardMaterial({
    name: '小屋 · 石砌烟囱与地基', color: '#78746E', ...stoneMasonryTex, roughness: 0.85,
    normalScale: new THREE.Vector2(1.1, 1.1),
  })
  const door = new THREE.MeshStandardMaterial({
    name: '小屋 · 木门', color: '#442E1E', map: woodGrain, roughness: 0.70,
  })
  const windowGlow = new THREE.MeshStandardMaterial({
    name: '小屋 · 暖窗', color: '#FFF2D2', emissive: '#FFB84D', emissiveIntensity: 2.2, roughness: 0.2,
  })
  const windowFrame = new THREE.MeshStandardMaterial({
    name: '小屋 · 白木窗框与十字格', color: '#FFFFFF', roughness: 0.25,
  })
  const windowShutter = new THREE.MeshStandardMaterial({
    name: '小屋 · 黑色木百叶窗板', color: '#16181B', roughness: 0.50,
  })
  const ironHardware = new THREE.MeshStandardMaterial({
    name: '小屋 · 铁制铰链与桶箍', color: '#202226', metalness: 0.75, roughness: 0.45,
  })
  const cloud = new THREE.MeshStandardMaterial({
    name: '云 · 柔白', color: '#F6F7FA', roughness: 1, emissive: '#CCD1D9', emissiveIntensity: 0.28,
  })
  const ice = new THREE.MeshPhysicalMaterial({
    name: '湖面 · 冬冰', color: '#B2D2E4', ...iceTex, roughness: 0.16, metalness: 0,
    normalScale: new THREE.Vector2(0.55, 0.55), transparent: true, opacity: 0.90,
    clearcoat: 0.85, clearcoatRoughness: 0.08, ior: 1.31, envMapIntensity: 1.4,
  })

  // 物理清透水面（参考 evanw/webgl-water：极清透折射度、极低粗糙度、强高光反光、全套菲涅尔）
  const lakeWater = new THREE.MeshPhysicalMaterial({
    name: '湖面 · 清水波纹', color: '#16B2C8', roughness: 0.012, metalness: 0.0,
    transparent: true, opacity: 0.32, depthWrite: false, normalMap: waterNormal({ seed: 11 }),
    normalScale: new THREE.Vector2(0.20, 0.20), clearcoat: 1.0, clearcoatRoughness: 0.02,
    ior: 1.333, specularIntensity: 2.2, envMapIntensity: 0.85,
  })

  // 湖底材质（支持水下焦散折射网纹投影与金黄细砂河床）
  const lakeBed = new THREE.MeshStandardMaterial({
    name: '湖底 · 砂石与深水', color: '#466870', ...mineral, roughness: 0.68,
    normalScale: new THREE.Vector2(0.4, 0.4),
  })

  // 湖泊生态：手作木舟、游鱼群、睡莲与香蒲芦苇材质
  const boatWood = new THREE.MeshStandardMaterial({
    name: '木舟 · 雪松外板', color: '#724E32', map: woodGrain, roughness: 0.54,
  })
  const boatInterior = new THREE.MeshStandardMaterial({
    name: '木舟 · 胡桃木内肋与坐板', color: '#523824', roughness: 0.62,
  })
  const boatOar = new THREE.MeshStandardMaterial({
    name: '木舟 · 白蜡木桨', color: '#A88D6E', roughness: 0.50,
  })
  const rope = new THREE.MeshStandardMaterial({
    name: '系泊绳 · 麻绳', color: '#A29074', roughness: 0.95,
  })
  const fishTrout = new THREE.MeshPhysicalMaterial({
    name: '游鱼 · 高山彩斑鳟', color: '#4E7A68', roughness: 0.16, metalness: 0.20,
    clearcoat: 0.90, clearcoatRoughness: 0.08, transparent: true, opacity: 0.88,
  })
  const fishKoi = new THREE.MeshPhysicalMaterial({
    name: '游鱼 · 金鳞锦鲤', color: '#E07824', emissive: '#663000', emissiveIntensity: 0.25,
    roughness: 0.18, metalness: 0.15, clearcoat: 0.85, transparent: true, opacity: 0.90,
  })
  const lilyPad = new THREE.MeshStandardMaterial({
    name: '湖面 · 睡莲叶片', color: '#2C6E3C', roughness: 0.38,
  })
  const lilyFlower = new THREE.MeshStandardMaterial({
    name: '湖面 · 睡莲花瓣', color: '#FFF8F6', roughness: 0.35,
  })
  const cattailSpike = new THREE.MeshStandardMaterial({
    name: '湖畔 · 香蒲花序', color: '#4E3424', roughness: 0.95,
  })
  const cattailStem = new THREE.MeshStandardMaterial({
    name: '湖畔 · 芦苇茎秆', color: '#587E3E', roughness: 0.65,
  })

  // 冰瀑晶莹蓝冰（冬日壮丽冰瀑：高透光、折射冰川蓝）
  const glacierIce = new THREE.MeshPhysicalMaterial({
    name: '冰瀑 · 冰川蓝冰', color: '#BCE4F4', roughness: 0.12, transmission: 0.82,
    opacity: 0.92, transparent: true, thickness: 0.05, ior: 1.31,
    clearcoat: 0.90, clearcoatRoughness: 0.06, envMapIntensity: 1.5,
  })
  const frostRime = new THREE.MeshStandardMaterial({
    name: '冰瀑 · 霜挂边缘', color: '#F0F6FA', roughness: 0.92,
  })

  // 秋季水面漂浮落叶材质
  const autumnLeaf = new THREE.MeshStandardMaterial({
    name: '水面 · 秋季浮叶', color: '#D64E18', roughness: 0.65, side: THREE.DoubleSide,
  })

  // 原型图 3D 多孔叶簇贴图（具有清晰的独立叶片轮廓与透光空隙，灰阶调光供 instanceColor 赋色）
  const leafCardTex = (() => {
    const size = 128
    const leaves = [
      [0.5, 0.5, 0.42, 0.16, 0.20],
      [0.5, 0.5, 0.38, 0.15, 1.15],
      [0.5, 0.5, 0.44, 0.17, 2.12],
      [0.5, 0.5, 0.40, 0.16, 3.25],
      [0.5, 0.5, 0.36, 0.14, 4.30],
      [0.5, 0.5, 0.42, 0.16, 5.35],
      [0.52, 0.48, 0.28, 0.13, 0.72],
      [0.48, 0.52, 0.30, 0.13, 2.65],
      [0.51, 0.51, 0.29, 0.12, 4.85],
    ]
    return dataTexture('foliage:leafcard:v4', size, (u, v) => {
      let inLeaf = false
      let lum = 0
      for (const [cx, cy, len, wid, ang] of leaves) {
        const dx = u - cx, dy = v - cy
        const cosA = Math.cos(ang), sinA = Math.sin(ang)
        const lx = (dx * cosA + dy * sinA) / len
        const ly = (-dx * sinA + dy * cosA) / wid
        if (lx >= 0.04 && lx <= 0.98) {
          const shape = Math.sin(lx * Math.PI) * (1.12 - 0.22 * lx)
          const serration = 1.0 + Math.sin(lx * 42.0) * 0.08
          if (Math.abs(ly) < shape * serration) {
            inLeaf = true
            const vein = Math.abs(ly) < 0.07 ? 0.84 : 1.0
            const edge = Math.abs(ly) / (shape * serration)
            lum = (0.76 + (1.0 - edge) * 0.22) * vein
            break
          }
        }
      }
      return inLeaf ? [lum * 0.94, lum * 1.04, lum * 0.90, 1.0] : [0, 0, 0, 0]
    })
  })()

  // 原型图白桦树皮贴图（清爽银白灰底色 + 真实黑色横向皮孔与树节）
  const birchBark = dataTexture('broadleaf:birch:bark:v3', 128, (u, v) => {
    const lenticel = Math.sin(v * 48.0 + barkNoise(u * 12.0, v * 3.0, 12, 3) * 6.5)
    const isSpot = Math.abs(lenticel) > 0.92 && barkNoise(u * 32.0, v * 12.0, 32, 4) > 0.40
    const ringBand = Math.abs(Math.sin(v * 16.0)) > 0.96 ? 0.85 : 1.0
    const base = (0.84 + (barkNoise(u * 12.0, v * 24.0, 12, 6) - 0.5) * 0.09) * ringBand
    if (isSpot) return [0.18, 0.16, 0.15]
    return [base * 0.96, base * 0.98, base * 0.93]
  })

  // 丰满自然阔叶林材质（原型图多孔叶簇，支持自然绿意微变色）
  const broadleaf = new THREE.MeshStandardMaterial({
    name: '阔叶树 · 原型多孔叶簇', color: '#FFFFFF', map: leafCardTex,
    normalMap: leafTex.normalMap, normalScale: new THREE.Vector2(0.40, 0.40),
    alphaTest: 0.36, side: THREE.DoubleSide, roughness: 0.46, metalness: 0.01,
  })
  const broadleafTrunk = new THREE.MeshStandardMaterial({
    name: '阔叶树 · 原型白桦树干', map: birchBark, roughness: 0.78, metalness: 0.02,
    normalMap: barkTex.normalMap, normalScale: new THREE.Vector2(0.60, 0.60),
  })
  const shrub = new THREE.MeshStandardMaterial({
    name: '灌木 · 丛绿', color: '#54883A', roughness: 0.75,
    normalMap: leafTex.normalMap, normalScale: new THREE.Vector2(0.35, 0.35),
  })

  // 原型图 3D 立体草叶材质（支持风动与次表面散射）
  const grass = new THREE.MeshStandardMaterial({
    name: '草地 · 立体草叶', vertexColors: true, side: THREE.DoubleSide,
    roughness: 0.50, metalness: 0.0,
  })

  // 原型图草甸野花材质（红、白、黄、蓝，使用 InstancedMesh instanceColor 着色）
  const wildflower = new THREE.MeshStandardMaterial({
    name: '草地 · 原型野花', side: THREE.DoubleSide,
    roughness: 0.40, metalness: 0.0,
  })

  // 地质截面悬垂须根材质（原型图剖面根系细节）
  const hangingRoot = new THREE.MeshStandardMaterial({
    name: '地质 · 截面须根', color: '#684A32', roughness: 0.85,
  })

  // 顶框荧光青 LED 光带
  const neonCyan = new THREE.MeshBasicMaterial({
    name: '顶框 · 荧光青光带', color: '#58FFDE',
  })
  const neonCyanGlow = new THREE.MeshBasicMaterial({
    name: '顶框 · 荧光光晕', color: '#3CF5CF', transparent: true, opacity: 0.52,
    blending: THREE.AdditiveBlending, depthWrite: false,
  })

  // 气压计表盘
  const gaugeDialTex = dataTexture('gauge:dial:v2', 256, (u, v) => {
    const dx = u - 0.5, dy = v - 0.5
    const r = Math.hypot(dx, dy) * 2
    if (r > 1) return [0.58, 0.46, 0.28]
    if (r > 0.91) return [0.85, 0.68, 0.40]
    if (r > 0.86) return [0.24, 0.19, 0.13]
    let val = 0.94
    const angle = Math.atan2(dy, dx)
    if (r > 0.73 && r < 0.83) {
      const seg = Math.abs(Math.sin(angle * 30))
      if (seg > 0.93) val = 0.18
      const maj = Math.abs(Math.sin(angle * 6))
      if (maj > 0.96) val = 0.12
    }
    const needleAngle = -0.65
    const diffAngle = Math.abs(Math.atan2(Math.sin(angle - needleAngle), Math.cos(angle - needleAngle)))
    if (diffAngle < 0.05 && r < 0.75) val = 0.1
    if (r < 0.13) return [0.75, 0.60, 0.35]
    return [val * 0.97, val * 0.95, val * 0.89]
  })
  const gaugeDial = new THREE.MeshStandardMaterial({
    name: '底座 · 气压计表盘', map: gaugeDialTex, roughness: 0.3, metalness: 0.1,
  })

  const smoke = new THREE.SpriteMaterial({
    name: '炊烟 · 软烟粒', color: '#C8C9CC', transparent: true, opacity: 0.4,
    depthWrite: false, map: softDisc(),
  })
  const snowflake = new THREE.PointsMaterial({
    name: '降雪 · 雪粒', color: '#F4F7FA', size: 0.009, transparent: true, opacity: 0.9,
    depthWrite: false, map: softDisc(), alphaTest: 0.05,
  })

  return {
    brass, brassDark, baseWood: baseWoodMat, floor, glass, strata, terrain, rock,
    pine, pineSnow, bark, deadwood, cabinWall, cabinRoof, roofSnow, stone, door,
    windowGlow, windowFrame, windowShutter, ironHardware, cloud, ice, lakeWater, lakeBed, smoke, snowflake,
    broadleaf, broadleafTrunk, shrub, neonCyan, neonCyanGlow, gaugeDial,
    grass, wildflower, hangingRoot, glacierIce, frostRime, autumnLeaf,
    boatWood, boatInterior, boatOar, rope, fishTrout, fishKoi,
    lilyPad, lilyFlower, cattailSpike, cattailStem,
  }
}

let discCache = null
export function softDisc() {
  if (discCache) return discCache
  const size = 64, data = new Uint8Array(size * size * 4)
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const dx = (x + 0.5) / size - 0.5, dy = (y + 0.5) / size - 0.5
    const d = Math.hypot(dx, dy) * 2
    const a = Math.max(0, 1 - d)
    const i = (y * size + x) * 4
    data[i] = data[i + 1] = data[i + 2] = 255
    data[i + 3] = Math.round(255 * a * a)
  }
  discCache = new THREE.DataTexture(data, size, size)
  discCache.needsUpdate = true
  return discCache
}
// 地形：群峰高度场、真实地质断层剖面（表土/黏土/碎石/基岩）、河床与湖盆。
// 贴合设计稿图一：高耸嶙峋的刀削花岗岩双主峰、深邃瀑布峡谷、以及前缘透亮的四层连续地质横截面。
import * as THREE from 'three'
import { makeNoise, fbm } from './kit/textures.js'

const noise = makeNoise(2026)

export const GROUND = 0.165 // 地表基准高程

// 湖泊（位于右下方，前缘切出完整剖面，对齐图二开阔湖域）
export const LAKE = {
  x: 0.25, z: 0.36, rx: 0.34, rz: 0.26,
  level: 0.148, bed: 0.048, front: 0.56,
}
export const LAKE_FRONT_HALF = Math.sqrt(
  Math.max(0, 1 - ((LAKE.front - LAKE.z) / LAKE.rz) ** 2),
) * LAKE.rx // 湖前缘切口半宽 ≈ 0.22m

// 群峰架构（严格对齐目标参考图 media_1795059544712_5714ac76.jpg Weatherglass 原型图）：
// 拥有 4 大清晰地质山体：左侧多层台阶断崖山、中央金字塔奇峰、中央开阔高山草甸山谷、右侧多尖角主峰群与右翼低缓肩山
export const PEAKS = [
  // 1. 左侧大断崖巍峨山体 (原型图：宽阔宏伟的水平岩层断崖山体)
  { x: -0.45, z: -0.34, h: 0.52, rx: 0.32, rz: 0.28, steepness: 1.15, ridgeOffset: 0.52, ridgeArms: 3, seed: 3.1 },
  // 左峰西北卫峰冠 (形成开阔多峰山冠，杜绝尖顶圆锥)
  { x: -0.56, z: -0.36, h: 0.48, rx: 0.20, rz: 0.18, steepness: 1.25, ridgeOffset: 1.10, ridgeArms: 3, seed: 7.4 },
  // 左峰东北向侧脊 (连接瀑布左壁)
  { x: -0.36, z: -0.40, h: 0.46, rx: 0.20, rz: 0.18, steepness: 1.25, ridgeOffset: 0.20, ridgeArms: 3, seed: 8.6 },
  // 左后方雄浑背景山体
  { x: -0.68, z: -0.32, h: 0.42, rx: 0.24, rz: 0.22, steepness: 1.20, ridgeOffset: 0.60, ridgeArms: 3, seed: 33.4 },

  // 2. 中央中景金字塔奇峰 (原型图：瀑布正后方拔地而起的石笋阶梯尖峰)
  { x: -0.06, z: -0.42, h: 0.48, rx: 0.16, rz: 0.15, steepness: 1.45, ridgeOffset: 0.78, ridgeArms: 4, seed: 14.2 },

  // 3. 右侧多尖角主峰群 (原型图最高主峰：多道刀削尖锐石角组成的峥嵘峰冠)
  { x:  0.32, z: -0.32, h: 0.56, rx: 0.28, rz: 0.26, steepness: 1.20, ridgeOffset: 0.85, ridgeArms: 4, seed: 18.5 },
  // 右峰西北卫角 (面向中央草甸山谷)
  { x:  0.26, z: -0.36, h: 0.50, rx: 0.16, rz: 0.15, steepness: 1.35, ridgeOffset: 1.80, ridgeArms: 3, seed: 21.3 },
  // 右峰东北卫角
  { x:  0.38, z: -0.34, h: 0.49, rx: 0.16, rz: 0.15, steepness: 1.30, ridgeOffset: 0.30, ridgeArms: 3, seed: 23.4 },
  // 右峰向阳前侧角
  { x:  0.34, z: -0.25, h: 0.46, rx: 0.16, rz: 0.15, steepness: 1.30, ridgeOffset: 0.80, ridgeArms: 3, seed: 24.2 },

  // 4. 右侧延伸肩部山体 (原型图右侧低矮余脉山体，与主峰隔着一条绿草鞍部)
  { x:  0.58, z: -0.26, h: 0.44, rx: 0.22, rz: 0.20, steepness: 1.25, ridgeOffset: 0.40, ridgeArms: 3, seed: 25.1 },
  // 5. 右侧边缘低缓余脉脊
  { x:  0.70, z: -0.24, h: 0.28, rx: 0.20, rz: 0.18, steepness: 1.20, ridgeOffset: 0.00, ridgeArms: 2, seed: 28.7 },
]

// 蜿蜒河流：从峡谷跌水潭绕过中央草甸、穿过小木桥，平缓注入右侧湖泊
export const RIVER = [
  [-0.065, -0.16], [-0.035, -0.06], [0.015, 0.03], [0.075, 0.09],
  [0.135, 0.14], [0.195, 0.18], [0.255, 0.21],
]
const RIVER_LEVELS = [0.212, 0.194, 0.178, 0.164, 0.154, 0.148, LAKE.level]
export const RIVER_CURVE = new THREE.CatmullRomCurve3(
  RIVER.map(([x, z], i) => new THREE.Vector3(x, RIVER_LEVELS[i], z)),
)
const RIVER_GUIDE = Array.from({ length: 97 }, (_, i) => RIVER_CURVE.getPoint(i / 96))

// 瀑布上游溪涧：从峡谷深处岩台出水
export const HEADWATER = [[-0.075, -0.42], [-0.070, -0.38], [-0.065, -0.34]]
const HEADWATER_LEVELS = [0.395, 0.380, 0.365]
export const HEADWATER_CURVE = new THREE.CatmullRomCurve3(
  HEADWATER.map(([x, z], i) => new THREE.Vector3(x, HEADWATER_LEVELS[i], z)),
)
const HEADWATER_GUIDE = Array.from({ length: 25 }, (_, i) => HEADWATER_CURVE.getPoint(i / 24))
export const FALLS = { x: -0.065, topZ: -0.34, bottomZ: -0.16, width: 0.042 }
export const FALL_LIP = { x: FALLS.x, z: HEADWATER[2][1], y: HEADWATER_LEVELS[2] }
const FALL_BOTTOM = RIVER_CURVE.getPoint(0)

// 瀑布跌水轨迹
export const FALL_CURVE = new THREE.CatmullRomCurve3([
  new THREE.Vector3(FALL_LIP.x, FALL_LIP.y, FALL_LIP.z),
  new THREE.Vector3(-0.065, 0.320, -0.29),
  new THREE.Vector3(-0.064, 0.265, -0.23),
  new THREE.Vector3(-0.064, 0.235, -0.19),
  FALL_BOTTOM.clone(),
])
const FALL_GUIDE = Array.from({ length: 49 }, (_, i) => FALL_CURVE.getPoint(i / 48))

function nearestOnGuide(guide, x, z) {
  let dist = 1e9, level = guide[guide.length - 1].y, progress = 1
  for (let i = 0; i < guide.length - 1; i++) {
    const a = guide[i], b = guide[i + 1]
    const dx = b.x - a.x, dz = b.z - a.z
    const t = THREE.MathUtils.clamp(((x - a.x) * dx + (z - a.z) * dz) / (dx * dx + dz * dz), 0, 1)
    const d = Math.hypot(x - a.x - t * dx, z - a.z - t * dz)
    if (d < dist) {
      dist = d
      level = THREE.MathUtils.lerp(a.y, b.y, t)
      progress = (i + t) / (guide.length - 1)
    }
  }
  return { dist, level, progress }
}

export function riverHalfWidthAt(z) {
  const base = THREE.MathUtils.lerp(0.016, 0.034, THREE.MathUtils.smoothstep(z, -0.16, 0.20))
  return base * (1 + Math.sin(z * 42 + 0.3) * 0.12)
}

function riverInfo(x, z) {
  const info = nearestOnGuide(RIVER_GUIDE, x, z)
  const e = ((x - LAKE.x) / LAKE.rx) ** 2 + ((z - LAKE.z) / LAKE.rz) ** 2
  const lakeBlend = 1 - THREE.MathUtils.smoothstep(e, 0.88, 1.25)
  info.level = THREE.MathUtils.lerp(info.level, LAKE.level, lakeBlend)
  return info
}

export function riverLevelAt(x, z) {
  return riverInfo(x, z).level
}

function headwaterInfo(x, z) {
  return nearestOnGuide(HEADWATER_GUIDE, x, z)
}

export function headwaterLevelAt(x, z) {
  return headwaterInfo(x, z).level
}

// 真实高山角峰地貌：多频带刺状分形 (Ridged Multifractal) 与辐射刀削山脊 (Arêtes)
function ridgedNoise(nx, nz, octaves = 3) {
  let sum = 0, amp = 0.5, freq = 1.0
  for (let o = 0; o < octaves; o++) {
    const n = noise(nx * freq, nz * freq, freq, freq)
    const r = 1.0 - Math.abs(n * 2.0 - 1.0)
    sum += r * r * amp
    freq *= 2.08
    amp *= 0.52
  }
  return sum
}

// 险峻角峰与辐射刃脊计算：生成锋利、多棱角、天然断崖的花岗岩奇峰
function peakElevation(x, z, p) {
  const dx = x - p.x, dz = z - p.z
  const radDist = Math.hypot(dx / p.rx, dz / p.rz)
  if (radDist >= 1.0) return 0.0

  const angle = Math.atan2(dz, dx)
  const arms = p.ridgeArms || 3
  const ridgeAngle = (angle - (p.ridgeOffset || 0)) * arms * 0.5

  // 刀削刃脊 (Arêtes): 沿山脊凸起，在冰斗/山谷(couloir)深陷
  const ridgeMod = Math.pow(Math.abs(Math.cos(ridgeAngle)), 2.4)
  const couloirMod = Math.pow(Math.abs(Math.sin(ridgeAngle)), 1.8)

  // 沿刃脊有效距离延展，冰斗内更陡峭下切
  const effectiveDist = radDist * (1.14 - ridgeMod * 0.32)
  if (effectiveDist >= 1.0) return 0.0

  const w = 1.0 - effectiveDist
  // 陡峭角峰剖面
  let elev = p.h * Math.pow(w, p.steepness || 1.18)

  // 刃脊骨架突起
  elev += ridgeMod * 0.036 * Math.pow(w, 1.3)
  // 冰斗下切凹槽
  elev -= couloirMod * 0.016 * Math.pow(w, 1.5)

  // 花岗岩天然三维节理与粗粝刻面 (杜绝平滑土包)
  const rockRugged = (fbm(noise, (x - p.x) * 11.0 + (p.seed || 1.0), (z - p.z) * 11.0 + (p.seed || 1.0) * 1.6, 3, 2) - 0.5) * 0.032 * Math.pow(w, 1.1)
  elev += rockRugged

  return Math.max(0.0, elev)
}

// 八边形 / 多面体低多边形度量（形成平直刻面与直角/钝角岩壁断崖，杜绝同心圆泥土包）
function octMetric(dx, dz, rx, rz) {
  const u = Math.abs(dx / rx)
  const v = Math.abs(dz / rz)
  return Math.max(u, v, (u + v) * 0.72)
}

// 4级宏伟地质砌体岩阶 (4-Tier Architectural Masonry Strata)
function applyStrata(elev, stepH = 0.082, shelfRatio = 0.64) {
  if (elev <= 0.015) return elev
  const tierIdx = Math.floor(elev / stepH)
  const frac = (elev % stepH) / stepH
  if (frac < shelfRatio) {
    // 平坦石阶台面 (Tread): 保持极小微坡 (0.004m)，供草甸与松树扎根
    return tierIdx * stepH + frac * 0.004
  } else {
    // 垂直断崖石壁 (Riser): 陡峭拔升至上一级台地
    const t = (frac - shelfRatio) / (1.0 - shelfRatio)
    const smoothT = t * t * (3.0 - 2.0 * t)
    return tierIdx * stepH + shelfRatio * 0.004 + smoothT * (stepH - shelfRatio * 0.004)
  }
}

export function heightAt(x, z) {
  let h = GROUND

  // 1. 左侧大断崖台阶山体 (Left Massif: x: -0.78 ~ -0.18, z: -0.55 ~ -0.16)
  // 宽阔、厚重的多层方块石阶断崖大山（原型图左侧标志性阶梯断崖）
  const leftDx = x - (-0.46)
  const leftDz = z - (-0.35)
  const leftDist = octMetric(leftDx, leftDz, 0.30, 0.20)
  if (leftDist < 1.0) {
    const baseW = Math.max(0, 1.0 - leftDist)
    // 山脊走向贯穿 x: -0.58 至 -0.36
    const ridgeX = THREE.MathUtils.clamp((x - (-0.46)) / 0.16, -1, 1)
    const ridgeProfile = 1.0 - ridgeX * ridgeX * 0.28
    let leftElev = 0.35 * Math.pow(baseW, 1.1) * ridgeProfile

    // 峰冠齿状峥嵘尖角 (Pinnacles)
    const p1 = 0.045 * Math.max(0, 1.0 - Math.hypot((x - (-0.56)) / 0.08, (z - (-0.36)) / 0.08) * 2.2)
    const p2 = 0.055 * Math.max(0, 1.0 - Math.hypot((x - (-0.46)) / 0.08, (z - (-0.34)) / 0.08) * 2.2)
    const p3 = 0.040 * Math.max(0, 1.0 - Math.hypot((x - (-0.36)) / 0.07, (z - (-0.33)) / 0.07) * 2.2)
    leftElev += p1 + p2 + p3

    // 4级宏伟砌体岩阶
    const stepped = applyStrata(leftElev, 0.082, 0.65)
    leftElev = THREE.MathUtils.lerp(leftElev, stepped, 0.88)
    h = Math.max(h, GROUND + leftElev)
  }

  // 2. 中央中景金字塔阶梯奇峰 (Center Butte: x = -0.06, z = -0.45)
  // 原型图核心特征：瀑布正后方耸立的 4 级塔形阶梯石柱奇峰
  const butteDist = octMetric(x - (-0.06), z - (-0.45), 0.15, 0.13)
  if (butteDist < 1.0) {
    const bW = Math.max(0, 1.0 - butteDist)
    let bElev = 0.32 * Math.pow(bW, 1.15)
    const stepped = applyStrata(bElev, 0.072, 0.62)
    bElev = THREE.MathUtils.lerp(bElev, stepped, 0.90)
    h = Math.max(h, GROUND + bElev)
  }

  // 3. 右侧多尖角主峰 (Right Hero Mountain: x: 0.20 ~ 0.52, z: -0.52 ~ -0.18)
  // 原型图最高主峰：多道刀削尖锐石角组成的峥嵘峰冠与多层平缓向阳绿台
  const rightDx = x - 0.34
  const rightDz = z - (-0.34)
  const rightDist = octMetric(rightDx, rightDz, 0.24, 0.19)
  if (rightDist < 1.0) {
    const baseW = Math.max(0, 1.0 - rightDist)
    let rightElev = 0.40 * Math.pow(baseW, 1.08)

    // 4 重刀削角峰石角 (Multi-Horn Summit Spire Crown)
    const hMain = 0.065 * Math.max(0, 1.0 - Math.hypot((x - 0.34) / 0.07, (z - (-0.35)) / 0.07) * 2.2)
    const hWest = 0.045 * Math.max(0, 1.0 - Math.hypot((x - 0.28) / 0.06, (z - (-0.36)) / 0.06) * 2.2)
    const hEast = 0.040 * Math.max(0, 1.0 - Math.hypot((x - 0.39) / 0.06, (z - (-0.32)) / 0.06) * 2.2)
    const hFront= 0.035 * Math.max(0, 1.0 - Math.hypot((x - 0.32) / 0.06, (z - (-0.27)) / 0.06) * 2.2)
    rightElev += hMain + hWest + hEast + hFront

    // 4级砌体岩阶
    const stepped = applyStrata(rightElev, 0.084, 0.62)
    rightElev = THREE.MathUtils.lerp(rightElev, stepped, 0.85)
    h = Math.max(h, GROUND + rightElev)
  }

  // 4. 右侧延伸肩部山体 (Right Shoulder: x: 0.50 ~ 0.78, z: -0.42 ~ -0.18)
  // 原型图右侧低缓余脉山体，与主峰隔着一条绿草鞍部
  const shDist = octMetric(x - 0.62, z - (-0.28), 0.19, 0.16)
  if (shDist < 1.0) {
    const shW = Math.max(0, 1.0 - shDist)
    let shElev = 0.23 * Math.pow(shW, 1.15)
    const stepped = applyStrata(shElev, 0.075, 0.60)
    shElev = THREE.MathUtils.lerp(shElev, stepped, 0.75)
    h = Math.max(h, GROUND + shElev)
  }

  // 5. 中央高山翠绿草甸山谷 (Central Green Saddle Pass: x in [0.01, 0.22], z in [-0.44, -0.08])
  // 原型图核心视觉特征：宽阔明朗、深陷于双峰之间的翠绿草甸斜坡，两株高山挺拔冷杉挺立其中
  if (x >= 0.01 && x <= 0.22 && z >= -0.44 && z <= -0.08) {
    const uX = (x - 0.11) / 0.09
    const vZ = (z - (-0.44)) / 0.36
    const valleyShape = Math.max(0, 1.0 - uX * uX)
    if (valleyShape > 0) {
      // 沿 z 轴从后山 (0.265m) 舒展倾斜延伸至前缘草甸 (0.172m)
      const floorY = THREE.MathUtils.lerp(0.265, 0.172, vZ) + (uX * uX) * 0.022
      h = Math.max(h, floorY)
    }
  }

  // 6. 瀑布峡谷 4 级方块状石阶断崖 (Stepped Waterfall Canyon Masonry Shelves)
  if (z >= -0.38 && z <= -0.14) {
    const canyonDistX = Math.abs(x - (-0.065))
    if (canyonDistX < 0.15) {
      const zProg = THREE.MathUtils.clamp((z - (-0.38)) / 0.24, 0, 1)
      const streamFloor = THREE.MathUtils.lerp(0.365, 0.212, zProg)
      if (canyonDistX < 0.026) {
        const slotT = canyonDistX / 0.026
        const slotY = streamFloor - 0.012 + slotT * slotT * 0.022
        h = THREE.MathUtils.lerp(h, Math.min(h, slotY), 0.88)
      } else {
        const stepOffset = canyonDistX - 0.026
        const stepWidth = 0.028
        const tierIdx = Math.min(4, Math.floor(stepOffset / stepWidth))
        const tierShelfY = streamFloor + tierIdx * 0.042 + 0.018
        const wallStrength = (1.0 - THREE.MathUtils.smoothstep(canyonDistX, 0.026, 0.15)) * 0.95
        h = THREE.MathUtils.lerp(h, tierShelfY, wallStrength * 0.85)
      }
    }
  }

  // 地表自然微起伏（草甸微丘）
  h += (fbm(noise, x * 4.2 + 2, z * 4.2 + 5, 4, 3) - 0.5) * 0.012
  h += (fbm(noise, x * 12 + 6, z * 12 + 1, 4, 2) - 0.5) * 0.005

  // 峡谷跌水岩槽与瀑布跌水壁凹槽 (嵌入式山体石槽)
  const fallInfo = nearestOnGuide(FALL_GUIDE, x, z)
  if (fallInfo.dist < 0.055 && z < -0.08) {
    const fallT = Math.pow(1 - fallInfo.dist / 0.055, 1.8)
    const cleft = fallInfo.level - 0.018 + (fallInfo.dist / 0.055) ** 2 * 0.025
    h = THREE.MathUtils.lerp(h, Math.min(h, cleft), fallT * 0.85)
  }

  // 瀑布跌水深潭 (Plunge Pool Basin): 形成深陷的卵石集水潭
  const poolDist = Math.hypot(x - (-0.065), z - (-0.16))
  if (poolDist < 0.065) {
    const poolT = Math.pow(1 - poolDist / 0.065, 1.5)
    const poolBed = 0.192 + (poolDist / 0.065) ** 2 * 0.025
    h = THREE.MathUtils.lerp(h, poolBed, poolT * 0.90)
  }

  // 上游溪涧凹槽
  const head = headwaterInfo(x, z)
  if (head.dist < 0.04) {
    const headT = Math.pow(1 - head.dist / 0.04, 1.6)
    h = THREE.MathUtils.lerp(h, Math.min(h, head.level - 0.012), headT)
  }

  // 蜿蜒河流天然深切沟渠 (Canyon Stream Ravine & Trench)
  // 形成明确的 V/U 型下沉石质河床与两侧高于水面的河岸边缘，告别浮空薄片感
  const river = riverInfo(x, z)
  const halfWidth = riverHalfWidthAt(z)
  const bankWidth = 0.024 // 陡峭河岸宽度
  const valleyWidth = 0.045 // 外部河谷缓坡
  const outerWidth = halfWidth + bankWidth + valleyWidth
  if (river.dist < outerWidth) {
    if (river.dist <= halfWidth) {
      // 1. 水下河床：中心下凹 0.020m，边缘下凹 0.007m
      const normD = river.dist / halfWidth
      const bedDepth = 0.020 - normD * normD * 0.013
      const channelBed = river.level - bedDepth
      h = THREE.MathUtils.lerp(channelBed, h, 0.05)
    } else if (river.dist <= halfWidth + bankWidth) {
      // 2. 明显凸起的陡岸边缘：从水面下迅速升至高于水面 0.010m
      const bankT = (river.dist - halfWidth) / bankWidth
      const bankHeight = (river.level - 0.007) + bankT * 0.018
      h = THREE.MathUtils.lerp(bankHeight, h, 0.25)
    } else {
      // 3. 外部河谷向草甸平滑过渡
      const valleyT = (river.dist - (halfWidth + bankWidth)) / valleyWidth
      const smoothValley = 1.0 - valleyT * valleyT
      h -= smoothValley * 0.006
    }
  }

  // 湖盆：圆润 U 型凹槽
  const e = ((x - LAKE.x) / LAKE.rx) ** 2 + ((z - LAKE.z) / LAKE.rz) ** 2
  if (e < 1.35) {
    const lakeDepth = THREE.MathUtils.smoothstep(e, 0.0, 1.0)
    const target = THREE.MathUtils.lerp(LAKE.bed, GROUND + 0.008, Math.pow(lakeDepth, 0.7))
    h = Math.min(h, target)
  }

  // 左右边缘轻柔平滑到边界，但前缘 z=0.38 完整保留真实地质截面与草甸起伏
  const edgeX = 0.78 - Math.abs(x)
  const blendX = THREE.MathUtils.smoothstep(edgeX, 0, 0.035)
  let result = THREE.MathUtils.lerp(GROUND, h, blendX)

  // 湖前缘切口平滑切入湖底
  const frontLake = THREE.MathUtils.smoothstep(z, 0.28, 0.38)
    * (1 - THREE.MathUtils.smoothstep(e, 0.75, 1.15))
  const cu = Math.abs(x - LAKE.x) / LAKE_FRONT_HALF
  result = THREE.MathUtils.lerp(result, Math.min(result, LAKE.bed + cu * cu * (GROUND - LAKE.bed) * 0.55), frontLake)

  return result
}

export function slopeAt(x, z) {
  const d = 0.006
  return (Math.abs(heightAt(x + d, z) - heightAt(x - d, z)) + Math.abs(heightAt(x, z + d) - heightAt(x, z - d))) / (2 * d)
}

const C = (hex) => new THREE.Color(hex)
const PALETTE = {
  snow: C('#FAFCFF'),
  snowShadow: C('#D0E2EE'),
  rock: C('#54504A'),          // 真实花岗岩基岩冷灰 (Image 1 经典低多边形花岗岩)
  rockDark: C('#2A2724'),      // 幽深石隙阴影
  rockSun: C('#989286'),       // 向阳受光花岗岩暖灰面 (Image 1 暖灰受光刻面)
  rockWarm: C('#6A6256'),      // 风化石阶暖褐过渡色
  rockHighlight: C('#C4BCB0'), // 阶梯棱角阳光高光
  autumnRock: C('#8E6C48'),
  riverbed: C('#4E463C'),
  lakebed: C('#16383E'),
  // 春季：鲜嫩生机草绿与嫩稍（对齐图二台地草甸）
  spring: C('#5CA82A'),
  springLush: C('#8EE046'),
  springMoss: C('#44841E'),
  // 夏季：浓郁苍翠盛夏绿
  summer: C('#327620'),
  summerLush: C('#489A2E'),
  summerMoss: C('#245818'),
  // 秋季：灿烂金黄与焦糖琥珀色
  autumn: C('#CA8828'),
  autumnLush: C('#E4A830'),
  autumnMoss: C('#8E5418'),
  // 冬季：纯净白雪
  winter: C('#F4F7FB'),
  winterSnow: C('#F8FAFD'),
}
const tmpA = new THREE.Color()

function colorAt(x, z, h, slope, season, out) {
  const e = ((x - LAKE.x) / LAKE.rx) ** 2 + ((z - LAKE.z) / LAKE.rz) ** 2
  const rd = riverInfo(x, z).dist
  const vary = 0.94 + fbm(noise, x * 16 + 5, z * 16 + 2, 4, 3) * 0.12

  if (season === 'winter') {
    // 冬季：银装素裹，纯白雪毯全面覆盖大地，唯有陡峭峰尖露出黑灰花岗岩
    const snowy = THREE.MathUtils.smoothstep(1.3 - slope, 0.0, 0.70)
    out.copy(PALETTE.rock).lerp(PALETTE.winterSnow, snowy)
    if (slope < 0.65 || h < 0.24) out.lerp(PALETTE.winterSnow, 0.94)
    if (slope < 0.35) out.lerp(PALETTE.snow, 0.85)
    if (rd < 0.030 && h < 0.22) out.lerp(PALETTE.snowShadow, 0.70)
  } else {
    // 基础草甸：春、夏、秋各具极度鲜明的色彩风格
    const grassBase = season === 'autumn' ? PALETTE.autumn
      : season === 'summer' ? PALETTE.summer
      : PALETTE.spring
    out.copy(grassBase)

    const lushCol = season === 'autumn' ? PALETTE.autumnLush
      : season === 'summer' ? PALETTE.summerLush
      : PALETTE.springLush
    const mossCol = season === 'autumn' ? PALETTE.autumnMoss
      : season === 'summer' ? PALETTE.summerMoss
      : PALETTE.springMoss

    const lush = THREE.MathUtils.smoothstep(fbm(noise, x * 10, z * 10, 3, 2), 0.35, 0.75)
    out.lerp(lushCol, lush * 0.50)
    const moss = THREE.MathUtils.smoothstep(h, 0.16, 0.28) * (1 - THREE.MathUtils.smoothstep(slope, 0.4, 1.2))
    out.lerp(mossCol, moss * 0.40)
    // 微斑块草甸高频质感：丰富草坪深浅交错自然层次
    const microPatch = (fbm(noise, x * 24 + 3, z * 24 + 7, 3, 2) - 0.5) * 0.22
    out.lerp(lushCol, Math.max(0, microPatch))

    // 真实高山地质出露判定（严格对齐 Weatherglass 原型图）：
    // 1. 陡峭垂直断崖石壁 (slope > 0.85) 露出坚硬花岗岩基岩
    // 2. 平缓石阶台面与高山草甸 (slope < 0.75) 保持郁郁葱葱的高山草甸与苔藓
    // 3. 极高角峰尖冠 (h > 0.46 且 z < -0.22) 露出峥嵘岩石尖角
    // 4. 瀑布峡谷石壁核心区 (inCanyonWall) 露出纯粹风化石质
    const inCanyonWall = Math.abs(x - (-0.065)) < 0.12 && z >= -0.38 && z <= -0.14 && h > 0.19
    const slopeRock = THREE.MathUtils.smoothstep(slope, 0.85, 1.85)
    const highSummit = THREE.MathUtils.smoothstep(h, 0.46, 0.56) * THREE.MathUtils.smoothstep(slope, 0.35, 1.10)
    let baseRockExposure = inCanyonWall ? 1.0 : Math.min(1.0, slopeRock * 0.95 + highSummit * 0.85)

    // 中央高山草甸山谷 (x ∈ [0.01, 0.22], z ∈ [-0.44, -0.08]) 100% 保持翠绿草甸
    if (x >= 0.01 && x <= 0.22 && z >= -0.44 && z <= -0.08) {
      const passX = Math.abs(x - 0.11) / 0.09
      if (passX < 1.0) {
        const passGreen = (1.0 - passX * passX)
        baseRockExposure = Math.max(0.0, baseRockExposure * (1.0 - passGreen * 0.98))
      }
    }

    // 右侧高山鞍部与右翼肩山 (x ∈ [0.44, 0.76], z ∈ [-0.42, -0.16]) 保持高草被率
    if (x >= 0.44 && x <= 0.76 && z >= -0.42 && z <= -0.16) {
      const shoulderGreen = (1.0 - THREE.MathUtils.smoothstep(h, 0.36, 0.44)) * (1.0 - THREE.MathUtils.smoothstep(slope, 0.75, 1.60))
      baseRockExposure = Math.max(0.0, baseRockExposure * (1.0 - shoulderGreen * 0.85))
    }

    if (baseRockExposure > 0.04) {
      const rockNoise = fbm(noise, x * 10.0 + 8.0, z * 10.0 + 3.0, 3, 2)
      const macroNoise = fbm(noise, x * 3.5 + 1.2, z * 3.5 + 4.1, 2, 2)

      // 贴合原型图：向阳花岗岩面暖灰，背阴冷深灰，山脊高光，杜绝泥土横向条纹
      const sunFacing = THREE.MathUtils.smoothstep(h, 0.22, 0.50) * 0.45 + rockNoise * 0.30
      const ridgeHigh = THREE.MathUtils.smoothstep(slope, 0.80, 2.20) * 0.40

      const rockColor = tmpA.copy(PALETTE.rockDark)
        .lerp(PALETTE.rock, 0.48 + macroNoise * 0.22)
        .lerp(PALETTE.rockSun, sunFacing * 0.72)
        .lerp(PALETTE.rockHighlight, ridgeHigh)

      // 瀑布跌水石阶呈现暖风化石质
      if (inCanyonWall) {
        rockColor.lerp(PALETTE.rockWarm, 0.35)
      }

      if (season === 'autumn') {
        rockColor.lerp(PALETTE.autumnRock, 0.35)
      }
      out.lerp(rockColor, baseRockExposure)
    }

    // 山体局部高山斑驳苔藓与石窝碎草 (Alpine Moss Patches)
    if (h > 0.19 && h < 0.45 && slope < 0.85 && !inCanyonWall) {
      const patchNoise = fbm(noise, x * 15.0 + 4.2, z * 15.0 + 7.8, 3, 2)
      if (patchNoise > 0.38) {
        const patchStrength = THREE.MathUtils.smoothstep(patchNoise, 0.38, 0.68)
          * (1.0 - THREE.MathUtils.smoothstep(slope, 0.35, 0.85))
        const alpineMoss = tmpA.copy(mossCol).lerp(lushCol, 0.45)
        out.lerp(alpineMoss, patchStrength * 0.75)
      }
    }

    // 跌水深潭与蜿蜒河流石质河床：水下与陡岸全部为深润卵石与碎石河床，绝无草绿杂色
    const halfW = riverHalfWidthAt(z)
    const pDist = Math.hypot(x - (-0.065), z - (-0.16))
    const isPool = pDist < 0.055
    const isRiverBed = rd < halfW
    const isRiverBank = rd < halfW + 0.022
    const isFallCleft = Math.abs(x - (-0.065)) < 0.042 && z > -0.34 && z < -0.16

    if (isPool || isRiverBed || isFallCleft) {
      const bedCol = tmpA.copy(PALETTE.riverbed).lerp(PALETTE.rockDark, 0.45)
      out.copy(bedCol)
    } else if (isRiverBank) {
      const bankT = (rd - halfW) / 0.022
      const moistRock = tmpA.copy(PALETTE.riverbed).lerp(PALETTE.rockWarm, bankT)
      out.lerp(moistRock, 1.0 - bankT * 0.4)
    }

    // 图二重要视觉特征：小屋通向溪流木桥与湖畔码头的林间微弧泥土小径
    const pd = pathDistance(x, z)
    if (pd < 0.024 && season !== 'winter') {
      const pathAlpha = 1.0 - THREE.MathUtils.smoothstep(0.008, 0.024, pd)
      const pathColor = tmpA.copy(new THREE.Color('#78624A')).lerp(new THREE.Color('#947D62'), fbm(noise, x * 20, z * 20, 2, 2))
      out.lerp(pathColor, pathAlpha * 0.85)
    }
  }

  // 湖岸与河岸湿润沙石渐变过渡（参考几猫连续渐变湿润度）
  if (e < 1.25) {
    const lakeDepth = Math.max(0, LAKE.level + 0.006 - h) / 0.08
    if (lakeDepth > 0) {
      const bedCol = tmpA.copy(PALETTE.riverbed).lerp(PALETTE.lakebed, Math.min(1, lakeDepth * 1.5))
      out.lerp(bedCol, Math.min(1, lakeDepth * 2.2))
    } else if (e < 1.08) {
      const wetShore = THREE.MathUtils.smoothstep(1.08 - e, 0, 0.15)
      out.lerp(PALETTE.riverbed, wetShore * 0.55)
    }
  }

  out.multiplyScalar(vary)
  return out
}

export function pathDistance(x, z) {
  // 支路1: 小屋门前石阶通向溪流石桥与踏水石
  const p1 = [[-0.375, 0.235], [-0.33, 0.21], [-0.26, 0.19], [-0.16, 0.16], [-0.06, 0.12], [0.03, 0.07], [0.08, 0.06]]
  // 支路2: 林荫树下分岔通向湖畔码头
  const p2 = [[-0.26, 0.19], [-0.20, 0.22], [-0.12, 0.26], [-0.04, 0.31], [0.03, 0.35], [0.09, 0.38]]
  let minD = 1e9
  for (const pts of [p1, p2]) {
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i], b = pts[i + 1]
      const dx = b[0] - a[0], dz = b[1] - a[1]
      const t = THREE.MathUtils.clamp(((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz), 0, 1)
      const d = Math.hypot(x - a[0] - t * dx, z - a[1] - t * dz)
      if (d < minD) minD = d
    }
  }
  return minD
}

export function createLandscape(mats) {
  const group = new THREE.Group()
  group.name = '山河地形'

  // 经典低多边形艺术风格网格 (Low-Poly Stylized Facets - Image 1 核心风格)
  const geo = new THREE.PlaneGeometry(1.68, 1.12, 144, 96)
  geo.rotateX(-Math.PI / 2)
  const pos = geo.attributes.position
  const colors = new Float32Array(pos.count * 3)

  for (let i = 0; i < pos.count; i++) {
    pos.setY(i, heightAt(pos.getX(i), pos.getZ(i)))
  }
  geo.computeVertexNormals()
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3))

  const terrainTime = { value: 0 }
  const terrainWetness = { value: 0 }
  mats.terrain.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = terrainTime
    shader.uniforms.uWetness = terrainWetness
    shader.vertexShader = `varying vec3 vTerrainWorld;\n` + shader.vertexShader
    shader.vertexShader = shader.vertexShader.replace('#include <begin_vertex>', `
      #include <begin_vertex>
      vTerrainWorld = (modelMatrix * vec4(transformed, 1.0)).xyz;
    `)
    shader.fragmentShader = `
      uniform float uTime;
      uniform float uWetness;
      varying vec3 vTerrainWorld;
      float gH1(vec2 p){ vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
      float gVN(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
        return mix(mix(gH1(i), gH1(i + vec2(1.0, 0.0)), f.x), mix(gH1(i + vec2(0.0, 1.0)), gH1(i + vec2(1.0, 1.0)), f.x), f.y); }
    ` + shader.fragmentShader

    shader.fragmentShader = shader.fragmentShader.replace('#include <color_fragment>', `
      #include <color_fragment>
      // 湖岸连续湿润加深 (参考几猫 soak 湿地特性)
      vec2 lDelta = (vTerrainWorld.xz - vec2(0.16, 0.22)) / vec2(0.28, 0.17);
      float lDist = dot(lDelta, lDelta);
      float shoreDepth = 0.148 - vTerrainWorld.y;
      float shoreSoak = smoothstep(-0.015, 0.008, shoreDepth) * smoothstep(1.35, 0.90, lDist);
      diffuseColor.rgb *= mix(1.0, 0.60, shoreSoak);

      // 雨天地面积水浸润加深 (Rain Wetness Soak & Darkening)
      if (uWetness > 0.005) {
        float rainDarken = mix(1.0, 0.70, uWetness);
        diffuseColor.rgb *= rainDarken;
      }

      // 原型图天鹅绒草坪微观纤维质感与光泽 (Velvety Micro-Turf Shading)
      if (vTerrainWorld.y < 0.28) {
        float turfN = gVN(vTerrainWorld.xz * 115.0);
        float fiberN = gVN(vTerrainWorld.xz * 280.0);
        float microTuft = smoothstep(0.40, 0.82, turfN * 0.65 + fiberN * 0.35);
        // 草坪草叶尖微光与腐殖阴影，呈现立体微观草坪绒面感
        diffuseColor.rgb *= mix(0.92, 1.10, microTuft);
      }
    `)

    shader.fragmentShader = shader.fragmentShader.replace('#include <roughnessmap_fragment>', `
      #include <roughnessmap_fragment>
      // 湿润岸滩降低粗糙度呈现水光反射
      roughnessFactor = mix(roughnessFactor, 0.16, shoreSoak);
      if (uWetness > 0.005) {
        // 雨天水膜光泽：粗糙度显著降低，呈现水润微反光
        roughnessFactor = mix(roughnessFactor, 0.12, uWetness * 0.85);
      }
    `)

    shader.fragmentShader = shader.fragmentShader.replace('#include <normal_fragment_maps>', `
      #include <normal_fragment_maps>
      // 低多边形刻面平滑法线 (Low-Poly Faceted Granite Shading - 严格对齐 Image 1 经典低模花岗岩)
      // 计算 View Space 几何三角形真实刻面法线 (通过 vViewPosition 偏导数)
      vec3 fdx = dFdx(vViewPosition);
      vec3 fdy = dFdy(vViewPosition);
      vec3 faceNormal = normalize(cross(fdx, fdy));

      float isRock = smoothstep(0.19, 0.26, vTerrainWorld.y) * smoothstep(0.35, 0.72, 1.0 - normal.y);
      if (vTerrainWorld.y > 0.46) isRock = max(isRock, smoothstep(0.46, 0.55, vTerrainWorld.y) * smoothstep(0.20, 0.60, 1.0 - normal.y));
      if (abs(vTerrainWorld.x - (-0.065)) < 0.12 && vTerrainWorld.z < -0.14 && vTerrainWorld.y > 0.19) isRock = 1.0;
      // 中央高山翠绿草甸山谷保持草坪柔和法线
      if (vTerrainWorld.x > 0.01 && vTerrainWorld.x < 0.22 && vTerrainWorld.z > -0.44 && vTerrainWorld.z < -0.08) isRock *= 0.02;

      normal = normalize(mix(normal, faceNormal, isRock * 0.98));

      if (isRock < 0.5) {
        // 低海拔草甸细腻草绒法线微凹凸，消除纯色贴图平面感
        float turfBump = gVN(vTerrainWorld.xz * 115.0);
        vec2 turfN = vec2(dFdx(turfBump), dFdy(turfBump)) * 0.038;
        normal = normalize(normal + vec3(turfN.x, 0.0, turfN.y));
      }
    `)

    shader.fragmentShader = shader.fragmentShader.replace('#include <dithering_fragment>', `
      #include <dithering_fragment>
      // 雨天地面与岩石微光水镜菲涅尔反射 (Wet Sheen Puddle Reflections)
      if (uWetness > 0.05) {
        vec3 vDir = normalize(cameraPosition - vTerrainWorld);
        float fresnel = pow(1.0 - max(0.0, dot(normal, vDir)), 4.0);
        gl_FragColor.rgb += vec3(0.06, 0.09, 0.12) * fresnel * uWetness;
      }
      // 湖盆与河床水下动态焦散网络 (参考 evanw/webgl-water 经典波纹折射焦散与色散)
      if (lDist < 1.08 && vTerrainWorld.y < 0.152) {
        vec2 cp = vTerrainWorld.xz * 34.0;
        float ct = uTime * 1.15;
        vec2 cuv1 = cp + vec2(ct * 0.42, ct * 0.26);
        vec2 cuv2 = cp * 1.38 - vec2(ct * 0.28, ct * 0.40);
        vec2 cuv3 = cp * 0.76 + vec2(-ct * 0.24, ct * 0.34);
        float cc1 = sin(cuv1.x + sin(cuv1.y * 1.45)) * sin(cuv1.y + sin(cuv1.x * 1.45));
        float cc2 = sin(cuv2.x + sin(cuv2.y * 1.32)) * sin(cuv2.y + sin(cuv2.x * 1.32));
        float cc3 = sin(cuv3.x + sin(cuv3.y * 1.58)) * sin(cuv3.y + sin(cuv3.x * 1.52));
        float focus = max(0.0, 0.38 + 0.62 * (cc1 * 0.48 + cc2 * 0.32 + cc3 * 0.20));
        float caustic = pow(focus, 5.0) * 8.2;
        float depthFactor = clamp((0.155 - vTerrainWorld.y) / 0.08, 0.0, 1.0);
        float edgeFade = 1.0 - smoothstep(0.82, 1.06, lDist);
        vec3 causticCol = vec3(0.55 * pow(focus, 5.4), 0.98 * pow(focus, 5.0), 1.08 * pow(focus, 4.6))
          * caustic * (0.35 + 0.65 * depthFactor) * edgeFade;
        gl_FragColor.rgb += causticCol;
      }
    `)
  }
  mats.terrain.customProgramCacheKey = () => 'terrarium-terrain-caustics-v3'
  mats.terrain.needsUpdate = true

  const mesh = new THREE.Mesh(geo, mats.terrain)
  mesh.name = '地形表面'
  mesh.castShadow = true
  mesh.receiveShadow = true
  group.add(mesh)

  // ==== 四周全封闭真实连续地质剖面（前、右、后、左四面完整封闭包裹）====
  const lakeLeft = LAKE.x - LAKE_FRONT_HALF, lakeRight = LAKE.x + LAKE_FRONT_HALF

  // 4 个边界边段（逆时针环绕，外法线全部朝外）
  const segments = [
    // 1. 前缘剖面 (Front, z = +0.56, x: -0.84 -> +0.84)
    { name: '前', from: [-0.84, 0.56], to: [0.84, 0.56], steps: 168, isFront: true, s0: 0.00, len: 1.68 },
    // 2. 右侧剖面 (Right, x = +0.84, z: +0.56 -> -0.56)
    { name: '右', from: [0.84, 0.56], to: [0.84, -0.56], steps: 112, isFront: false, s0: 1.68, len: 1.12 },
    // 3. 后背剖面 (Back,  z = -0.56, x: +0.84 -> -0.84)
    { name: '后', from: [0.84, -0.56], to: [-0.84, -0.56], steps: 168, isFront: false, s0: 2.80, len: 1.68 },
    // 4. 左侧剖面 (Left,  x = -0.84, z: -0.56 -> +0.56)
    { name: '左', from: [-0.84, -0.56], to: [-0.84, 0.56], steps: 112, isFront: false, s0: 4.48, len: 1.12 },
  ]

  function getSurfaceHeight(x, z, isFront) {
    const ySurf = heightAt(x, z)
    if (isFront && x >= lakeLeft && x <= lakeRight) {
      const cu = Math.abs(x - LAKE.x) / LAKE_FRONT_HALF
      return LAKE.level - (LAKE.level - LAKE.bed) * Math.max(0, 1.0 - cu * cu)
    }
    return ySurf
  }

  function getLayerBoundaries(yTop) {
    // 基准地表 GROUND ≈ 0.165
    // 当地面随山峰拔高时，4层地质断层按比例自然延伸，保证每一层在任何视角均清晰可辨
    const extra = Math.max(0, yTop - 0.165)
    return [
      0.0,
      0.045 + extra * 0.48, // 基岩顶
      0.088 + extra * 0.70, // 碎石顶
      0.135 + extra * 0.86, // 黏土顶
      yTop,                 // 表土顶
    ]
  }

  const strataGeos = [[], [], [], []]

  for (const seg of segments) {
    for (let i = 0; i < seg.steps; i++) {
      const t0 = i / seg.steps, t1 = (i + 1) / seg.steps
      const x0 = THREE.MathUtils.lerp(seg.from[0], seg.to[0], t0)
      const z0 = THREE.MathUtils.lerp(seg.from[1], seg.to[1], t0)
      const x1 = THREE.MathUtils.lerp(seg.from[0], seg.to[0], t1)
      const z1 = THREE.MathUtils.lerp(seg.from[1], seg.to[1], t1)

      const yTop0 = getSurfaceHeight(x0, z0, seg.isFront)
      const yTop1 = getSurfaceHeight(x1, z1, seg.isFront)

      const b0 = getLayerBoundaries(yTop0)
      const b1 = getLayerBoundaries(yTop1)

      const s0 = seg.s0 + seg.len * t0
      const s1 = seg.s0 + seg.len * t1
      // 等比例物理真实 UV（1米空间对应 3.5 个纹理周期，彻底杜绝任何拉伸与条纹畸变）
      const UV_SCALE = 3.5
      const u0 = s0 * UV_SCALE
      const u1 = s1 * UV_SCALE

      for (let layer = 0; layer < 4; layer++) {
        const lo0 = Math.min(b0[layer], yTop0)
        const hi0 = Math.min(b0[layer + 1], yTop0)
        const lo1 = Math.min(b1[layer], yTop1)
        const hi1 = Math.min(b1[layer + 1], yTop1)

        if (hi0 - lo0 > 0.0008 || hi1 - lo1 > 0.0008) {
          const g = new THREE.BufferGeometry()
          const vertices = new Float32Array([
            x0, lo0, z0, x1, lo1, z1, x0, hi0, z0,
            x0, hi0, z0, x1, lo1, z1, x1, hi1, z1,
          ])
          const vLo0 = lo0 * UV_SCALE, vHi0 = hi0 * UV_SCALE
          const vLo1 = lo1 * UV_SCALE, vHi1 = hi1 * UV_SCALE
          const uvs = new Float32Array([
            u0, vLo0, u1, vLo1, u0, vHi0,
            u0, vHi0, u1, vLo1, u1, vHi1,
          ])
          g.setAttribute('position', new THREE.BufferAttribute(vertices, 3))
          g.setAttribute('uv', new THREE.BufferAttribute(uvs, 2))
          g.computeVertexNormals()
          strataGeos[layer].push(g)
        }
      }
    }
  }

  // 合并地层网格并绑定材质
  const strataMeshes = []
  for (let layer = 0; layer < 4; layer++) {
    if (strataGeos[layer].length > 0) {
      let combined = strataGeos[layer][0]
      if (strataGeos[layer].length > 1) {
        const totalPos = strataGeos[layer].reduce((acc, g) => acc + g.attributes.position.array.length, 0)
        const totalUv = strataGeos[layer].reduce((acc, g) => acc + g.attributes.uv.array.length, 0)
        const allPos = new Float32Array(totalPos)
        const allUv = new Float32Array(totalUv)
        let posOff = 0, uvOff = 0
        for (const g of strataGeos[layer]) {
          allPos.set(g.attributes.position.array, posOff)
          allUv.set(g.attributes.uv.array, uvOff)
          posOff += g.attributes.position.array.length
          uvOff += g.attributes.uv.array.length
        }
        combined = new THREE.BufferGeometry()
        combined.setAttribute('position', new THREE.BufferAttribute(allPos, 3))
        combined.setAttribute('uv', new THREE.BufferAttribute(allUv, 2))
        combined.computeVertexNormals()
      }
      const m = new THREE.Mesh(combined, mats.strata[layer])
      m.name = `地层截面 · ${['基岩', '碎石', '黏土', '表土'][layer]}`
      m.receiveShadow = true
      m.renderOrder = 1
      group.add(m)
      strataMeshes.push(m)
    }
  }

  const outColor = new THREE.Color()
  function updateSeason(season) {
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), z = pos.getZ(i), y = pos.getY(i)
      const slope = slopeAt(x, z)
      colorAt(x, z, y, slope, season, outColor)
      colors[i * 3] = outColor.r
      colors[i * 3 + 1] = outColor.g
      colors[i * 3 + 2] = outColor.b
    }
    geo.attributes.color.needsUpdate = true
  }

  updateSeason('spring')
  return {
    group, mesh, updateSeason,
    update(t, wetness = 0) {
      terrainTime.value = t
      terrainWetness.value = THREE.MathUtils.damp(terrainWetness.value, wetness, 3.5, 0.016)
    },
  }
}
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

// 群峰架构（严格对齐目标参考图 media_1795059544712_5714ac76.jpg 图一设计稿）：
// 绝非平滑同心圆土堆，而是多峰错落、带锋锐刃脊(Arêtes)、金字塔奇峰、方块状层理断崖与深切峡谷的雄伟花岗岩山系！
export const PEAKS = [
  // 1. 左侧大断崖巍峨主峰群 (Image 1: 宏伟壮丽的多尖角峰，花岗岩断崖绝壁)
  { x: -0.42, z: -0.32, h: 0.545, rx: 0.395, rz: 0.327, steepness: 0.97, ridgeOffset: 0.52, ridgeArms: 3, seed: 3.1 },
  // 左峰西北卫峰冠
  { x: -0.52, z: -0.36, h: 0.52, rx: 0.22, rz: 0.20, steepness: 1.35, ridgeOffset: 1.20, ridgeArms: 3, seed: 7.4 },
  // 左峰北侧背脊
  { x: -0.38, z: -0.42, h: 0.51, rx: 0.22, rz: 0.20, steepness: 1.30, ridgeOffset: 0.10, ridgeArms: 3, seed: 8.6 },
  // 左峰东南断崖肩 (瀑布西侧壁顶)
  { x: -0.30, z: -0.24, h: 0.46, rx: 0.22, rz: 0.20, steepness: 1.30, ridgeOffset: 0.80, ridgeArms: 3, seed: 9.8 },
  // 左后方雄浑背景山体 (加固左侧背景纵深石壁)
  { x: -0.66, z: -0.32, h: 0.351, rx: 0.26, rz: 0.24, steepness: 1.25, ridgeOffset: 0.60, ridgeArms: 3, seed: 33.4 },

  // 2. 中央中景金字塔奇峰 (Image 1: 瀑布正后方拔地而起的石笋尖峰，直插天际，阶梯塔形)
  { x: -0.06, z: -0.42, h: 0.36, rx: 0.22, rz: 0.16, steepness: 1.45, ridgeOffset: 0.78, ridgeArms: 4, seed: 14.2 },

  // 3. 右侧嶙峋花岗岩主峰群 (Image 1: 巍峨多峰岩峰，多道刀锋山脊与向阳断崖)
  { x:  0.28, z: -0.30, h: 0.49, rx: 0.385, rz: 0.315, steepness: 1.04, ridgeOffset: 0.85, ridgeArms: 3, seed: 18.5 },
  // 右峰西北侧卫峰 (面向中央山谷垭口，略向右偏移以开辟宽阔明朗的中央绿色垭口山谷)
  { x:  0.25, z: -0.34, h: 0.48, rx: 0.18, rz: 0.16, steepness: 1.35, ridgeOffset: 1.80, ridgeArms: 3, seed: 21.3 },
  // 右峰东向侧脊
  { x:  0.36, z: -0.26, h: 0.48, rx: 0.20, rz: 0.18, steepness: 1.30, ridgeOffset: 0.30, ridgeArms: 3, seed: 23.4 },
  // 4. 右侧突出卫峰岩角 (Image 1: 向右延伸的高耸岩角)
  { x:  0.52, z: -0.22, h: 0.40, rx: 0.24, rz: 0.22, steepness: 1.35, ridgeOffset: 0.40, ridgeArms: 3, seed: 25.1 },
  // 5. 右侧低缓余脉脊 (平缓融入边缘)
  { x:  0.68, z: -0.24, h: 0.28, rx: 0.22, rz: 0.20, steepness: 1.25, ridgeOffset: 0.00, ridgeArms: 2, seed: 28.7 },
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
    const d = (x-a.x-t*dx)**2 + (z-a.z-t*dz)**2
    if (d < dist) {
      dist = d
      level = THREE.MathUtils.lerp(a.y, b.y, t)
      progress = (i + t) / (guide.length - 1)
    }
  }
  return { dist:Math.sqrt(dist), level, progress }
}

export function riverHalfWidthAt(z) {
  const base = THREE.MathUtils.lerp(0.016, 0.034, THREE.MathUtils.smoothstep(z, -0.16, 0.20))
  return base * (1 + Math.sin(z * 42 + 0.3) * 0.12)
}

// Include the entire bank and the gently sloping outer valley.
const riverBounds=new THREE.Box3().setFromPoints(RIVER_GUIDE).expandByScalar(.12)
function nearRiver(x,z) {
  return x>=riverBounds.min.x && x<=riverBounds.max.x &&
    z>=riverBounds.min.z && z<=riverBounds.max.z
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
    const n = noise(nx * freq, nz * freq, 256, 256)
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
  const radDist = Math.sqrt((dx/p.rx)**2+(dz/p.rz)**2)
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
  elev += ridgeMod * 0.019 * Math.pow(w, 1.3)
  // 冰斗下切凹槽
  elev -= couloirMod * 0.016 * Math.pow(w, 1.5)

  // 花岗岩天然三维节理与粗粝刻面 (杜绝平滑土包)
  const rockRugged = (fbm(noise, (x - p.x) * 11.0 + (p.seed || 1.0), (z - p.z) * 11.0 + (p.seed || 1.0) * 1.6, 3, 2) - 0.5) * 0.032 * Math.pow(w, 1.1)
  elev += rockRugged

  return Math.max(0.0, elev)
}

export function heightAt(x, z) {
  // 基础群峰高度场（严格对齐目标参考图 media_1794981811561_8c329bb3.jpg）
  let peak = 0
  const mx = x + (noise(x*7.3,z*5.1)-0.5)*0.037
  const mz = z + (noise(x*5.9+12,z*6.4)-0.5)*0.032
  for (let i = 0; i < PEAKS.length; i++) {
    const p = PEAKS[i]
    const cand = peakElevation(mx, mz, p)
    if (cand > 0) {
      const diff = Math.abs(peak - cand)
      const k = 0.07
      if (diff < k) {
        const blendH = Math.max(k - diff, 0) / k
        peak = Math.max(peak, cand) + blendH * blendH * k * 0.25
      } else {
        peak = Math.max(peak, cand)
      }
    }
  }

  // Fold the upper slopes into broken spurs, keeping the river channel unchanged.
  const alpine = THREE.MathUtils.smoothstep(peak, 0.045, 0.24)
  if (alpine > 0) {
    const warp = noise(x * 7, z * 6) * 0.7
    peak += (ridgedNoise(x * 14 + warp, z * 6 + x * 3) - 0.48) * 0.094 * alpine
  }
  let h = GROUND + peak

  // 地表自然微起伏（草甸微丘）
  h += (fbm(noise, x * 4.2 + 2, z * 4.2 + 5, 4, 3) - 0.5) * 0.020
  h += (fbm(noise, x * 12 + 6, z * 12 + 1, 4, 2) - 0.5) * 0.008

  // 1. 瀑布峡谷 4 级方块状石阶断崖 (Stepped Waterfall Canyon Masonry Shelves - 严格对齐 Image 1 经典石阶)
  // 瀑布跌水两侧（尤其是右侧石壁）呈现 4 级轮廓清晰的矩形岩石台地
  if (z >= -0.38 && z <= -0.14) {
    const canyonDistX = Math.abs(x - (-0.065))
    if (canyonDistX < 0.16) {
      const zProg = THREE.MathUtils.clamp((z - (-0.38)) / 0.24, 0, 1)
      const streamFloor = THREE.MathUtils.lerp(0.365, 0.212, zProg)
      if (canyonDistX < 0.026) {
        // 瀑布跌水中心深槽
        const slotT = canyonDistX / 0.026
        const slotY = streamFloor - 0.012 + slotT * slotT * 0.022
        h = THREE.MathUtils.lerp(h, Math.min(h, slotY), 0.88)
      } else {
        // 峡谷两侧台阶断崖 (4 级宽厚方块石阶，自水槽向两侧逐级拔高)
        const stepOffset = canyonDistX - 0.026
        const stepWidth = 0.028
        const tierIdx = Math.min(4, Math.floor(stepOffset / stepWidth))
        const tierShelfY = streamFloor + tierIdx * 0.045 + 0.022
        const wallStrength = (1.0 - THREE.MathUtils.smoothstep(canyonDistX, 0.026, 0.16)) * 0.95
        h = THREE.MathUtils.lerp(h, tierShelfY, wallStrength * 0.82)
      }
    }
  }

  // 2. 中央金字塔奇峰阶梯台地 (Center Pyramidal Butte Tiers - Image 1 瀑布后方奇峰)
  const butteD = Math.hypot((x - (-0.06)) / 0.16, (z - (-0.42)) / 0.14)
  if (butteD < 1.0 && h > 0.26) {
    const tierH = 0.048
    const tierIdx = Math.floor((h - 0.26) / tierH)
    const tierFrac = ((h - 0.26) % tierH) / tierH
    if (tierFrac < 0.60) {
      const snappedH = 0.26 + tierIdx * tierH + tierFrac * 0.010
      h = THREE.MathUtils.lerp(h, snappedH, (1.0 - butteD) * 0.68)
    }
  }

  // 3. 中央绿色鞍部山谷 (Central Green Saddle Pass - Image 1 核心特征：深陷平缓的绿草垭口)
  // 位于瀑布与右侧主峰之间，形成平缓通透的 U 型山谷，草甸自前景直接穿行而上
  if (x >= 0.02 && x <= 0.18 && z >= -0.38 && z <= -0.14) {
    const passDistX = (x - 0.10) / 0.08
    const passDistZ = (z - (-0.26)) / 0.12
    const passWeight = Math.max(0, 1.0 - Math.hypot(passDistX, passDistZ))
    if (passWeight > 0) {
      const targetPassY = 0.215 + (z - (-0.38)) * 0.16 + (passDistX * passDistX) * 0.035
      h = THREE.MathUtils.lerp(h, Math.min(h, targetPassY), passWeight * 0.78)
    }
  }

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
  const river = nearRiver(x,z) ? riverInfo(x,z) : null
  const halfWidth = riverHalfWidthAt(z)
  const bankWidth = 0.024 // 陡峭河岸宽度
  const valleyWidth = 0.045 // 外部河谷缓坡
  const outerWidth = halfWidth + bankWidth + valleyWidth
  if (river && river.dist < outerWidth) {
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
      h = THREE.MathUtils.lerp(bankHeight, h, 0.08)
    } else {
      // 3. 外部河谷向草甸平滑过渡
      const valleyT = (river.dist - (halfWidth + bankWidth)) / valleyWidth
      h = THREE.MathUtils.lerp(river.level + 0.010, h, THREE.MathUtils.smoothstep(valleyT,0,1))
    }
  }

  // Shape both lips in the terrain itself so the ledges share the bed.
  if(z < -0.129 && z > -0.43 && Math.abs(x+0.065)<0.128) {
    const smooth=THREE.MathUtils.smoothstep
    const f=fallInfo
    const distance=Math.abs(x+0.065)
    const detail=noise(x*34+7,z*29)
    const ledge=noise(x*12,z*17+0.5)
    const edge=0.017+0.008*f.progress+(ledge-0.5)*0.012
    const bank=smooth(distance,edge-0.005,edge+0.019)
    const floor=z<-0.34?head.level:f.level
    const rim=floor-0.012+bank*(0.023+0.035*detail+0.023*ledge)
    const blend=(1-smooth(distance,0.028,0.105))*smooth(z,-0.43,-0.38)*(1-smooth(z,-0.177,-0.129))
    h=THREE.MathUtils.lerp(h,rim,blend)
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

  // Meet the bowl cross-section exactly at the open front.
  if(z>LAKE.front-.024 && cu<=1){
    const bottom=LAKE.bed+(LAKE.level-LAKE.bed)*cu*cu
    result=THREE.MathUtils.lerp(result,bottom,THREE.MathUtils.smoothstep(z,LAKE.front-.024,LAKE.front))
  }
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
  rockDark: C('#263c44'),      // 幽深石隙阴影
  rockSun: C('#9ca6a3'),       // 向阳受光花岗岩暖灰面 (Image 1 暖灰受光刻面)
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
  summerMoss: C('#447036'),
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
  const rd = nearRiver(x,z) ? nearestOnGuide(RIVER_GUIDE,x,z).dist : Infinity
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
    const moss = THREE.MathUtils.smoothstep(h, 0.16, 0.22) * (1 - THREE.MathUtils.smoothstep(slope, 0.3, 0.8))
    out.lerp(mossCol, moss * 0.40)
    // 微斑块草甸高频质感：丰富草坪深浅交错自然层次
    const microPatch = (fbm(noise, x * 24 + 3, z * 24 + 7, 3, 2) - 0.5) * 0.22
    out.lerp(lushCol, Math.max(0, microPatch))

    // 山体与峭壁露岩判定（严格对齐目标参考图 media_1795059544712_5714ac76.jpg）：
    // 雄伟花岗岩主峰高耸陡峭，中央鞍部则保留开阔的绿色草坪山谷穿行
    const inCanyonWall = Math.abs(x - (-0.065)) < 0.16 && z >= -0.38 && z <= -0.14 && h > 0.19
    const mountainBody = THREE.MathUtils.smoothstep(h, 0.20, 0.29) * THREE.MathUtils.smoothstep(-z, -0.05, 0.12)
    const slopeRock = THREE.MathUtils.smoothstep(slope, 0.30, 0.72)
    const highSummit = THREE.MathUtils.smoothstep(h, 0.28, 0.44)
    let baseRockExposure = inCanyonWall ? 1.0 : Math.min(1.0, Math.max(mountainBody * 0.94, slopeRock * 0.90) + highSummit * 0.35)

    // Image 1 核心特征：中央绿色鞍部山谷 (x ∈ [0.03, 0.22], z ∈ [-0.40, -0.08]) 强制保留郁郁葱葱的草坪绿地！
    if (x >= 0.03 && x <= 0.22 && z >= -0.40 && z <= -0.08) {
      const passX = Math.abs(x - 0.12) / 0.09
      if (passX < 1.0) {
        const passGreen = (1.0 - passX * passX) * (1.0 - THREE.MathUtils.smoothstep(slope, 0.45, 0.85))
        baseRockExposure = Math.max(0.0, baseRockExposure * (1.0 - passGreen * 0.96))
      }
    }

    if (baseRockExposure > 0.04) {
      const rockNoise = fbm(noise, x * 10.0 + 8.0, z * 10.0 + 3.0, 3, 2)
      const macroNoise = fbm(noise, x * 3.5 + 1.2, z * 3.5 + 4.1, 2, 2)

      // 贴合图一：向阳花岗岩面暖灰，背阴冷深灰，山脊高光，杜绝泥土横向条纹
      const sunFacing = THREE.MathUtils.smoothstep(h, 0.22, 0.50) * 0.45 + rockNoise * 0.30
      const ridgeHigh = THREE.MathUtils.smoothstep(slope, 0.48, 1.05) * 0.40

      const rockColor = tmpA.copy(PALETTE.rockDark)
        .lerp(PALETTE.rock, 0.45 + macroNoise * 0.25)
        .lerp(PALETTE.rockSun, sunFacing * 0.75)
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
    // 贴合参考图：仅在低缓山坡鞍部、岩阶凹处 (h < 0.38 且 slope < 0.48) 自然浸润高山草绿
    if (h > 0.19 && h < 0.38 && slope < 0.50 && !inCanyonWall) {
      const patchNoise = fbm(noise, x * 15.0 + 4.2, z * 15.0 + 7.8, 3, 2)
      if (patchNoise > 0.42) {
        const patchStrength = THREE.MathUtils.smoothstep(patchNoise, 0.42, 0.70)
          * (1.0 - THREE.MathUtils.smoothstep(slope, 0.18, 0.50))
          * (1.0 - THREE.MathUtils.smoothstep(h, 0.22, 0.38))
        const alpineMoss = tmpA.copy(mossCol).lerp(lushCol, 0.35)
        out.lerp(alpineMoss, patchStrength * 0.65)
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

  // A broken snowline follows the gullies, with lichen and moss at the treeline.
  if (h > 0.205 && z < 0.06) {
    const sm = THREE.MathUtils.smoothstep
    const fold = noise(17*x + h*3, 10*z + 1.4*h)
    const grit = noise(39*x, 35*z + 15*h)
    const lichen = sm(fold + grit*0.28 - slope*0.085, 0.24, 0.88)
    const stone = tmpA.copy(PALETTE.rockDark).lerp(PALETTE.rockSun, sm(fold*0.7+grit*0.3,0.22,0.84))
    if (season !== 'winter') {
      const moss = season === 'autumn' ? PALETTE.autumnMoss : PALETTE.summerMoss
      stone.lerp(moss, lichen * (1-sm(h,0.25,0.49))*0.87)
    }
    const line = { winter:0.32, spring:0.49, summer:0.60, autumn:0.52 }[season]
    const snow = sm(h + 0.27*(fold-0.5) + 0.16*(grit-0.5) - Math.min(0.17,slope*0.03),line-0.023,line+0.024)
    stone.lerp(PALETTE.snowShadow, snow).lerp(PALETTE.snow, snow*sm(h,line,line+0.12))
    stone.lerp(PALETTE.snowShadow,0.125*sm(-z,0.18,0.47))
    out.lerp(stone,sm(h,0.205,0.35))
  }

  if (season!=='winter' && z< -0.14 && z> -0.406 && Math.abs(x+0.065)<0.13) {
    const dx=Math.abs(x+0.065)
    const damp=noise(x*22,z*33)
    const cool=tmpA.copy(PALETTE.rockDark).lerp(PALETTE.rockSun,0.16+0.46*damp)
    const moss=THREE.MathUtils.smoothstep(noise(x*29+5,z*17)+0.27*damp,0.56,0.86)
    cool.lerp(PALETTE.summerMoss,moss*0.85)
    out.lerp(cool,1-THREE.MathUtils.smoothstep(dx,0.04,0.126))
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
  const geo = new THREE.PlaneGeometry(1.68, 1.12, 288, 192)
  geo.rotateX(-Math.PI / 2)
  const pos = geo.attributes.position
  const colors = new Float32Array(pos.count * 3)

  for (let i = 0; i < pos.count; i++) {
    pos.setY(i, heightAt(pos.getX(i), pos.getZ(i)))
  }
  geo.computeVertexNormals()
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3))

  const terrainTime = { value: 0 }
  const snowDepth = { value:0 }
  const terrainWetness = { value: 0 }
  mats.terrain.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = terrainTime
    shader.uniforms.uSnowDepth=snowDepth
    shader.uniforms.uWetness = terrainWetness
    shader.vertexShader = `varying vec3 vTerrainWorld;\n` + shader.vertexShader
    shader.vertexShader = shader.vertexShader.replace('#include <begin_vertex>', `
      #include <begin_vertex>
      vTerrainWorld = (modelMatrix * vec4(transformed, 1.0)).xyz;
    `)
    shader.fragmentShader = `
      uniform float uTime;
      uniform float uWetness,uSnowDepth;
      varying vec3 vTerrainWorld;
      float gH1(vec2 p){ vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
      float gVN(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
        return mix(mix(gH1(i), gH1(i + vec2(1.0, 0.0)), f.x), mix(gH1(i + vec2(0.0, 1.0)), gH1(i + vec2(1.0, 1.0)), f.x), f.y); }
    ` + shader.fragmentShader

    shader.fragmentShader = shader.fragmentShader.replace('#include <color_fragment>', `
      #include <color_fragment>
      vec3 worldFaceN = normalize(cross(dFdx(vTerrainWorld), dFdy(vTerrainWorld)));
      float slopeW = 1.0 - clamp(abs(worldFaceN.y), 0.0, 1.0);
      float rockMask = smoothstep(0.19, 0.27, vTerrainWorld.y) * smoothstep(0.18, 0.45, slopeW);
      rockMask = max(rockMask, smoothstep(0.28, 0.40, vTerrainWorld.y));
      if (abs(vTerrainWorld.x - (-0.065)) < 0.16 && vTerrainWorld.z < -0.14) rockMask = max(rockMask, smoothstep(0.19, 0.23, vTerrainWorld.y));
      if (vTerrainWorld.x > 0.03 && vTerrainWorld.x < 0.21 && vTerrainWorld.z > -0.40 && vTerrainWorld.z < -0.08) rockMask *= 0.15;

      // 湖岸连续湿润加深 (参考几猫 soak 湿地特性)
      vec2 lDelta = (vTerrainWorld.xz - vec2(0.25, 0.36)) / vec2(0.34, 0.26);
      float lDist = dot(lDelta, lDelta);
      float shoreDepth = 0.148 - vTerrainWorld.y;
      float shoreSoak = smoothstep(-0.015, 0.008, shoreDepth) * smoothstep(1.35, 0.90, lDist);
      diffuseColor.rgb *= mix(1.0, 0.60, shoreSoak);

      if(uSnowDepth>.01 && vTerrainWorld.y>.153) {
        float pockets=.62*gVN(vTerrainWorld.xz*21.)+.38*gVN(vTerrainWorld.xz*135.);
        float up=abs(worldFaceN.y);
        float limit=.11+.45*(1.-pockets)+.53*(1.-up);
        float layer=smoothstep(limit,limit+.24,uSnowDepth);
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.78,.875,.98)*(.74+.32*pockets),layer);
      }
      // 雨天地面积水浸润加深 (Rain Wetness Soak & Darkening)
      if (uWetness > 0.005) {
        float rainDarken = mix(1.0, 0.70, uWetness);
        diffuseColor.rgb *= rainDarken;
      }

      // 岩石颗粒肌理与天然石层纹理 (随 rockMask 平滑过渡，消除高度硬边断层)
      if (rockMask > 0.005) {
        vec2 st = vTerrainWorld.xz + vTerrainWorld.y * vec2(0.55, 0.78);
        float grit1 = gVN(st * 42.0);
        float grit2 = gVN(st * 115.0);
        float strataLine = sin(vTerrainWorld.y * 165.0 + vTerrainWorld.x * 14.0 + grit1 * 3.8);
        float cragTone = mix(0.80, 1.18, grit1 * 0.48 + grit2 * 0.36 + smoothstep(-0.35, 0.70, strataLine) * 0.16);
        diffuseColor.rgb *= mix(1.0, cragTone, rockMask);
      }
      // 原型图天鹅绒草坪微观纤维质感与光泽 (Velvety Micro-Turf Shading)
      float grassMask = (1.0 - rockMask) * smoothstep(0.145, 0.162, vTerrainWorld.y);
      if (grassMask > 0.005) {
        float turfN = gVN(vTerrainWorld.xz * 115.0);
        float fiberN = gVN(vTerrainWorld.xz * 280.0);
        float microTuft = smoothstep(0.40, 0.82, turfN * 0.65 + fiberN * 0.35);
        diffuseColor.rgb *= mix(1.0, mix(0.92, 1.10, microTuft), grassMask);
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
      // 视点无关的世界空间几何刻面法线判定 (杜绝随镜头仰角闪烁的半粘土法线)
      vec3 fdx = dFdx(vViewPosition);
      vec3 fdy = dFdy(vViewPosition);
      vec3 faceNormal = normalize(cross(fdx, fdy));

      normal = normalize(mix(normal, faceNormal, rockMask * 0.82));

      if (rockMask > 0.05) {
        vec2 stN = vTerrainWorld.xz + vTerrainWorld.y * vec2(0.55, 0.78);
        float rockBump = gVN(stN * 78.0) * 0.6 + gVN(stN * 185.0) * 0.4;
        vec2 rockGrad = vec2(dFdx(rockBump), dFdy(rockBump)) * 0.085 * rockMask;
        normal = normalize(normal + vec3(rockGrad.x, rockGrad.y * 0.5, rockGrad.y));
      } else {
        // 低海拔草甸细腻草绒法线微凹凸，消除纯色贴图平面感
        float turfBump = gVN(vTerrainWorld.xz * 115.0);
        vec2 turfN = vec2(dFdx(turfBump), dFdy(turfBump)) * 0.032;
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
        float caustic = pow(focus, 5.0) * 1.12;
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
    { name: '前', from: [-0.84, 0.56], to: [0.84, 0.56], steps: 288, isFront: true, s0: 0.00, len: 1.68 },
    // 2. 右侧剖面 (Right, x = +0.84, z: +0.56 -> -0.56)
    { name: '右', from: [0.84, 0.56], to: [0.84, -0.56], steps: 192, isFront: false, s0: 1.68, len: 1.12 },
    // 3. 后背剖面 (Back,  z = -0.56, x: +0.84 -> -0.84)
    { name: '后', from: [0.84, -0.56], to: [-0.84, -0.56], steps: 288, isFront: false, s0: 2.80, len: 1.68 },
    // 4. 左侧剖面 (Left,  x = -0.84, z: -0.56 -> +0.56)
    { name: '左', from: [-0.84, -0.56], to: [-0.84, 0.56], steps: 192, isFront: false, s0: 4.48, len: 1.12 },
  ]

  function getSurfaceHeight(x, z, isFront) {
    const ySurf = heightAt(x, z)
    if (isFront && x >= lakeLeft && x <= lakeRight) {
      const cu = Math.abs(x - LAKE.x) / LAKE_FRONT_HALF
      return LAKE.level - (LAKE.level - LAKE.bed) * Math.max(0, 1.0 - cu * cu)
    }
    return ySurf
  }

  function getLayerBoundaries(yTop,x,z) {
    const fold=.006*Math.sin(14*x+18*z)+.003*Math.cos(43*x-36*z)+.0012*Math.sin(87*x+96*z)
    // 基准地表 GROUND ≈ 0.165
    // 山体隆起时主要由深层花岗岩基岩向上拱起支撑，表层黏土与表土保持贴合山表的薄覆层，避免山背截面变为厚泥层
    const extra = Math.max(0, yTop - 0.165)
    return [
      0.0,
      0.045 + fold + extra * 0.86, // 基岩顶
      0.088 + fold*.7 + extra * 0.92, // 碎石顶
      0.135 + fold*.5 + extra * 0.96, // 黏土顶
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

      const b0 = getLayerBoundaries(yTop0,x0,z0)
      const b1 = getLayerBoundaries(yTop1,x1,z1)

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

  const underside=new THREE.Mesh(new THREE.PlaneGeometry(1.68,1.12),mats.strata[0])
  underside.rotation.x=Math.PI/2
  underside.name='基岩底面'
  group.add(underside)
  const outColor = new THREE.Color()
  // Derive slopes and local occlusion from the sampled grid once.
  const stride = geo.parameters.widthSegments + 1
  const gradients = new Float32Array(pos.count), occlusion = new Float32Array(pos.count)
  for (let i=0; i<pos.count; i++) {
    const n = geo.attributes.normal
    gradients[i] = (Math.abs(n.getX(i))+Math.abs(n.getZ(i))) / Math.max(0.001,n.getY(i))
    const x = i%stride, y = Math.floor(i/stride)
    let concavity = 0
    for (const step of [2,5,10]) {
      if (x<step || x+step>=stride || y<step || y+step>geo.parameters.heightSegments) continue
      const dz = step*stride
      const bowl = pos.getY(i-step)+pos.getY(i+step)+pos.getY(i-dz)+pos.getY(i+dz)-4*pos.getY(i)
      concavity += Math.max(0,bowl)/(step*0.007)
    }
    occlusion[i] = Math.max(0.46,1-concavity*0.085)
  }
  const seasonalColors=new Map()
  let lastSeason
  function updateSeason(season) {
    if (season === lastSeason) return
    lastSeason = season
    if(seasonalColors.has(season)){
      colors.set(seasonalColors.get(season))
      geo.attributes.color.needsUpdate=true
      return
    }
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), z = pos.getZ(i), y = pos.getY(i)
      const slope = gradients[i]
      colorAt(x, z, y, slope, season, outColor)
      outColor.multiplyScalar(occlusion[i])
      colors[i * 3] = outColor.r
      colors[i * 3 + 1] = outColor.g
      colors[i * 3 + 2] = outColor.b
    }
    seasonalColors.set(season,colors.slice())
    geo.attributes.color.needsUpdate = true
  }

  updateSeason('spring')
  return {
    group, mesh, updateSeason,
    update(t, wetness = 0, snow=0) {
      snowDepth.value=snow
      terrainTime.value = t
      terrainWetness.value = wetness
    },
  }
}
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

// 群峰配置（按图二纵深布局：山脉巍峨耸立于后半场，形成雄伟的阶梯断崖台地群峰）
export const PEAKS = [
  // 1. 左侧大台地巍峨主峰 (Image 2: 宏伟壮丽的阶梯花岗岩主峰，基底开阔雄厚)
  { x: -0.38, z: -0.28, h: 0.54, r: 0.46, steepness: 1.10 },
  // 2. 中央中景金字塔奇峰 (Image 2: 瀑布正后方的阶梯台地奇峰，直插天际)
  { x: -0.05, z: -0.42, h: 0.44, r: 0.28, steepness: 1.18 },
  // 3. 右侧嶙峋主峰 (Image 2: 巍峨阶梯岩峰，多重岩柱与向阳岩阶)
  { x:  0.24, z: -0.28, h: 0.48, r: 0.40, steepness: 1.12 },
  // 4. 右侧余脉台地 (Image 2: 向右延伸的岩石山脊，平缓融入边缘)
  { x:  0.54, z: -0.24, h: 0.36, r: 0.34, steepness: 1.20 },
  // 5. 左后方雄浑山体 (加固左侧背景纵深)
  { x: -0.62, z: -0.30, h: 0.42, r: 0.36, steepness: 1.18 },
  // 6. 远景背景山脊 (闭合后部天际线)
  { x: -0.12, z: -0.48, h: 0.42, r: 0.38, steepness: 1.18 },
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

export function heightAt(x, z) {
  // 基础群峰高度场（结合雄浑花岗岩岩柱与天然岩壁台地）
  let peak = 0
  let peakWeight = 0
  for (let i = 0; i < PEAKS.length; i++) {
    const p = PEAKS[i]
    const dx = x - p.x, dz = z - p.z
    const d = Math.hypot(dx, dz) / p.r
    if (d < 1) {
      const w = 1 - d
      const angle = Math.atan2(dz, dx)
      // 花岗岩天然多边形柱状与板状节理厚肋（宽厚有力，彻底摒弃针状刀削刺）
      const rib = Math.cos(angle * 3.0 + i * 1.8) * 0.038 * Math.pow(w, 1.2)
        + Math.cos(angle * 5.0 - i * 0.9) * 0.020 * Math.pow(w, 1.4)
      // 真实高山岩石粗粝节理
      const rockRugged = (fbm(noise, (x - p.x) * 9.0 + i * 3.7, (z - p.z) * 9.0 + i * 5.1, 3, 2) - 0.5) * 0.035 * Math.pow(w, 1.2)
      const candidate = p.h * Math.pow(w, p.steepness ?? 1.18) + rib + rockRugged
      const blend = Math.max(0.08 - Math.abs(peak - candidate), 0) / 0.08
      peak = Math.max(peak, candidate) + blend * blend * 0.08 * 0.25
      peakWeight = Math.max(peakWeight, Math.pow(w, 0.95))
    }
  }

  let h = GROUND + peak

  // 图二核心视觉特征：雄伟壮丽的横向阶梯沉积岩断崖与平坦台地 (Stratified Terraces & Shelves)
  if (peakWeight > 0.03) {
    const yRel = Math.max(0, h - GROUND)
    // 3D 域微扭曲：模拟真实地质层理微倾斜与起伏，杜绝机械死板
    const warp = (fbm(noise, x * 5.5 + 2.3, z * 5.5 + 5.7, 3, 2) - 0.5) * 0.010
    const stepSize = 0.040 // 4.0cm 每级断崖阶梯厚度，清晰宏伟
    const phase = (yRel + warp) / stepSize
    const stepIdx = Math.floor(phase)
    const frac = phase - stepIdx

    // 0.00 ~ 0.52: 宽阔平缓台地 (Tread 平台)，平展舒缓，易驻留青苔草甸与高山松
    // 0.52 ~ 1.00: 险峻垂直断崖 (Riser 陡壁)，展现刚劲有力的水平岩层断崖
    let stepFrac
    if (frac < 0.52) {
      stepFrac = frac * 0.10 // 仅保留 10% 微坡，形成鲜明水平岩石台地
    } else {
      const t = (frac - 0.52) / 0.48
      const smoothT = t * t * (3.0 - 2.0 * t)
      stepFrac = 0.52 * 0.10 + (1.0 - 0.52 * 0.10) * smoothT
    }
    const terracedY = (stepIdx + stepFrac) * stepSize - warp
    const terraceStrength = THREE.MathUtils.smoothstep(peakWeight, 0.03, 0.60) * 0.95
    h = GROUND + THREE.MathUtils.lerp(yRel, terracedY, terraceStrength)
  }

  // 地表自然微起伏（草甸微丘）
  h += (fbm(noise, x * 4.2 + 2, z * 4.2 + 5, 4, 3) - 0.5) * 0.024
  h += (fbm(noise, x * 12 + 6, z * 12 + 1, 4, 2) - 0.5) * 0.010

  // 图二核心特征：瀑布峡谷阶梯岩壁 (Stepped Waterfall Canyon Amphitheater)
  // 瀑布跌水两侧呈阶梯状石壁层层展开，形成环抱跌水潭的壮观石阶剧场
  if (z >= -0.38 && z <= -0.14) {
    const canyonDistX = Math.abs(x - (-0.065))
    if (canyonDistX < 0.16) {
      const zProg = THREE.MathUtils.clamp((z - (-0.38)) / 0.24, 0, 1)
      const streamFloor = THREE.MathUtils.lerp(0.365, 0.212, zProg)
      if (canyonDistX < 0.026) {
        // 瀑布跌水中心深槽
        const slotT = canyonDistX / 0.026
        const slotY = streamFloor - 0.012 + slotT * slotT * 0.022
        h = THREE.MathUtils.lerp(h, Math.min(h, slotY), 0.85)
      } else {
        // 峡谷两侧台阶断崖 (3-4 级宽厚石阶，自水槽向两侧逐级拔高)
        const stepOffset = canyonDistX - 0.026
        const stepWidth = 0.030
        const tierIdx = Math.min(4, Math.floor(stepOffset / stepWidth))
        const tierShelfY = streamFloor + tierIdx * 0.045 + 0.016
        const wallStrength = (1.0 - THREE.MathUtils.smoothstep(canyonDistX, 0.026, 0.16)) * 0.92
        h = THREE.MathUtils.lerp(h, tierShelfY, wallStrength * 0.75)
      }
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
  rock: C('#5E5850'),          // 温暖风化花岗岩/沉积岩基础色
  rockDark: C('#322F2A'),      // 深色岩石阴影与节理缝隙
  rockSun: C('#989082'),       // 向阳岩面与台地边缘受光暖色
  rockWarm: C('#787064'),      // 暖褐石质
  rockHighlight: C('#B4AC9E'), // 阶梯棱角阳光高光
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
    const moss = THREE.MathUtils.smoothstep(h, 0.16, 0.22) * (1 - THREE.MathUtils.smoothstep(slope, 0.3, 0.8))
    out.lerp(mossCol, moss * 0.40)
    // 微斑块草甸高频质感：丰富草坪深浅交错自然层次
    const microPatch = (fbm(noise, x * 24 + 3, z * 24 + 7, 3, 2) - 0.5) * 0.22
    out.lerp(lushCol, Math.max(0, microPatch))

    // 峡谷与断崖露岩逻辑：
    // 1. 处于瀑布峡谷两侧石壁区域必定为坚毅岩壁 (Image 2: 标志性瀑布两侧沉积岩断崖)
    const inCanyonWall = Math.abs(x - (-0.065)) < 0.14 && z >= -0.36 && z <= -0.15 && h > 0.20
    const cliffRock = THREE.MathUtils.smoothstep(slope, 0.52, 1.10)
    const summitRock = THREE.MathUtils.smoothstep(h, 0.38, 0.48)
    const baseRockExposure = inCanyonWall ? 1.0 : Math.min(1.0, cliffRock * 0.95 + summitRock * 0.55)

    if (baseRockExposure > 0.05) {
      const rockNoise = fbm(noise, x * 12.0 + 8.0, z * 12.0 + 3.0, 3, 2)
      // 原型图特征：鲜明的横向沉积岩层理与节理带 (Strata Banding)
      const strata = Math.sin((h - 0.16) * 78.0 + rockNoise * 2.8)
      // 向阳面受光与背阳面阴影
      const sunFacing = THREE.MathUtils.smoothstep(h, 0.22, 0.52) * 0.55 + rockNoise * 0.45
      // 台地转折边缘微光 (Ledge Rim Highlight)
      const ledgeRim = Math.max(0, strata) * THREE.MathUtils.smoothstep(slope, 0.50, 0.85) * 0.45

      const rockColor = tmpA.copy(PALETTE.rockDark)
        .lerp(PALETTE.rockWarm, 0.35 + strata * 0.25)
        .lerp(PALETTE.rock, 0.40 + rockNoise * 0.35)
        .lerp(PALETTE.rockSun, sunFacing * 0.70 + ledgeRim)
      if (season === 'autumn') {
        rockColor.lerp(PALETTE.autumnRock, 0.35)
      }
      out.lerp(rockColor, baseRockExposure)
    }

    // 图二核心特征：高山阶梯台地表面生长的高山草甸与深绿苔藓 (Ledge Meadow & Moss)
    // 处于台地平缓区域 (slope < 0.75 且 h > 0.18，且非峡谷内侧垂直石阶)，赋予强烈的草甸苔藓生机
    if (slope < 0.75 && h > 0.18 && (!inCanyonWall || slope < 0.42)) {
      const ledgeFlat = 1.0 - THREE.MathUtils.smoothstep(slope, 0.18, 0.70)
      const shelfGreen = tmpA.copy(mossCol).lerp(lushCol, 0.45)
      out.lerp(shelfGreen, ledgeFlat * 0.85)
    }

    // 峰顶终年积雪（贴合设计稿：最高山尖覆盖纯白雪峰）
    const cap = THREE.MathUtils.smoothstep(h, 0.42, 0.49) * THREE.MathUtils.smoothstep(1.6 - slope, 0, 0.70)
    out.lerp(PALETTE.snow, cap * 0.95)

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

  // 高精地形表面网格（升级至 256×170，解析度显著提高，精准呈现台地断崖）
  const geo = new THREE.PlaneGeometry(1.68, 1.12, 256, 170)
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
      // 高山岩峰水平沉积层理与断崖台地受光节理
      if (vTerrainWorld.y > 0.18) {
        float rockH = smoothstep(0.18, 0.38, vTerrainWorld.y);
        float strataPhase = (vTerrainWorld.y - 0.16) * 150.0 + (gVN(vTerrainWorld.xz * 14.0) - 0.5) * 2.2;
        float strataLine = sin(strataPhase);
        float fissure = smoothstep(-0.80, -0.98, strataLine); // 水平节理暗槽
        float rim = smoothstep(0.70, 0.95, strataLine);        // 岩层凸棱受光
        diffuseColor.rgb *= mix(1.0, 0.88 + strataLine * 0.14 - fissure * 0.28 + rim * 0.18, rockH * 0.75);
        vec2 rockN = vec2(dFdx(strataLine), dFdy(strataLine)) * 0.045 * rockH;
        normal = normalize(normal + vec3(rockN.x, 0.0, rockN.y));
      } else {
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
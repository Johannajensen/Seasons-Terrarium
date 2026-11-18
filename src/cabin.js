// 山间原木小屋：水平堆叠原木、转角交错榫卯、雪松木瓦双坡屋顶、白框十字窗格与黑色木百叶窗板、石砌烟囱与炊烟、入户石板台阶与雨水桶。
// 严格对标参考图 (media_1794984441540_d85b9858.jpg) 真实高山木屋建筑形制。
import * as THREE from 'three'
import { merge as mergeGeometries } from './kit/geo.js'
import { metricUV } from './kit/textures.js'
import { heightAt } from './terrain.js'

export const CABIN = { x: -0.38, z: 0.18, angle: -0.38 }

export function createCabin(mats) {
  const group = new THREE.Group()
  group.name = '山间小屋'
  const gy = heightAt(CABIN.x, CABIN.z)
  group.position.set(CABIN.x, gy - 0.005, CABIN.z)
  group.rotation.y = CABIN.angle

  const W = 0.118, D = 0.088, H = 0.065 // 墙体面宽 / 进深 / 檐口高
  const foundH = 0.045
  const roofH = 0.048, overhangX = 0.015, overhangZ = 0.018
  const roofY = 0.012 + H

  // 1. 天然石砌地基 (嵌入地表土层，平稳找平)
  const foundGeo = new THREE.BoxGeometry(W + 0.022, foundH, D + 0.022)
  metricUV(foundGeo, 0.25, { along: 'x' })
  const found = new THREE.Mesh(foundGeo, mats.stone)
  found.position.y = -foundH / 2 + 0.012
  found.castShadow = true
  found.receiveShadow = true
  group.add(found)

  // 2. 水平堆叠原木墙体 (Horizontal Log Wall with Corner Interlocking Notches)
  const wallGeos = []
  // 主墙体核心体块
  const wallCore = new THREE.BoxGeometry(W, H, D)
  metricUV(wallCore, 0.28, { along: 'x' })
  wallCore.translate(0, 0.012 + H / 2, 0)
  wallGeos.push(wallCore)

  // 经典的四角交错外凸原木榫头 (Corner Interlocking Log Extensions)
  // 沿高度方向分布 8 层交错凸出原木头
  const NUM_LOG_TIERS = 8
  const tierH = H / NUM_LOG_TIERS
  const logExtend = 0.010
  for (let k = 0; k < NUM_LOG_TIERS; k++) {
    const yLog = 0.012 + (k + 0.5) * tierH
    const isEven = k % 2 === 0
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const cx = sx * (W / 2)
        const cz = sz * (D / 2)
        if (isEven) {
          // 沿 X 轴延伸的凸榫
          const bx = new THREE.BoxGeometry(logExtend * 2, tierH * 0.90, 0.012)
          bx.translate(cx + sx * (logExtend / 2), yLog, cz)
          wallGeos.push(bx)
        } else {
          // 沿 Z 轴延伸的凸榫
          const bz = new THREE.BoxGeometry(0.012, tierH * 0.90, logExtend * 2)
          bz.translate(cx, yLog, cz + sz * (logExtend / 2))
          wallGeos.push(bz)
        }
      }
    }
  }

  // 山墙三角区原木填充 (Gable Wall Triangular Sidings)
  for (const sx of [-1, 1]) {
    const tri = new THREE.Shape()
    tri.moveTo(-D / 2, 0)
    tri.lineTo(D / 2, 0)
    tri.lineTo(0, roofH)
    tri.closePath()
    const g = new THREE.ExtrudeGeometry(tri, { depth: 0.006, bevelEnabled: false })
    g.rotateY(Math.PI / 2)
    g.translate(sx * (W / 2 - 0.003), roofY, 0)
    metricUV(g, 0.28, { along: 'z' })
    wallGeos.push(g)
  }

  const mergedWallGeo = mergeGeometries(wallGeos)
  const wallMesh = new THREE.Mesh(mergedWallGeo, mats.cabinWall)
  wallMesh.castShadow = true
  wallMesh.receiveShadow = true
  group.add(wallMesh)

  // 3. 双坡雪松木瓦屋顶 (Gabled Cedar Shingle Roof)
  const roofGeos = [], snowGeos = []
  const slopeLen = Math.hypot(D / 2 + overhangZ, roofH)
  const pitchAngle = Math.atan2(roofH, D / 2 + overhangZ)
  const roofW = W + overhangX * 2

  for (const side of [-1, 1]) {
    // 单坡屋面
    const panel = new THREE.BoxGeometry(roofW, 0.006, slopeLen + 0.004)
    // 专门为木瓦投影 UV：沿 X 展开，沿坡度向上
    const pPos = panel.attributes.position
    const pUv = panel.attributes.uv
    for (let i = 0; i < pPos.count; i++) {
      const u = (pPos.getX(i) + roofW / 2) / roofW
      const v = (pPos.getZ(i) + slopeLen / 2) / slopeLen
      pUv.setXY(i, u * 2.2, v * 1.8)
    }
    const midZ = side * (D / 4 + overhangZ / 2)
    const midY = roofY + roofH / 2
    const rot = side * pitchAngle
    panel.rotateX(rot)
    panel.translate(0, midY, midZ)
    roofGeos.push(panel)

    // 冬季蓬松积雪层 (Winter Puffy Snow)
    const snow = new THREE.BoxGeometry(roofW + 0.006, 0.008, slopeLen + 0.008)
    snow.rotateX(rot)
    snow.translate(0, midY + 0.007, midZ)
    snowGeos.push(snow)
  }

  // 屋脊盖板梁 (Ridge Capping Timber)
  const ridgeBeam = new THREE.BoxGeometry(roofW + 0.004, 0.007, 0.010)
  ridgeBeam.translate(0, roofY + roofH + 0.002, 0)
  roofGeos.push(ridgeBeam)

  // 两侧山墙封檐板饰条 (Gable Rake / Bargeboards)
  for (const sx of [-1, 1]) {
    for (const side of [-1, 1]) {
      const rake = new THREE.BoxGeometry(0.004, 0.008, slopeLen + 0.006)
      const rot = side * pitchAngle
      rake.rotateX(rot)
      const midZ = side * (D / 4 + overhangZ / 2)
      const midY = roofY + roofH / 2
      rake.translate(sx * (W / 2 + overhangX), midY, midZ)
      roofGeos.push(rake)
    }
  }

  const roofGeo = mergeGeometries(roofGeos)
  const roofMesh = new THREE.Mesh(roofGeo, mats.cabinRoof)
  roofMesh.castShadow = true
  roofMesh.receiveShadow = true
  group.add(roofMesh)

  const roofSnowMesh = new THREE.Mesh(mergeGeometries(snowGeos), mats.roofSnow)
  roofSnowMesh.castShadow = true
  roofSnowMesh.visible = false
  group.add(roofSnowMesh)

  // 4. 白木窗框与十字格窗 (White Framed Multi-Pane Windows)
  const frameGeos = [], glowGeos = [], shutterGeos = []

  // 构造一套标准美式山间小木屋窗户（含白窗框、外凸白窗台、十字/六格木窗格、暖光玻璃、两扇黑色木百叶窗板）
  function buildWindow(opts) {
    const { cx, cy, cz, facing, width, height, isSixPane = false } = opts
    const frameT = 0.0035, frameD = 0.006

    // A. 外凸纯白木窗框与厚窗台 (Crisp White Trim & Projecting Sill)
    const topTrim = new THREE.BoxGeometry(facing === 'x' ? frameD : width + frameT * 2, frameT, facing === 'x' ? width + frameT * 2 : frameD)
    topTrim.translate(cx, cy + height / 2 + frameT / 2, cz)
    frameGeos.push(topTrim)

    const botSill = new THREE.BoxGeometry(facing === 'x' ? frameD + 0.005 : width + frameT * 3.5, frameT * 1.3, facing === 'x' ? width + frameT * 3.5 : frameD + 0.005)
    botSill.translate(facing === 'x' ? cx + 0.002 : cx, cy - height / 2 - frameT * 0.6, facing === 'x' ? cz : cz + 0.002)
    frameGeos.push(botSill)

    const leftTrim = new THREE.BoxGeometry(facing === 'x' ? frameD : frameT, height, facing === 'x' ? frameT : frameD)
    leftTrim.translate(facing === 'x' ? cx : cx - width / 2 - frameT / 2, cy, facing === 'x' ? cz - width / 2 - frameT / 2 : cz)
    frameGeos.push(leftTrim)

    const rightTrim = new THREE.BoxGeometry(facing === 'x' ? frameD : frameT, height, facing === 'x' ? frameT : frameD)
    rightTrim.translate(facing === 'x' ? cx : cx + width / 2 + frameT / 2, cy, facing === 'x' ? cz + width / 2 + frameT / 2 : cz)
    frameGeos.push(rightTrim)

    // 细木窗格 (Muntin Bars)
    const hBar = new THREE.BoxGeometry(facing === 'x' ? frameD * 0.7 : width, 0.0022, facing === 'x' ? width : frameD * 0.7)
    hBar.translate(cx, cy, cz)
    frameGeos.push(hBar)

    if (isSixPane) {
      // 六格窗：两道纵向竖条
      for (const offset of [-width * 0.22, width * 0.22]) {
        const vBar = new THREE.BoxGeometry(facing === 'x' ? frameD * 0.7 : 0.0022, height, facing === 'x' ? 0.0022 : frameD * 0.7)
        vBar.translate(facing === 'x' ? cx : cx + offset, cy, facing === 'x' ? cz + offset : cz)
        frameGeos.push(vBar)
      }
    } else {
      // 四格十字窗：单道纵向竖条
      const vBar = new THREE.BoxGeometry(facing === 'x' ? frameD * 0.7 : 0.0022, height, facing === 'x' ? 0.0022 : frameD * 0.7)
      vBar.translate(cx, cy, cz)
      frameGeos.push(vBar)
    }

    // B. 内凹暖光透亮玻璃 (Warm Amber Glow Glass)
    const glass = new THREE.BoxGeometry(facing === 'x' ? 0.002 : width - 0.002, height - 0.002, facing === 'x' ? width - 0.002 : 0.002)
    glass.translate(facing === 'x' ? cx - 0.002 : cx, cy, facing === 'x' ? cz : cz - 0.002)
    glowGeos.push(glass)

    // C. 左右两扇纯正黑色木百叶窗板 (Classic Matte Black Louver Shutters)
    const sW = width * 0.44, sH = height, sD = 0.004
    for (const side of [-1, 1]) {
      // 百叶窗基板
      const shutter = new THREE.BoxGeometry(facing === 'x' ? sD : sW, sH, facing === 'x' ? sW : sD)
      if (facing === 'x') {
        const offsetZ = cz + side * (width / 2 + sW / 2 + frameT * 0.8)
        shutter.rotateY(-side * 0.18)
        shutter.translate(cx + 0.001, cy, offsetZ)
      } else {
        const offsetX = cx + side * (width / 2 + sW / 2 + frameT * 0.8)
        shutter.rotateY(side * 0.18)
        shutter.translate(offsetX, cy, cz + 0.001)
      }
      shutterGeos.push(shutter)

      // 百叶微凹凸条纹 (Louver Slats)
      const numSlats = 5
      for (let s = 0; s < numSlats; s++) {
        const slatY = cy - sH * 0.38 + (s / (numSlats - 1)) * sH * 0.76
        const slat = new THREE.BoxGeometry(
          facing === 'x' ? sD * 1.3 : sW * 0.85,
          sH * 0.10,
          facing === 'x' ? sW * 0.85 : sD * 1.3
        )
        if (facing === 'x') {
          const offsetZ = cz + side * (width / 2 + sW / 2 + frameT * 0.8)
          slat.rotateY(-side * 0.18)
          slat.translate(cx + 0.002, slatY, offsetZ)
        } else {
          const offsetX = cx + side * (width / 2 + sW / 2 + frameT * 0.8)
          slat.rotateY(side * 0.18)
          slat.translate(offsetX, slatY, cz + 0.002)
        }
        shutterGeos.push(slat)
      }
    }
  }

  // 窗 1: 右侧山墙面经典大窗 (+X 侧，直对草甸、独木树与小溪，为参考图一最核心视觉标志)
  buildWindow({
    cx: W / 2 + 0.003, cy: 0.012 + 0.038, cz: 0.0,
    facing: 'x', width: 0.042, height: 0.036, isSixPane: true,
  })

  // 窗 2: 正前入户面窗户 (+Z 侧，门左侧对开窗，对标参考图一入户面特征)
  buildWindow({
    cx: -0.026, cy: 0.012 + 0.038, cz: D / 2 + 0.002,
    facing: 'z', width: 0.028, height: 0.028, isSixPane: false,
  })

  // 窗 3: 后背通风小窗 (-Z 侧)
  buildWindow({
    cx: -0.015, cy: 0.012 + 0.040, cz: -D / 2 - 0.002,
    facing: 'z', width: 0.022, height: 0.022, isSixPane: false,
  })

  const windowFramesMesh = new THREE.Mesh(mergeGeometries(frameGeos), mats.windowFrame)
  windowFramesMesh.castShadow = true
  const windowGlowMesh = new THREE.Mesh(mergeGeometries(glowGeos), mats.windowGlow)
  const windowShuttersMesh = new THREE.Mesh(mergeGeometries(shutterGeos), mats.windowShutter)
  windowShuttersMesh.castShadow = true
  group.add(windowFramesMesh, windowGlowMesh, windowShuttersMesh)

  // 5. 入户正门与石阶门廊 (Entrance Door & Stepping Stone Porch)
  const doorW = 0.024, doorH = 0.046, doorD = 0.005
  const doorX = 0.020, doorY = 0.012 + doorH / 2, doorZ = D / 2 + 0.001
  const doorGeo = new THREE.BoxGeometry(doorW, doorH, doorD)
  metricUV(doorGeo, 0.12, { along: 'y' })
  doorGeo.translate(doorX, doorY, doorZ)
  const doorMesh = new THREE.Mesh(doorGeo, mats.door)
  doorMesh.castShadow = true
  group.add(doorMesh)

  // 门框饰条
  const doorFrameGeos = []
  const dfTop = new THREE.BoxGeometry(doorW + 0.006, 0.0035, 0.006)
  dfTop.translate(doorX, doorY + doorH / 2 + 0.0018, doorZ)
  doorFrameGeos.push(dfTop)
  for (const sx of [-1, 1]) {
    const dfSide = new THREE.BoxGeometry(0.003, doorH, 0.006)
    dfSide.translate(doorX + sx * (doorW / 2 + 0.0015), doorY, doorZ)
    doorFrameGeos.push(dfSide)
  }
  const doorFrameMesh = new THREE.Mesh(mergeGeometries(doorFrameGeos), mats.windowFrame)
  group.add(doorFrameMesh)

  // 入户平整石阶门廊 (Stone Entry Step)
  const stepGeo = new THREE.BoxGeometry(doorW + 0.014, 0.007, 0.018)
  metricUV(stepGeo, 0.15, { along: 'x' })
  stepGeo.translate(doorX, 0.012 + 0.0035, doorZ + 0.010)
  const stepMesh = new THREE.Mesh(stepGeo, mats.stone)
  stepMesh.castShadow = true
  stepMesh.receiveShadow = true
  group.add(stepMesh)

  // 6. 经典雨水收集木桶 (Rustic Rain Barrel at Corner)
  // 严格贴合参考图一：位于正前右转角处的复古雨水收集桶
  const barrelGroup = new THREE.Group()
  barrelGroup.name = '雨水桶'
  const barrelR = 0.009, barrelH = 0.020
  const barrelX = W / 2 + 0.005, barrelZ = D / 2 + 0.005, barrelY = 0.012 + barrelH / 2
  const barrelGeo = new THREE.CylinderGeometry(barrelR * 0.95, barrelR * 0.85, barrelH, 12)
  metricUV(barrelGeo, 0.10, { along: 'y' })
  const barrelMesh = new THREE.Mesh(barrelGeo, mats.door)
  barrelMesh.position.set(barrelX, barrelY, barrelZ)
  barrelMesh.castShadow = true
  barrelGroup.add(barrelMesh)

  // 铁质桶箍 (Iron Hoops)
  const hoopGeos = []
  for (const hy of [-barrelH * 0.32, barrelH * 0.32]) {
    const hoop = new THREE.CylinderGeometry(barrelR * 0.97, barrelR * 0.97, 0.002, 12, 1, true)
    hoop.translate(barrelX, barrelY + hy, barrelZ)
    hoopGeos.push(hoop)
  }
  const hoopsMesh = new THREE.Mesh(mergeGeometries(hoopGeos), mats.ironHardware)
  barrelGroup.add(hoopsMesh)

  // 桶内平静水面
  const barrelWater = new THREE.Mesh(new THREE.CircleGeometry(barrelR * 0.90, 12), mats.lakeWater)
  barrelWater.rotation.x = -Math.PI / 2
  barrelWater.position.set(barrelX, barrelY + barrelH * 0.46, barrelZ)
  barrelGroup.add(barrelWater)
  group.add(barrelGroup)

  // 7. 纯正乱石砌筑烟囱 (Fieldstone Masonry Chimney)
  // 严格贴合参考图一：矗立在小屋左后方山墙脊顶的粗粝深色石砌烟囱，贯通地面至屋顶
  const chimW = 0.024, chimD = 0.024
  const chimX = -W / 2 + 0.006, chimZ = 0.0
  const chimH = roofY + roofH + 0.026 // 从地基一直高出屋脊
  const chimGeo = new THREE.BoxGeometry(chimW, chimH, chimD)
  metricUV(chimGeo, 0.18, { along: 'y' })
  chimGeo.translate(chimX, chimH / 2, chimZ)
  const chimneyMesh = new THREE.Mesh(chimGeo, mats.stone)
  chimneyMesh.castShadow = true
  chimneyMesh.receiveShadow = true
  group.add(chimneyMesh)

  // 烟囱石砌出檐顶盖 (Chiseled Stone Cap)
  const capH = 0.007
  const capY = chimH + capH / 2
  const capGeo = new THREE.BoxGeometry(chimW + 0.006, capH, chimD + 0.006)
  metricUV(capGeo, 0.15, { along: 'x' })
  capGeo.translate(chimX, capY, chimZ)
  const capMesh = new THREE.Mesh(capGeo, mats.stone)
  capMesh.castShadow = true
  group.add(capMesh)

  // 黑色铸铁出烟排口 (Iron Flue Collar)
  const flueGeo = new THREE.CylinderGeometry(0.0055, 0.006, 0.006, 10)
  flueGeo.translate(chimX, capY + capH / 2 + 0.003, chimZ)
  const flueMesh = new THREE.Mesh(flueGeo, mats.ironHardware)
  group.add(flueMesh)

  // 8. 袅袅炊烟微粒链 (Soft Natural Curling Smoke Plume)
  const smokes = []
  const smokeOrigin = new THREE.Vector3(chimX, capY + capH / 2 + 0.008, chimZ)
  const SMOKE_COUNT = 14
  for (let i = 0; i < SMOKE_COUNT; i++) {
    const sp = new THREE.Sprite(mats.smoke.clone())
    sp.material.name = '炊烟 · 软烟粒'
    group.add(sp)
    smokes.push(sp)
  }

  function updateSmoke(t) {
    for (let i = 0; i < smokes.length; i++) {
      const life = ((t * 0.14 + i / smokes.length) % 1)
      const sp = smokes[i]
      sp.position.copy(smokeOrigin)
      // 竖向轻柔升腾并随风向右前山谷方向微弧飘拂
      sp.position.y += life * 0.26
      sp.position.x += life * life * 0.065 + Math.sin(t * 0.75 + i) * 0.007 * life
      sp.position.z += life * life * 0.045 + Math.cos(t * 0.60 + i * 1.8) * 0.008 * life
      const size = 0.014 + life * 0.085
      sp.scale.set(size, size, 1)
      sp.material.opacity = 0.42 * (1.0 - life) * Math.min(1.0, life * 7.0 + 0.15)
    }
  }
  updateSmoke(2.5)

  function updateSeason(season) {
    roofSnowMesh.visible = season === 'winter'
  }
  updateSeason('spring')

  return { group, updateSeason, updateSmoke }
}

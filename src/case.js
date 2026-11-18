// 展示箱：深色木底座 + 金色黄铜框架 + 顶部荧光青光带 + 玻璃面。
import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { merge as mergeGeometries } from './kit/geo.js'
import { metricUV } from './kit/textures.js'

const IX = 0.86, IZ = 0.58, TOP = 1.08 // 玻璃内空半宽 / 半深 / 箱高（扩大纵深与开阔度，对齐图二俯瞰比例）

function box(w, h, d, x, y, z, geos) {
  const g = new THREE.BoxGeometry(w, h, d)
  g.translate(x, y, z)
  geos.push(g)
  return g
}

export function createCase(mats) {
  const base = new THREE.Group()
  base.name = '木质底座'
  const frame = new THREE.Group()
  frame.name = '黄铜框架'
  const glassGroup = new THREE.Group()
  glassGroup.name = '玻璃面'

  // ---- 底座 ----
  const BW = IX * 2 + 0.30, BD = IZ * 2 + 0.18
  const woodGeos = []
  const body = new RoundedBoxGeometry(BW, 0.32, BD, 3, 0.014)
  body.translate(0, -0.17, 0)
  woodGeos.push(body)
  box(BW + 0.06, 0.028, BD + 0.06, 0, -0.015, 0, woodGeos) // 台面
  box(BW + 0.02, 0.026, BD + 0.02, 0, -0.345, 0, woodGeos) // 底裙
  const woodGeo = mergeGeometries(woodGeos)
  metricUV(woodGeo, 0.7, { along: 'x' })
  const woodMesh = new THREE.Mesh(woodGeo, mats.baseWood)
  woodMesh.castShadow = true
  woodMesh.receiveShadow = true
  base.add(woodMesh)

  const trimGeos = []
  // 台面与底裙黄铜包边
  for (const y of [-0.030, -0.36]) {
    box(BW + 0.065, 0.008, BD + 0.065, 0, y, 0, trimGeos)
  }
  // 正面抽屉缝
  const frontZ = BD / 2 + 0.003
  box(BW - 0.20, 0.004, 0.004, 0, -0.105, frontZ, trimGeos)
  box(BW - 0.20, 0.004, 0.004, 0, -0.225, frontZ, trimGeos)
  const trimMesh = new THREE.Mesh(mergeGeometries(trimGeos), mats.brassDark)
  trimMesh.castShadow = true
  base.add(trimMesh)

  // 抽屉中央铜拉手铭牌（位于底座中间正立面，与设计稿一致）
  const plateGeo = new THREE.BoxGeometry(0.08, 0.026, 0.006)
  plateGeo.translate(0, -0.155, frontZ + 0.004)
  const plateMesh = new THREE.Mesh(plateGeo, mats.brass)
  plateMesh.castShadow = true
  base.add(plateMesh)

  // 气压计表盘（底座右侧，与设计稿图一一致）
  const gaugeGroup = new THREE.Group()
  gaugeGroup.position.set(0.48, -0.155, frontZ + 0.003)
  const bezelGeo = new THREE.CylinderGeometry(0.044, 0.046, 0.012, 32)
  bezelGeo.rotateX(Math.PI / 2)
  const bezelMesh = new THREE.Mesh(bezelGeo, mats.brass)
  bezelMesh.castShadow = true
  const faceGeo = new THREE.CircleGeometry(0.039, 32)
  const faceMesh = new THREE.Mesh(faceGeo, mats.gaugeDial)
  faceMesh.position.z = 0.007
  gaugeGroup.add(bezelMesh, faceMesh)
  base.add(gaugeGroup)

  // 左侧旋钮（保持对称平衡）
  const leftKnob = new THREE.Mesh(new THREE.SphereGeometry(0.015, 16, 12), mats.brass)
  leftKnob.scale.set(1, 1, 0.6)
  leftKnob.position.set(-0.48, -0.155, frontZ + 0.005)
  leftKnob.castShadow = true
  base.add(leftKnob)

  // 四只柜脚
  const footGeos = []
  for (const fx of [-(IX + 0.02), (IX + 0.02)]) for (const fz of [-(IZ - 0.02), (IZ - 0.02)]) {
    const f = new THREE.CylinderGeometry(0.028, 0.036, 0.065, 12)
    f.translate(fx, -0.395, fz)
    footGeos.push(f)
  }
  const footMesh = new THREE.Mesh(mergeGeometries(footGeos), mats.brassDark)
  footMesh.castShadow = true
  base.add(footMesh)

  // ---- 黄铜框架 ----
  const fg = []
  const T = 0.016 // 方管边长
  for (const x of [-IX, IX]) for (const z of [-IZ, IZ]) {
    box(T, TOP + T, T, x, (TOP + T) / 2 - T / 2, z, fg) // 立柱
    box(T * 1.8, 0.022, T * 1.8, x, 0.008, z, fg) // 柱脚
    box(T * 1.6, 0.016, T * 1.6, x, TOP + 0.005, z, fg) // 柱头
  }
  for (const y of [0.012, TOP]) {
    for (const z of [-IZ, IZ]) box(IX * 2 + T, T, T, 0, y, z, fg)
    for (const x of [-IX, IX]) box(T, T, IZ * 2 + T, x, y, 0, fg)
  }
  // 顶面玻璃压条
  for (const z of [-IZ + 0.03, IZ - 0.03]) box(IX * 2 - 0.04, 0.006, 0.008, 0, TOP - 0.004, z, fg)
  for (const x of [-IX + 0.03, IX - 0.03]) box(0.008, 0.006, IZ * 2 - 0.04, x, TOP - 0.004, 0, fg)
  const frameMesh = new THREE.Mesh(mergeGeometries(fg), mats.brass)
  frameMesh.castShadow = false
  frameMesh.receiveShadow = true
  frame.add(frameMesh)

  // 顶角黄铜立柱饰顶（Finials，柱顶突出的小立柱球饰）
  const finials = []
  for (const x of [-IX, IX]) for (const z of [-IZ, IZ]) {
    const post = new THREE.CylinderGeometry(0.007, 0.009, 0.026, 16)
    post.translate(x, TOP + 0.022, z)
    finials.push(post)
    const cap = new THREE.SphereGeometry(0.010, 16, 12)
    cap.translate(x, TOP + 0.038, z)
    finials.push(cap)
  }
  const finialMesh = new THREE.Mesh(mergeGeometries(finials), mats.brass)
  finialMesh.castShadow = false
  frame.add(finialMesh)

  // 顶面中央经典黄铜气密旋钮/压销（图二俯视图关键视觉特征：位于顶玻璃偏上方 z = -0.20）
  const topKnobGeos = []
  const knobZ = -0.20
  const topBase = new THREE.CylinderGeometry(0.016, 0.024, 0.018, 24)
  topBase.translate(0, TOP + 0.009, knobZ)
  topKnobGeos.push(topBase)
  const topStem = new THREE.CylinderGeometry(0.009, 0.011, 0.018, 24)
  topStem.translate(0, TOP + 0.022, knobZ)
  topKnobGeos.push(topStem)
  const topHead = new THREE.SphereGeometry(0.020, 24, 18)
  topHead.scale(1, 0.75, 1)
  topHead.translate(0, TOP + 0.036, knobZ)
  topKnobGeos.push(topHead)
  const topKnobMesh = new THREE.Mesh(mergeGeometries(topKnobGeos), mats.brass)
  frame.add(topKnobMesh)

  // ---- 顶部荧光青 LED 环形灯带（设计稿显著特征：内侧顶部通长泛光青色灯条）----
  const neonGeos = []
  const glowGeos = []
  const NT = 0.006, GT = 0.022, NY = TOP - 0.008
  for (const z of [-IZ + 0.014, IZ - 0.014]) {
    neonGeos.push(new THREE.BoxGeometry(IX * 2 - 0.028, NT, NT).translate(0, NY, z))
    glowGeos.push(new THREE.BoxGeometry(IX * 2 - 0.024, GT, GT).translate(0, NY, z))
  }
  for (const x of [-IX + 0.014, IX - 0.014]) {
    neonGeos.push(new THREE.BoxGeometry(NT, NT, IZ * 2 - 0.028).translate(x, NY, 0))
    glowGeos.push(new THREE.BoxGeometry(GT, GT, IZ * 2 - 0.024).translate(x, NY, 0))
  }
  const neonMesh = new THREE.Mesh(mergeGeometries(neonGeos), mats.neonCyan)
  const glowMesh = new THREE.Mesh(mergeGeometries(glowGeos), mats.neonCyanGlow)
  frame.add(neonMesh, glowMesh)

  // ---- 玻璃（五面，单层透明） ----
  const panes = [
    { w: IX * 2, h: TOP, pos: [0, TOP / 2, IZ], rot: [0, 0, 0] },
    { w: IX * 2, h: TOP, pos: [0, TOP / 2, -IZ], rot: [0, Math.PI, 0] },
    { w: IZ * 2, h: TOP, pos: [IX, TOP / 2, 0], rot: [0, Math.PI / 2, 0] },
    { w: IZ * 2, h: TOP, pos: [-IX, TOP / 2, 0], rot: [0, -Math.PI / 2, 0] },
    { w: IX * 2, h: IZ * 2, pos: [0, TOP, 0], rot: [-Math.PI / 2, 0, 0] },
  ]
  for (const p of panes) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(p.w, p.h), mats.glass)
    m.position.set(...p.pos)
    m.rotation.set(...p.rot)
    m.renderOrder = 10
    glassGroup.add(m)
  }

  return { base, frame, glass: glassGroup }
}
import * as T from 'three'
import { createFaroeSea, level } from './faroe-water.js'
import {
  buildFaroeLand,
  buildFaroeProps,
  distanceToSea,
  stackDistance,
  height,
  lightX,
  lightZ,
  archX,
  archZ,
  finX,
  finZ,
} from './faroe-land.js'

const smooth = T.MathUtils.smoothstep

function workshop(group, glow) {
  const stone = new T.MeshStandardMaterial({ roughness: 0.92, flatShading: true })
  const tiles = stone.clone()
  const box = new T.BoxGeometry()
  const pebble = new T.DodecahedronGeometry(1, 0)
  const tube = new T.CylinderGeometry(1, 1, 1, 12)
  const objects = new Map(), pose = new T.Object3D()

  function make(geo, x, y, z, w, h, d, c, rx = 0, ry = 0, rz = 0, mat = stone) {
    if (c === 'glass') { mat = glow; c = '#ffffff' }
    const key = geo.id + '-' + mat.id
    if (!objects.has(key)) objects.set(key, { geo, mat, items: [] })
    pose.position.set(x, y, z)
    pose.rotation.set(rx, ry, rz, 'YXZ')
    pose.scale.set(w, h, d)
    pose.updateMatrix()
    objects.get(key).items.push([pose.matrix.clone(), new T.Color(c)])
  }

  function finish() {
    for (const { geo, mat, items } of objects.values()) {
      const batch = new T.InstancedMesh(geo, mat, items.length)
      items.forEach(([matrix, color], i) => { batch.setMatrixAt(i, matrix); batch.setColorAt(i, color) })
      batch.castShadow = mat !== glow
      batch.receiveShadow = mat !== glow
      group.add(batch)
    }
  }

  return { make, box, pebble, tube, tiles, finish, stone }
}

export const faroeViews = {
  home: ['群岛远眺', [-0.24, 0.72, 1.38], [0.16, 0.30, -0.02]],
  waterfall: ['穆拉福斯瀑布', [-0.15, 0.37, 0.66], [-0.155, 0.255, 0.20]],
  kallur: ['卡鲁尔断崖', [0.14, 0.56, 0.38], [0.50, 0.34, 0.14]],
  arch: ['海蚀拱门', [0.76, 0.30, 0.72], [0.85, 0.22, 0.26]],
  village: ['草顶村落', [-0.60, 0.44, 0.28], [-0.22, 0.35, -0.04]],
  top: ['峡湾俯瞰', [0.12, 1.48, 0.62], [0.05, 0.26, -0.08]],
}

export function createFaroe(mats) {
  let seed = 6291
  const rand = () => ((seed = Math.imul(seed, 1664525) + 1013904223 >>> 0) / 4294967296)
  const group = new T.Group()
  group.name = '法罗群岛 · 北大西洋悬崖'

  const { mesh, ground, terrainUniforms, hit } = buildFaroeLand(group, rand)
  const w = workshop(group, mats.windowGlow)
  let currentWet = 0
  const props = buildFaroeProps(group, w, rand, () => currentWet)
  w.finish()

  // Kallur lighthouse lantern halo
  const lantern = new T.Sprite(new T.SpriteMaterial({
    transparent: true, depthTest: true, depthWrite: false, blending: T.AdditiveBlending,
  }))
  const disc = document.createElement('canvas')
  disc.width = disc.height = 128
  const ctx = disc.getContext('2d'), halo = ctx.createRadialGradient(64, 64, 0, 64, 64, 64)
  halo.addColorStop(0, '#fffee2')
  halo.addColorStop(0.24, '#ffd075a8')
  halo.addColorStop(1, '#ffac2900')
  ctx.fillStyle = halo
  ctx.fillRect(0, 0, 128, 128)
  lantern.material.map = new T.CanvasTexture(disc)
  lantern.scale.set(0.085, 0.072, 1)
  lantern.position.set(lightX, height(lightX, lightZ) + 0.060, lightZ)
  group.add(lantern)

  const water = createFaroeSea(distanceToSea, stackDistance)
  const cabin = { group: new T.Group() }

  const catchment = {
    hit(x, z) {
      if (Math.hypot(x - archX, z - archZ) < 0.08) return level + 0.12
      if (Math.hypot(x - finX, z - finZ) < 0.15) return level + 0.14
      return hit(x, z)
    },
  }

  let currentWinter = false
  const vegetation = {
    group: new T.Group(),
    updateSeason(season) {
      currentWinter = season === 'winter'
      terrainUniforms.uSeasonTint.value.set(({
        summer: '#ffffff',
        spring: '#eef7d8',
        autumn: '#d4a662',
        winter: '#a4b5aa',
      })[season] || '#ffffff')
      props.updateSeason(season)
    },
    setSnow(depth, wet) {
      currentWet = wet
      terrainUniforms.uWet.value = wet
      terrainUniforms.uSnow.value = depth
      terrainUniforms.uWinter.value = currentWinter ? 1 : 0
      props.update(wet, depth, currentWinter)
    },
  }

  let windCur = 0.25
  function update(t, wet, snow, wind = windCur) {
    windCur = wind
    currentWet = wet
    const glow = smooth(mats.windowGlow.emissiveIntensity, 0.55, 2.8)
    lantern.visible = glow > 0.004 || wet > 0.35
    const beaconPulse = 0.34 + 0.66 * Math.pow(0.5 + 0.5 * Math.cos(1.65 * t), 8)
    lantern.material.opacity = Math.max(glow, wet * 0.45) * beaconPulse
  }

  return {
    landscape: { mesh, group, update },
    cabin,
    vegetation,
    water,
    catchment,
  }
}

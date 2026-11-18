// 四季生态箱 · 主场景组装与作品交互
import * as THREE from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { enableToneMapping } from './environment/tonemap.js'
import { createMaterials, createStudioEnvironment, createBackdrop } from './materials.js'
import { createLandscape } from './terrain.js'
import { createCase } from './case.js'
import { createVegetation } from './vegetation.js'
import { createCabin } from './cabin.js'
import { createWater } from './water.js'
import { createBirds } from './birds.js'
import { createClouds, createSunFlare, createMist, createRain, createSnow } from './effects.js'
import { bindParams, excludeFromFraming, framingReport } from './kit/edit3d.js'
import { metricUV } from './kit/textures.js'
import { createHUD } from './hud.js'
import { createToolInteractions } from './interactions.js'

// 严格贴合设计稿图一：微俯视微缩景观视角，湖面舒展清透，完整展示顶框与底部黄铜仪器
const HOME_POSITION = new THREE.Vector3(0.0, 0.72, 2.52)
const HOME_TARGET = new THREE.Vector3(0, 0.30, 0)
const DAY_SUN = new THREE.Color('#FFF4E2')
const EDGE_SUN = new THREE.Color('#FFAD68')
const DAY_CLOUD = new THREE.Color('#F6F7FA')
const EDGE_CLOUD = new THREE.Color('#C8A88E')

export function createScene({ asset }) {
  enableToneMapping({ curve: 'agx' })
  const scene = new THREE.Scene()
  scene.background = createBackdrop()
  scene.backgroundIntensity = 1.0
  scene.fog = new THREE.Fog('#1C1712', 4.5, 11)
  scene.environment = createStudioEnvironment()
  scene.environmentIntensity = 0.40

  const camera = new THREE.PerspectiveCamera(38, 1, 0.01, 30)
  camera.position.copy(HOME_POSITION)
  camera.lookAt(HOME_TARGET)

  // 温暖的环境漫射光（适度柔和，保持深邃阴影对比与立体感）
  const ambientLight = new THREE.AmbientLight('#FFF4E6', 0.42)
  ambientLight.name = '环境漫射光'

  // 主日光源（左上方斜照，投射温暖阳光与高反差投影）
  const sun = new THREE.DirectionalLight('#FFF3E2', 3.6)
  sun.name = '主光 · 太阳'
  sun.position.set(-1.6, 2.3, 1.6)
  sun.castShadow = true
  sun.shadow.mapSize.set(2048, 2048)
  Object.assign(sun.shadow.camera, { left: -1.6, right: 1.6, top: 1.6, bottom: -1.6, near: 0.1, far: 8 })
  sun.shadow.normalBias = 0.003
  sun.shadow.bias = -0.0001
  sun.target.position.set(0, 0.28, 0)

  // 展陈背侧补光（高亮照亮生态箱后侧山体与地质截面）
  const backLight = new THREE.DirectionalLight('#F6ECE0', 1.45)
  backLight.name = '补光 · 后侧展陈'
  backLight.position.set(0.1, 1.8, -2.4)
  backLight.target.position.set(0, 0.25, 0)

  // 展陈左侧补光（照亮生态箱左侧地质截面）
  const leftLight = new THREE.DirectionalLight('#EAF0F8', 1.15)
  leftLight.name = '补光 · 左侧展陈'
  leftLight.position.set(-2.4, 1.4, -0.1)
  leftLight.target.position.set(0, 0.25, 0)

  // 展陈右侧补光（照亮生态箱右侧地质截面与湖岸）
  const rightLight = new THREE.DirectionalLight('#F4EDE2', 1.15)
  rightLight.name = '补光 · 右侧展陈'
  rightLight.position.set(2.4, 1.4, -0.1)
  rightLight.target.position.set(0, 0.25, 0)

  const mats = createMaterials()
  const landscape = createLandscape(mats)
  const caseParts = createCase(mats)
  const windUniforms = {
    time: { value: 0 }, wind: { value: 0.12 }, gust: { value: new THREE.Vector4(0, 0, 0.42, 0) },
  }
  const vegetation = createVegetation(mats, windUniforms)
  const cabin = createCabin(mats)
  cabin.group.scale.setScalar(0.75)

  const water = createWater(mats)
  const clouds = createClouds(mats)
  const sunFlare = createSunFlare()
  const mist = createMist()
  const rain = createRain(water)
  const snow = createSnow(mats)
  const birds = createBirds()

  const floorGeo = new THREE.PlaneGeometry(14, 14)
  floorGeo.rotateX(-Math.PI / 2)
  metricUV(floorGeo, 1.44, { along: 'x' })
  const floor = new THREE.Mesh(floorGeo, mats.floor)
  floor.name = '展陈地面'
  floor.position.y = -0.461
  floor.receiveShadow = true
  excludeFromFraming(floor)

  const terrarium = new THREE.Group()
  terrarium.name = '四季生态箱'
  terrarium.add(
    caseParts.base, caseParts.frame, caseParts.glass, landscape.group,
    vegetation.group, cabin.group, water.group, clouds.group,
    birds.group, sunFlare.sprite, mist.group, rain.points, snow.points,
  )
  scene.add(
    terrarium, floor, camera, ambientLight,
    sun, sun.target,
    backLight, backLight.target,
    leftLight, leftLight.target,
    rightLight, rightLight.target
  )
  if (typeof window !== 'undefined') window.__SCENE__ = scene

  const urlParams = typeof window !== 'undefined' ? new URLSearchParams(window.location.search) : null
  const weatherParam = urlParams?.get('weather')
  const seasonParam = urlParams?.get('season')
  const settings = {
    season: seasonParam || 'spring',
    weather: weatherParam || 'clear',
    time: 15 + 14 / 60,
  }
  const climate = { wind: 0.12, cover: 0, gust: 0, weatherLight: 1 }

  function applyDaylight(hour) {
    const t = THREE.MathUtils.clamp((hour - 6) / 14, 0, 1)
    const altitude = Math.sin(t * Math.PI)
    sun.position.set(THREE.MathUtils.lerp(-2.2, 2.2, t), 0.32 + altitude * 2.35, 1.65)
    sun.color.copy(EDGE_SUN).lerp(DAY_SUN, Math.min(1, altitude * 1.6))
    sun.intensity = (0.75 + altitude * 2.95) * climate.weatherLight
    ambientLight.intensity = 0.32 + altitude * 0.18
    backLight.intensity = (0.85 + altitude * 0.60) * climate.weatherLight
    leftLight.intensity = (0.70 + altitude * 0.45) * climate.weatherLight
    rightLight.intensity = (0.70 + altitude * 0.45) * climate.weatherLight
    scene.environmentIntensity = 0.22 + altitude * 0.20
    scene.backgroundIntensity = 0.82 + altitude * 0.22
    scene.fog.color.set('#181714').lerp(new THREE.Color('#2B261E'), altitude * 0.55)

    if (settings.weather === 'rain') {
      sun.intensity = (0.75 + altitude * 2.95) * 0.32 * climate.weatherLight
      ambientLight.color.set('#8FA2B8')
      ambientLight.intensity = 0.24 + altitude * 0.10
      scene.fog.color.set('#1A2028')
      sunFlare.update(0)
    } else if (settings.weather === 'cloudy') {
      sun.intensity = (0.75 + altitude * 2.95) * 0.62 * climate.weatherLight
      ambientLight.color.set('#D4E0EE')
      ambientLight.intensity = 0.35 + altitude * 0.15
      scene.fog.color.set('#24262A')
      sunFlare.update(altitude * 0.25)
    } else if (settings.weather === 'snow') {
      sun.intensity = (0.75 + altitude * 2.95) * 0.55 * climate.weatherLight
      ambientLight.color.set('#E2EEFA')
      ambientLight.intensity = 0.38 + altitude * 0.16
      scene.fog.color.set('#1C222C')
      sunFlare.update(altitude * 0.2)
    } else {
      ambientLight.color.set('#FFF4E6')
      mats.cloud.color.copy(EDGE_CLOUD).lerp(DAY_CLOUD, Math.min(1, altitude * 1.8))
      mats.cloud.emissiveIntensity = 0.12 + altitude * 0.18
      sunFlare.update(altitude)
    }
    mats.windowGlow.emissiveIntensity = 1.15 + (1 - altitude) * 1.65
  }

  function apply(s = settings, instant = false) {
    landscape.updateSeason(s.season)
    vegetation.updateSeason(s.season)
    cabin.updateSeason(s.season)
    water.updateSeason(s.season)
    climate.wind = { clear: 0.12, wind: 0.85, cloudy: 0.28, rain: 0.45, snow: 0.35 }[s.weather] ?? 0.12
    climate.cover = { clear: 0, wind: 0.3, cloudy: 0.85, rain: 1.25, snow: 0.7 }[s.weather] ?? 0
    climate.weatherLight = { clear: 1, wind: 0.9, cloudy: 0.65, rain: 0.45, snow: 0.58 }[s.weather] ?? 1
    snow.points.visible = s.weather === 'snow'
    // 雨滴由每帧的云层覆盖率统一开启；如果是直接带参启动则直接就绪
    rain.points.visible = instant && s.weather === 'rain'
    clouds.setWeather(s.weather, s.season, instant)
    applyDaylight(s.time)
    clouds.update(windUniforms.time.value, 0.016, climate.wind, climate.cover, camera, sun)
  }
  const off = bindParams(asset, 'climate', settings, {
    season: {
      label: '季节', type: 'enum',
      options: [
        { label: '春', value: 'spring' }, { label: '夏', value: 'summer' },
        { label: '秋', value: 'autumn' }, { label: '冬', value: 'winter' },
      ],
    },
    weather: {
      label: '天气', type: 'enum',
      options: [
        { label: '晴', value: 'clear' }, { label: '风', value: 'wind' },
        { label: '多云', value: 'cloudy' }, { label: '雨', value: 'rain' },
        { label: '降雪', value: 'snow' },
      ],
    },
    time: { label: '日照时间', type: 'number', min: 6, max: 20, step: 0.05 },
  }, apply, { name: '四季与天气' })

  asset.register('terrarium', terrarium, { name: '四季生态箱' })
  asset.register('base', caseParts.base, { name: '木质底座', parent: 'terrarium' })
  asset.register('frame', caseParts.frame, { name: '黄铜框架', parent: 'terrarium' })
  asset.register('glass', caseParts.glass, { name: '玻璃面', parent: 'terrarium' })
  asset.register('terrain', landscape.group, { name: '山河地形', parent: 'terrarium' })
  asset.register('forest', vegetation.group, { name: '松林与散石', parent: 'terrarium' })
  asset.register('cabin', cabin.group, { name: '山间小屋', parent: 'terrarium' })
  asset.register('water', water.group, { name: '瀑布与河湖', parent: 'terrarium' })
  asset.register('clouds', clouds.group, { name: '漂浮云朵', parent: 'terrarium' })
  asset.register('birds', birds.group, { name: '高山飞鸟群', parent: 'terrarium' })
  asset.register('mist', mist.group, { name: '低空雾带', parent: 'terrarium' })
  asset.register('camera', camera, { name: '主相机' })
  console.debug('[terrarium] framing', framingReport(scene, terrarium))

  function play({ canvas, container, signal }) {
    const controls = new OrbitControls(camera, canvas)
    if (typeof window !== 'undefined') {
      window.__sceneCamera = camera
      window.__sceneControls = controls
    }
    const urlParams = typeof window !== 'undefined' ? new URLSearchParams(window.location.search) : null
    const viewParam = urlParams?.get('view')
    const weatherParam = urlParams?.get('weather')
    const seasonParam = urlParams?.get('season')
    if (weatherParam && ['clear', 'wind', 'cloudy', 'rain', 'snow'].includes(weatherParam)) {
      settings.weather = weatherParam
    }
    if (seasonParam && ['spring', 'summer', 'autumn', 'winter'].includes(seasonParam)) {
      settings.season = seasonParam
    }
    if (weatherParam || seasonParam) {
      apply(settings, true)
    }

    function resetCamera() {
      const damping = controls.enableDamping
      controls.enableDamping = false
      controls.update()
      if (viewParam === 'top') {
        camera.position.set(0.0, 2.05, 0.05)
        controls.target.set(0.0, 0.20, 0.0)
      } else if (viewParam === 'mountain') {
        camera.position.set(0.0, 0.58, 0.82)
        controls.target.set(0.0, 0.28, -0.16)
      } else if (viewParam === 'waterfall') {
        camera.position.set(-0.06, 0.38, 0.35)
        controls.target.set(-0.055, 0.25, -0.10)
      } else if (viewParam === 'birds') {
        camera.position.set(0.02, 0.62, 0.55)
        controls.target.set(0.06, 0.52, -0.05)
      } else if (viewParam === 'stream') {
        camera.position.set(0.05, 0.36, 0.38)
        controls.target.set(-0.01, 0.22, 0.08)
      } else if (viewParam === 'clouds') {
        camera.position.set(0.0, 0.90, 1.25)
        controls.target.set(0.0, 0.90, 0.0)
      } else if (viewParam === 'cabin') {
        // 严格精确对齐参考图 media_1794984441540_d85b9858.jpg 经典俯瞰构图：左上小木屋、中路小径与林荫树、右侧奔流小溪、左下清澈湖泊
        camera.position.set(-0.02, 0.54, 0.46)
        controls.target.set(-0.16, 0.16, 0.18)
      } else if (viewParam === 'cabin-close') {
        // 小木屋精致特写：白框十字格窗、黑色木百叶窗板、原木榫卯、石烟囱与炊烟、雨水桶
        camera.position.set(-0.18, 0.35, 0.34)
        controls.target.set(-0.35, 0.19, 0.18)
      } else if (viewParam === 'lake') {
        // 湖泊生态俯瞰：清澈翡翠碧波、手作木舟、游鱼群、睡莲与木码头
        camera.position.set(0.24, 0.50, 0.64)
        controls.target.set(0.24, 0.145, 0.38)
      } else if (viewParam === 'boat') {
        // 滩头系缆木舟特写
        camera.position.set(0.06, 0.30, 0.52)
        controls.target.set(0.12, 0.148, 0.39)
      } else {
        camera.position.copy(HOME_POSITION)
        controls.target.copy(HOME_TARGET)
      }
      controls.update()
      controls.enableDamping = damping
    }
    resetCamera()
    controls.enableDamping = true
    controls.dampingFactor = 0.075
    controls.rotateSpeed = 0.42
    controls.zoomSpeed = 0.55
    controls.enablePan = true
    controls.minDistance = 0.45
    controls.maxDistance = 3.6
    controls.minPolarAngle = 0.02
    controls.maxPolarAngle = 1.48
    controls.update()

    const interactions = createToolInteractions({
      canvas, camera, controls, signal, terrain: landscape.mesh, water, clouds, mist, climate, windUniforms,
    })
    const hud = createHUD({
      container, signal, settings, apply, climate,
      onTool: interactions.setTool, onReset: resetCamera, onTime: applyDaylight,
    })
    let elapsed = 0
    return {
      update(dt) {
        elapsed += dt
        interactions.update(dt)
        const isRaining = settings.weather === 'rain' && clouds.isRainReady()
        rain.points.visible = isRaining
        landscape.update(elapsed, isRaining ? 1.0 : 0.0)
        controls.update()
        const wind = climate.wind + climate.gust
        windUniforms.time.value = elapsed
        windUniforms.wind.value = wind
        clouds.update(elapsed, dt, wind, climate.cover, camera, sun)
        // 只有六片乌云完成聚拢并覆盖整个缸顶后才允许降雨。
        window.__TERRARIUM_WEATHER__ = {
          ...clouds.getState(),
          raining: rain.points.visible,
        }
        birds.update(elapsed)
        cabin.updateSmoke(elapsed + 2.5)
        water.update(elapsed, wind, isRaining ? 1.0 : 0.0)
        mist.update(elapsed, wind)
        rain.update(elapsed, dt, wind)
        snow.update(elapsed, dt, wind)
        hud.update()
      },
      dispose() {
        controls.dispose()
        hud.dispose()
      },
    }
  }

  return {
    scene, camera, play,
    dispose() {
      off()
      water.dispose()
      const resources = new Set()
      scene.traverse((object) => {
        if (object.geometry) resources.add(object.geometry)
        for (const m of [object.material].flat()) if (m) resources.add(m)
      })
      for (const r of resources) r.dispose()
      scene.environment?.dispose()
      scene.background?.dispose()
    },
  }
}
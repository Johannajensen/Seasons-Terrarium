import {createCoast,coastViews} from './coast.js'
import {createFaroe,faroeViews} from './faroe.js'
import {createNight,solarTime} from './night.js'
import {createCatchment} from './catchment.js'
// Bottled Skies · 一罐天空 · 主场景组装与作品交互
import * as THREE from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { enableToneMapping } from './environment/tonemap.js'
import { createMaterials, createStudioEnvironment } from './materials.js'
import { createLandscape, heightAt, LAKE } from './terrain.js'
import { createVegetation } from './vegetation.js'
import { createCabin } from './cabin.js'
import { createWater } from './water.js'
import { createBirds } from './birds.js'
import { createClouds, createSunFlare, createMist, createRain, createSnow } from './effects.js'
import { bindParams, excludeFromFraming, framingReport } from './kit/edit3d.js'
import { createHUD } from './hud.js'
import { createToolInteractions } from './interactions.js'

const HOME_POSITION = new THREE.Vector3(0.36, 1.075, 2.57)
const HOME_TARGET = new THREE.Vector3(0, 0.324, 0)
const DAY_SUN = new THREE.Color('#ffe6bc')
const EDGE_SUN = new THREE.Color('#FFAD68')
const DAY_CLOUD = new THREE.Color('#F6F7FA')
const EDGE_CLOUD = new THREE.Color('#C8A88E')

export function createScene({ asset, world='valley', onWorld, initial } = {}) {
  const coast=world==='coast', faroe=world==='faroe', maritime=coast||faroe
  enableToneMapping({ curve: 'agx', exposure: 1.21 })
  const scene = new THREE.Scene()
  scene.background = null
  scene.fog = new THREE.Fog('#1C1712', 3.05, 6.5)
  scene.environment = createStudioEnvironment()
  scene.environmentIntensity = 0.40

  const camera = new THREE.PerspectiveCamera(38, 1, 0.01, 30)
  camera.position.copy(HOME_POSITION)
  camera.lookAt(HOME_TARGET)

  // 温暖的环境漫射光（适度柔和，保持深邃阴影对比与立体感）
  const ambientLight = new THREE.HemisphereLight('#e3f5ff', '#9f9574', 0.75)
  ambientLight.name = '环境漫射光'

  // 主日光源（左上方斜照，投射温暖阳光与高反差投影）
  const sun = new THREE.DirectionalLight('#FFF3E2', 3.6)
  sun.name = '主光 · 太阳'
  sun.position.set(-1.6, 2.3, 1.6)
  sun.castShadow = true
  sun.shadow.mapSize.set(1024, 1024)
  sun.shadow.autoUpdate=Boolean(asset)
  sun.shadow.needsUpdate=true
  Object.assign(sun.shadow.camera, { left: -1.12, right: 1.12, top: 1.12, bottom: -1.12, near: 0.1, far: 8 })
  sun.shadow.radius = 2.4
  sun.shadow.normalBias = 0.0022
  sun.shadow.bias = -0.0003
  sun.target.position.set(0, 0.28, 0)

  // 展陈背侧补光（高亮照亮生态箱后侧山体与地质截面）
  const backLight = new THREE.DirectionalLight('#bfebff', 1.45)
  backLight.name = '补光 · 后侧'
  backLight.position.set(0.1, 1.8, -2.4)
  backLight.target.position.set(0, 0.25, 0)

  // 展陈左侧补光（照亮生态箱左侧地质截面）
  const leftLight = new THREE.DirectionalLight('#EAF0F8', 1.15)
  leftLight.name = '补光 · 左侧'
  leftLight.position.set(-2.4, 1.4, -0.1)
  leftLight.target.position.set(0, 0.25, 0)

  // 展陈右侧补光（照亮生态箱右侧地质截面与湖岸）
  const rightLight = new THREE.DirectionalLight('#F4EDE2', 1.15)
  rightLight.name = '补光 · 右侧'
  rightLight.position.set(2.4, 1.4, -0.1)
  rightLight.target.position.set(0, 0.25, 0)

  const mats = maritime ? {
    windowGlow:new THREE.MeshStandardMaterial({color:'#ffeeb7',emissive:'#ffb149'}),
    cloud:new THREE.MeshStandardMaterial()
  } : createMaterials()
  const windUniforms = {
    snow:{value:0}, wet:{value:0},
    time: { value: 0 }, wind: { value: 0.12 }, gust: { value: new THREE.Vector4(0, 0, 0.42, 0) },
  }
  function valley(){
    const landscape=createLandscape(mats)
    const vegetation=createVegetation(mats,windUniforms,landscape.mesh)
    const cabin=createCabin(mats)
    cabin.group.scale.setScalar(.75)
    const water=createWater(mats,sun)
    return {landscape,vegetation,cabin,water,catchment:createCatchment(landscape,cabin,vegetation,water)}
  }
  const {landscape,vegetation,cabin,water,catchment}=faroe?createFaroe(mats):coast?createCoast(mats):valley()
  const clouds = createClouds(mats)
  if(coast){
    for(const m of clouds.group.children){
      const {base}=m.userData.cloudItem
      base.y+=.146
      base.z-=.132
      base.sy*=.71
    }
  }
  if(faroe){
    for(const m of clouds.group.children){
      const {base}=m.userData.cloudItem
      base.y-=.065
      base.z-=.16
      base.sy*=.76
    }
  }
  const sunFlare = createSunFlare()
  const mist = createMist()
  const rain=createRain(water,catchment)
  const snow=createSnow(catchment)
  const birds = createBirds()
  const nightSky=createNight(cabin,world)

  // A soft footprint under the cutaway, with no visible floor or horizon seam.
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(3.5,2.9),new THREE.ShaderMaterial({
    transparent:true, depthWrite:false,
    vertexShader:`
      #include <common>
      #include <logdepthbuf_pars_vertex>
      varying vec2 p;
      void main(){
        p=position.xy;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
        #include <logdepthbuf_vertex>
      }`,
    fragmentShader:`
      #include <logdepthbuf_pars_fragment>
      varying vec2 p;
      void main(){
        #include <logdepthbuf_fragment>
        float dist=length(max(abs(p)-vec2(.802,.522),0.));
        float shade=.44*exp(-dist*24.)+.31*exp(-dist*6.5);
        gl_FragColor=vec4(.018,.056,.085,shade);
      }`
  }))
  floor.rotation.x=-Math.PI/2
  floor.position.y=-.002
  floor.visible=!maritime
  floor.name='山谷 · 柔影'
  floor.renderOrder=-5
  excludeFromFraming(floor,nightSky.sky)

  const terrarium = new THREE.Group()
  terrarium.name = 'Bottled Skies · 一罐天空'
  terrarium.add(
    landscape.group,
    vegetation.group, cabin.group, water.group, clouds.group,
    nightSky.group, birds.group, sunFlare.sprite, mist.group, rain.points, snow.points,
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
  const weatherParam = ['clear','wind','cloudy','rain','snow'].find(v=>v===urlParams?.get('weather'))
  const seasonParam = ['spring','summer','autumn','winter'].find(v=>v===urlParams?.get('season'))
  const settings = {
    season: seasonParam || (maritime?'summer':'spring'),
    weather: weatherParam || 'clear',
    time: urlParams?.has('time') && Number.isFinite(Number(urlParams.get('time'))) ?
      ((Number(urlParams.get('time'))%24)+24)%24 : 15 + 14 / 60,
    ...initial,
  }
  const climate = { wind: 0.12, cover: 0, gust: 0, weatherLight: 1 }

  const sky={rain:0,snow:0,cloudy:0,fall:0,wet:0,depth:0}
  const cool=new THREE.Color('#c6dcff'), dusk=new THREE.Color('#283244')
  const fogClear=new THREE.Color('#b9dbe1'), fogRain=new THREE.Color('#516b85'), fogSnow=new THREE.Color('#c0d5e7')
  const skyBlue=new THREE.Color('#dcefff'), overcast=new THREE.Color('#a6c7ec'), frost=new THREE.Color('#ecf6ff')
  const pale=new THREE.Color('#eeefff')
  let started=false
  const blueHour=new THREE.Color('#789deb'), midnight=new THREE.Color('#0b1533')
  const rose=new THREE.Color('#ff815b'), dawn=new THREE.Color('#ffb581')
  const cloudTint=new THREE.Color(), lunar=new THREE.Color('#192e64')
  function applyDaylight(hour,flash=0) {
    const clock=solarTime(hour,settings.season,world)
    const {phase,elevation,day,twilight,night,moon}=clock
    const altitude=Math.max(0,elevation)
    const edge=Math.cos(phase)>0?dawn:rose
    const cover=Math.min(1,sky.rain+.8*sky.snow+.58*sky.cloudy)
    const fill=.36*sky.rain+.62*sky.snow+.24*sky.cloudy
    sun.position.set(-3.6*Math.cos(phase),.38+altitude*2,.95-1.9*twilight)
    sun.position.lerp(moon,1-day)
    sun.color.copy(EDGE_SUN).lerp(DAY_SUN,Math.min(1,altitude*1.6)).lerp(cool,cover*.86)
    sun.intensity=(1.1+altitude*4.2)*(1-cover*.91)
    sun.color.lerp(edge,twilight).lerp(blueHour,1-day)
    sun.intensity=sun.intensity*day+1.13*night*(1-cover)
    sun.shadow.radius=2.4+cover*3.2
    ambientLight.color.copy(skyBlue).lerp(overcast,sky.rain+.46*sky.cloudy).lerp(frost,sky.snow)
    ambientLight.intensity=(.64+altitude*.40)*(1+fill)+flash*.36
    backLight.color.set('#bfebff').lerp(pale,sky.snow)
    backLight.intensity=(1.05+altitude*1.25)*(1-.54*cover)+flash*1.6
    leftLight.intensity=rightLight.intensity=(.25+altitude*.18)*(1+.21*cover)
    scene.environmentIntensity=(.36+altitude*.25)*(1-.19*sky.rain+.24*sky.snow)
    scene.fog.color.copy(dusk).lerp(fogClear,altitude*.7).lerp(fogRain,sky.rain).lerp(fogSnow,sky.snow)
    scene.fog.near=faroe?1.65-.75*cover:coast?1.83-.81*cover:2.5-1.06*cover
    scene.fog.far=faroe?4.20-1.45*cover:coast?4.51-1.46*cover:5.55-1.35*cover
    sunFlare.update(altitude*(1-cover))
    const dark=1-day
    ambientLight.color.lerp(edge,.32*twilight).lerp(blueHour,.64*dark)
    ambientLight.groundColor.set('#9f9574').lerp(midnight,dark)
    ambientLight.intensity*=1-.12*dark+.47*twilight
    backLight.intensity*=1-.22*dark+.6*twilight
    backLight.color.lerp(edge,twilight).lerp(blueHour,dark)
    leftLight.color.set('#eaf0f8').lerp(edge,twilight*.64).lerp(blueHour,dark*.74)
    rightLight.color.copy(leftLight.color)
    leftLight.intensity=rightLight.intensity*=1-.34*dark+.7*twilight
    scene.environmentIntensity*=1-.53*dark+.4*twilight
    scene.fog.color.lerp(edge,.34*twilight).lerp(midnight,dark)
    if(maritime)scene.fog.color.lerp(fogRain,(faroe?.42:.3)*day*(1-twilight))
    mats.windowGlow.emissive.set('#ffc17d').lerp(rose,.79*dark)
    mats.windowGlow.emissiveIntensity=.42+.6*cover+3.9*dark+1.6*twilight
    cloudTint.setRGB(1,1,1).lerp(edge,twilight*.83).lerp(lunar,dark*.91)
    clouds.group.children.forEach(c=>c.material?.uniforms?.uSkyTint?.value.copy(cloudTint))
    nightSky.update(clock,windUniforms.time.value,cover,settings.season,sky.wet,flash)
    water.setSky(clock,cover)
    birds.group.visible=day>.24
    mats.cloud.color.copy(EDGE_CLOUD).lerp(DAY_CLOUD,Math.min(1,altitude*1.8))
    mats.cloud.emissiveIntensity=(.12+altitude*.18)*(1-cover)
  }

  function updateWeather(dt,snap=false) {
    const {season,weather}=settings
    const winter=season==='winter'
    const damp=(current,target,k)=>snap?target:THREE.MathUtils.damp(current,target,k,dt)
    for(const mode of ['rain','snow','cloudy']) sky[mode]=damp(sky[mode],weather===mode?1:0,1.24)
    const ready=weather==='rain' && clouds.isRainReady()
    sky.fall=damp(sky.fall,ready?1:0,ready?1.75:3.9)
    sky.wet=damp(sky.wet,sky.fall,sky.fall>sky.wet?.86:.24)
    const base=winter?.67:0
    const target=weather==='snow'?1:base
    sky.depth=Math.max(base,damp(sky.depth,target,weather==='snow'?.22:weather==='rain'?.39:.14))
    if(target===0 && sky.depth<.008) sky.depth=0
    catchment.setWeather?.(sky.depth,winter)
    rain.points.visible=sky.fall>.012
    snow.points.visible=sky.snow>.014
    cabin.setSnow?.(sky.depth)
    vegetation.setSnow(sky.depth,sky.wet)
    landscape.update?.(windUniforms.time.value,sky.wet,winter?0:sky.depth)
    applyDaylight(settings.time,clouds.getState().lightning)
  }

  let lastFaroeMist = -99
  function apply(s=settings,instant=false) {
    landscape.updateSeason?.(s.season)
    vegetation.updateSeason(s.season)
    cabin.updateSeason?.(s.season)
    water.updateSeason?.(s.season)
    climate.wind=faroe
      ? ({clear:.28,wind:1.45,cloudy:.55,rain:.92,snow:.78}[s.weather]??.28)
      : ({clear:.12,wind:.85,cloudy:.28,rain:.45,snow:.35}[s.weather]??.12)
    climate.cover=faroe
      ? ({clear:.18,wind:.42,cloudy:1.05,rain:1.35,snow:.85}[s.weather]??.18)
      : ({clear:0,wind:.3,cloudy:.85,rain:1.25,snow:.7}[s.weather]??0)
    if(faroe && (s.weather==='cloudy'||s.weather==='rain')){
      mist.addMist(-.24,-.48,.48)
      mist.addMist(.14,-.34,.42)
      lastFaroeMist=windUniforms.time.value
    }
    clouds.setWeather(s.weather,s.season,instant)
    clouds.update(windUniforms.time.value,.016,climate.wind,climate.cover,camera,sun)
    updateWeather(0,instant||!started)
    sun.shadow.needsUpdate=true
    started=true
  }
  let off
  if (asset) {
    off = bindParams(asset, 'climate', settings, {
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
      time: { label: '昼夜时间', type: 'number', min: 0, max: 23.99, step: 0.01 },
    }, apply, { name: '四季与天气' })

    asset.register('terrarium', terrarium, { name: 'Bottled Skies · 一罐天空' })
    asset.register('terrain', landscape.group, { name: '山河地形', parent: 'terrarium' })
    asset.register('forest', vegetation.group, { name: '松林与散石', parent: 'terrarium' })
    asset.register('cabin', cabin.group, { name: '山间小屋', parent: 'terrarium' })
    asset.register('water', water.group, { name: '瀑布与河湖', parent: 'terrarium' })
    asset.register('clouds', clouds.group, { name: '漂浮云朵', parent: 'terrarium' })
    asset.register('birds', birds.group, { name: '高山飞鸟群', parent: 'terrarium' })
    asset.register('mist', mist.group, { name: '低空雾带', parent: 'terrarium' })
    asset.register('camera', camera, { name: '主相机' })
    console.debug('[Bottled Skies] framing', framingReport(scene, terrarium))
  } else {
    apply(settings,true)
  }

  function play({ canvas, container, signal }) {
    const controls = new OrbitControls(camera, canvas)
    if (typeof window !== 'undefined') {
      window.__sceneCamera = camera
      window.__sceneControls = controls
    }
    const urlParams = typeof window !== 'undefined' ? new URLSearchParams(window.location.search) : null
    const viewParam = initial?null:urlParams?.get('view')
    function resetCamera(viewParam = null) {
      currentView = viewParam==='home'?null:viewParam
      fitView()
      const damping = controls.enableDamping
      controls.enableDamping = false
      controls.update()
      if(faroe){
        const [,eye,look]=Object.hasOwn(faroeViews,viewParam)?faroeViews[viewParam]:faroeViews.home
        water.setView(viewParam)
        nightSky.setView(viewParam)
        camera.position.set(...eye)
        controls.target.set(...look)
      } else if(coast){
        const [,eye,look]=Object.hasOwn(coastViews,viewParam)?coastViews[viewParam]:coastViews.home
        water.setView(viewParam)
        nightSky.setView(viewParam)
        camera.position.set(...eye)
        controls.target.set(...look)
      } else if (viewParam === 'top') {
        camera.position.set(0.0, 2.05, 0.05)
        controls.target.set(0.0, 0.20, 0.0)
      } else if (viewParam === 'mountain') {
        camera.position.set(0.0, 0.701, 1.19)
        controls.target.set(0.0, 0.579, -0.16)
      } else if (viewParam === 'waterfall') {
        camera.position.set(-0.027, 0.408, 0.28)
        controls.target.set(-0.065, 0.257, -0.149)
      } else if (viewParam === 'birds') {
        camera.position.set(0.02, 0.62, 0.55)
        controls.target.set(0.06, 0.52, -0.05)
      } else if (viewParam === 'stream') {
        camera.position.set(0.117, 0.323, 0.248)
        controls.target.set(0.008, 0.178, 0.026)
      } else if (viewParam === 'clouds') {
        camera.position.set(0.0, 0.90, 1.25)
        controls.target.set(0.0, 0.90, 0.0)
      } else if (viewParam === 'cabin') {
        // 严格精确对齐参考图 media_1794984441540_d85b9858.jpg 经典俯瞰构图：左上小木屋、中路小径与林荫树、右侧奔流小溪、左下清澈湖泊
        camera.position.set(-0.02, 0.54, 0.46)
        controls.target.set(-0.16, 0.16, 0.18)
      } else if (viewParam === 'cabin-close') {
        // 小木屋精致特写：白框十字格窗、黑色木百叶窗板、原木榫卯、石烟囱与炊烟、雨水桶
        camera.position.set(-0.245, 0.300, 0.396)
        controls.target.set(-0.38, 0.214, 0.18)
      } else if (viewParam === 'lake') {
        // 湖泊生态俯瞰：清澈翡翠碧波、手作木舟、游鱼群、睡莲与木码头
        camera.position.set(0.241, 0.463, 0.568)
        controls.target.set(0.24, 0.145, 0.38)
      } else if (viewParam === 'shoal') {
        camera.position.set(0.265,0.382,0.471)
        controls.target.set(0.265,0.126,0.393)
      } else if (viewParam === 'boat') {
        // 滩头系缆木舟特写
        camera.position.set(0.178, 0.255, 0.519)
        controls.target.set(0.151, 0.149, 0.368)
      } else {
        camera.position.copy(HOME_POSITION)
        controls.target.copy(HOME_TARGET)
      }
      controls.update()
      controls.enableDamping = damping
    }
    let currentView
    function fitView() {
      const ratio = Math.max(1,container.clientWidth) / Math.max(1, container.clientHeight)
      if(!asset)camera.aspect=ratio
      camera.zoom = currentView ? Math.min(1,ratio*1.28) : Math.min(.97,ratio*.735)
      if(maritime&&(!currentView||currentView==='top'))camera.zoom=Math.min(.959,ratio*.78)
      if(coast&&currentView==='drive')camera.zoom=Math.min(.7,ratio*1.14)
      camera.updateProjectionMatrix()
    }
    const resize = new ResizeObserver(fitView)
    resize.observe(container)
    controls.minDistance = maritime ? .06 : .175
    resetCamera(viewParam)
    controls.enableDamping = true
    controls.dampingFactor = 0.075
    controls.rotateSpeed = 0.42
    controls.zoomSpeed = 0.55
    controls.enablePan = true
    controls.maxDistance = 3.6
    controls.minPolarAngle = 0.02
    controls.maxPolarAngle = maritime ? 1.42 : 1.44
    controls.update()

    // Prevent camera from clipping through mountains, ground, cabin, lake cutaway walls, or underwater.
    function clampCamera() {
      if (maritime) {
        controls.target.x = THREE.MathUtils.clamp(controls.target.x, -1.6, 1.5)
        controls.target.z = THREE.MathUtils.clamp(controls.target.z, -1.6, 1.2)
        controls.target.y = THREE.MathUtils.clamp(controls.target.y, 0.12, 0.88)
        let surf = 0.148
        for (const [ox, oz] of [[0,0], [0.05,0], [-0.05,0], [0,0.05], [0,-0.05]]) {
          surf = Math.max(surf, Math.abs(catchment.hit(camera.position.x + ox, camera.position.z + oz)))
        }
        camera.position.y = Math.max(camera.position.y, surf + 0.055, 0.19)
        return
      }
      controls.target.x = THREE.MathUtils.clamp(controls.target.x, -0.78, 0.78)
      controls.target.z = THREE.MathUtils.clamp(controls.target.z, -0.50, 0.50)
      controls.target.y = THREE.MathUtils.clamp(controls.target.y, 0.115, 0.62)

      camera.position.y = Math.max(camera.position.y, 0.055)
      const HX = 0.84, HZ = 0.56, PAD = 0.055
      const cx = camera.position.x, cz = camera.position.z
      if (Math.abs(cx) < HX + PAD && Math.abs(cz) < HZ + PAD) {
        let surfY = LAKE.level
        for (const [ox, oz] of [[0,0], [0.042,0], [-0.042,0], [0,0.042], [0,-0.042]]) {
          const sx = THREE.MathUtils.clamp(cx + ox, -HX, HX)
          const sz = THREE.MathUtils.clamp(cz + oz, -HZ, HZ)
          surfY = Math.max(surfY, heightAt(sx, sz))
        }
        if (Math.hypot(cx + 0.38, cz - 0.18) < 0.11) {
          surfY = Math.max(surfY, heightAt(-0.38, 0.18) + 0.105)
        }
        const minY = surfY + 0.052
        if (camera.position.y < minY) {
          const dxWall = (HX + PAD) - Math.abs(cx)
          const dzWall = (HZ + PAD) - Math.abs(cz)
          if (camera.position.y < surfY - 0.02 && Math.min(dxWall, dzWall) < 0.075) {
            if (dxWall < dzWall) camera.position.x = Math.sign(cx || 1) * (HX + PAD)
            else camera.position.z = Math.sign(cz || 1) * (HZ + PAD)
          } else {
            camera.position.y = minY
          }
        }
      }
    }

    let wasDriving = false
    canvas.addEventListener('pointerdown', () => { wasDriving = currentView === 'drive' }, { signal, capture: true })
    function stopDrive(){
      if(currentView==='drive'){
        currentView='free'
        hud.setDrive(false)
      }
    }
    controls.addEventListener('start',stopDrive)
    const interactions = createToolInteractions({
      canvas, camera, controls, signal, terrain: landscape.mesh, water, clouds, mist, climate, windUniforms,
      vehicle: landscape.vehicle,
      onVehicleClick: coast ? () => resetCamera(wasDriving ? null : 'drive') : null,
    })
    const hud = createHUD({
      driving:currentView==='drive',
      container, signal, settings, apply, climate, world,
      onWorld:onWorld ? next=>onWorld(next,{...settings}):null,
      views:faroe?Object.entries(faroeViews).map(([id,[label]])=>[id,label])
        :coast?Object.entries(coastViews).filter(([id])=>id!=='drive').map(([id,[label]])=>[id,label])
        :undefined,
      onTool: interactions.setTool, onReset: resetCamera, onTime: applyDaylight,
    })
    const savedSun=new THREE.Vector3(Infinity,0,0)
    let lastShadow=-Infinity,lastSnow=-1,lastSeason
    function refreshShadows(){
      // The directional shadow map is independent of the orbit camera.
      // Refresh during solar motion, accumulation and changes to the season.
      if(lastSeason!==settings.season || Math.abs(lastSnow-sky.depth)>.065 ||
         savedSun.distanceToSquared(sun.position)>.0004 ||
         (elapsed-lastShadow>.5 && savedSun.distanceToSquared(sun.position)>1e-9)){
        savedSun.copy(sun.position)
        lastShadow=elapsed
        lastSeason=settings.season
        lastSnow=sky.depth
        sun.shadow.needsUpdate=true
      }
    }
    let elapsed = 0
    return {
      update(dt,cloudSteps=16) {
        clouds.setSteps(cloudSteps)
        elapsed += dt
        interactions.update(dt)
        if(coast&&currentView==='drive')landscape.follow(camera,controls.target)
        controls.update()
        clampCamera()
        vegetation.updateDetail?.(camera)
        const wind = climate.wind + climate.gust
        windUniforms.time.value = elapsed
        windUniforms.wind.value = wind
        clouds.update(elapsed, dt, wind, climate.cover, camera, sun)
        updateWeather(Math.min(.1,dt))
        refreshShadows()
        rain.update(elapsed,dt,wind,sky.fall)
        snow.update(elapsed,dt,wind,sky.snow)
        window.__TERRARIUM_WEATHER__ = {
          ...clouds.getState(),
          raining: rain.points.visible, snowDepth:sky.depth, wetness:sky.wet, lakeHits:water.group.userData.rainImpacts||0,
        }
        birds.update(elapsed)
        cabin.updateSmoke?.(elapsed + 2.5)
        water.update(elapsed,wind,sky.fall)
        if(faroe && (settings.weather==='cloudy'||settings.weather==='rain') && elapsed-lastFaroeMist>22){
          mist.addMist(-.24,-.48,.48)
          mist.addMist(.14,-.34,.42)
          lastFaroeMist=elapsed
        }
        mist.update(elapsed, wind)
        hud.update(dt)
      },
      dispose() {
        resize.disconnect()
        controls.dispose()
        hud.dispose()
      },
    }
  }

  return {
    scene, camera, play,
    dispose() {
      off?.()
      clouds.dispose()
      vegetation.dispose?.()
      water.dispose?.()
      const resources = new Set(Object.values(mats).filter(m=>m?.isMaterial))
      scene.traverse((object) => {
        if (object.geometry) resources.add(object.geometry)
        for (const m of [object.material].flat()) if (m) resources.add(m)
      })
      for(const mat of resources)if(mat.isMaterial){
        for(const prop of Object.values(mat))if(prop?.isTexture)resources.add(prop)
      }
      for (const r of resources) r.dispose()
      scene.environment?.dispose()
      scene.background?.dispose()
    },
  }
}
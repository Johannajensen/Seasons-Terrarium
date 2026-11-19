// 氛围：玻璃顶下的三朵浮云（棉花糖蓬松体积感、支持揪角拖拽形变与天气互动）、太阳镜头光晕、降雨粒子与落水涟漪、降雪粒子。
import * as THREE from 'three'
import { rng } from './kit/textures.js'
import { heightAt, LAKE, RIVER_CURVE } from './terrain.js'

const CLOUD_VERT = /* glsl */`
  varying vec3 vLocal;
  #include <common>
  #include <logdepthbuf_pars_vertex>
  void main() {
    vLocal = position;
    vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * mvPosition;
    #include <logdepthbuf_vertex>
  }
`

const CLOUD_BOX_SIZE = new THREE.Vector3(1.3, 0.72, 1.05)

const CLOUD_FRAG = /* glsl */`
  uniform vec3 uCameraLocal;
  uniform vec3 uSunDirLocal;
  uniform vec3 uLitColor;
  uniform vec3 uShadowColor;
  uniform vec3 uRimColor;
  uniform float uCoverage;
  uniform float uDensity;
  uniform float uCloudType;
  uniform float uTime;
  uniform float uSeed;
  uniform float uLightning;
  uniform vec3 uPinchCenter;
  uniform vec3 uPinchPull;
  uniform float uPinchWeight;
  varying vec3 vLocal;
  #include <common>
  #include <logdepthbuf_pars_fragment>

  float hash13(vec3 p) {
    p = fract(p * 0.1031);
    p += dot(p, p.zyx + 31.32);
    return fract((p.x + p.y) * p.z);
  }

  float noise3(vec3 p) {
    vec3 i = floor(p);
    vec3 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(mix(hash13(i + vec3(0,0,0)), hash13(i + vec3(1,0,0)), f.x),
          mix(hash13(i + vec3(0,1,0)), hash13(i + vec3(1,1,0)), f.x), f.y),
      mix(mix(hash13(i + vec3(0,0,1)), hash13(i + vec3(1,0,1)), f.x),
          mix(hash13(i + vec3(0,1,1)), hash13(i + vec3(1,1,1)), f.x), f.y), f.z
    );
  }

  float smax(float a, float b, float k) {
    float h = max(k - abs(a - b), 0.0) / k;
    return max(a, b) + h * h * k * 0.25;
  }

  float puff(vec3 p, vec3 center, vec3 radius) {
    vec3 diff = (p - center) / radius;
    return 1.0 - length(diff);
  }

  // 核心云密度评估函数（Nubis 气象架构：高耸穹顶多裂片棉花糖宏观轮廓 + 3D Worley 翻滚棉团 + Nubis 动态侵蚀 + 雨幡垂缕）
  float evalDensity(vec3 p) {
    // 1. 揪角/拖拽弹性形变 (Corner Pinch & Elastic Pull)
    if (uPinchWeight > 0.001) {
      float dist = length((p - uPinchCenter) * vec3(1.0, 1.6, 1.0));
      float falloff = exp(-dist * dist * 36.0) * uPinchWeight;
      p -= uPinchPull * falloff;
    }

    // 2. 有机多裂片棉团宏观包络。参考 three-volumetric-clouds 的 Envelope Model，
    // 包络本身也缓慢呼吸、翻滚，避免只有云团位置变化而内部像静止贴图。
    float s = uSeed * 0.15;
    float evolution = uTime * 0.32;
    vec3 off1 = vec3(
      sin(s * 3.1 + evolution) * 0.072,
      cos(s * 2.3 + evolution * 0.73) * 0.038,
      cos(s * 3.7 - evolution * 0.81) * 0.062
    );
    vec3 off2 = vec3(
      cos(s * 4.1 - evolution * 0.67) * 0.065,
      sin(s * 3.3 + evolution * 0.91) * 0.034,
      sin(s * 2.7 + evolution * 0.58) * 0.060
    );
    float breath = 1.0 + sin(evolution * 0.82 + uSeed) * 0.055;

    // 中心主云体（饱满圆润）
    float d = puff(p, vec3(0.0, -0.02, 0.0), vec3(0.36, 0.32, 0.34) * breath);
    // 顶部凸起棉朵穹顶（形成天鹅绒花椰菜对流起伏，绝非平平铁饼）
    d = smax(d, puff(p, vec3(-0.14, 0.08, -0.07) + off1, vec3(0.24, 0.26, 0.23) / breath), 0.16);
    d = smax(d, puff(p, vec3(0.13, 0.07, 0.08) - off1, vec3(0.23, 0.25, 0.23) * breath), 0.15);
    d = smax(d, puff(p, vec3(-0.08, 0.05, 0.13) + off2, vec3(0.22, 0.24, 0.22) / breath), 0.14);
    d = smax(d, puff(p, vec3(0.11, 0.09, -0.10) - off2, vec3(0.22, 0.25, 0.22) * breath), 0.15);
    // 侧翼柔和羽化棉团
    d = smax(d, puff(p, vec3(-0.22, -0.06, 0.04) + off2 * 0.35, vec3(0.20, 0.20, 0.21)), 0.14);
    d = smax(d, puff(p, vec3(0.22, -0.05, -0.03) - off1 * 0.35, vec3(0.20, 0.20, 0.20)), 0.14);

    float macroProfile = smoothstep(-0.02, 0.38, d);
    if (macroProfile <= 0.001) return 0.0;

    // 3. 垂直高度包络线 (Nubis Height Profile)
    // 云底 (Base): 平坦凝结界面；云顶 (Top): 自然起伏渐隐
    float baseFade = smoothstep(-0.42, -0.16, p.y);
    float topFade = 1.0 - smoothstep(0.12 - uCloudType * 0.10, 0.48, p.y);
    float verticalEnvelope = baseFade * topFade;

    // 4. 持续平移的三维噪声让棉团内部翻滚；参考项目同样随时间偏移 3D 噪声采样坐标。
    vec3 billowPos = p * vec3(4.5, 5.5, 4.5)
      + vec3(uSeed * 2.5 + uTime * 0.085, uTime * 0.032, uSeed * 1.8 - uTime * 0.058);
    float b1 = 1.0 - abs(noise3(billowPos) * 2.0 - 1.0);
    float b2 = 1.0 - abs(noise3(billowPos * 2.2 + vec3(1.7, 3.4, 2.3)) * 2.0 - 1.0);
    float billows = b1 * 0.65 + b2 * 0.35;

    // 5. 微细棉絮丝缕与边缘卷须也参与运动，而不是固定在云体上。
    vec3 fiberFlow = vec3(uTime * 0.045, -uTime * 0.026, uTime * 0.018);
    float fibers = noise3(p * vec3(14.0, 18.0, 14.0) + vec3(uSeed, 0.0, uSeed) + fiberFlow) * 0.60
                 + noise3(p * vec3(28.0, 36.0, 28.0) - vec3(0.0, uSeed, 0.0) - fiberFlow * 1.7) * 0.40;

    // 6. 降雨模式专属：云底垂缕雨幡 (Virga / Rain Curtain - 绝非单纯染黑！)
    float isRain = step(1.30, uCoverage);
    if (isRain > 0.5) {
      float virgaZone = (1.0 - smoothstep(-0.44, -0.12, p.y)) * smoothstep(-0.50, -0.32, p.y);
      float virgaNoise = noise3(vec3(p.x * 10.0, p.y * 3.2 - uTime * 0.30, p.z * 10.0));
      verticalEnvelope += virgaZone * virgaNoise * 0.55;
    }

    // 7. Nubis 宏观包络场与微观噪声侵蚀 (Dimensional Profile & Noise Composite)
    float dimensionalProfile = macroProfile * verticalEnvelope;
    float noiseComposite = billows * 0.62 + fibers * 0.38;
    
    // Nubis 动态阈值重映射 (Remap Erosion)：让低密度边缘呈现羽化棉丝，中心形成饱满棉糖云体
    float threshold = 1.0 - dimensionalProfile * uCoverage;
    float density = clamp((noiseComposite - threshold) / max(0.001, 1.0 - threshold), 0.0, 1.0);
    
    return density * uDensity;
  }

  // 快速法线评估（差分梯度）
  vec3 evalNormal(vec3 p, float d0) {
    vec2 eps = vec2(0.032, 0.0);
    float dx = evalDensity(p + eps.xyy) - d0;
    float dy = evalDensity(p + eps.yxy) - d0;
    float dz = evalDensity(p + eps.yyx) - d0;
    vec3 grad = vec3(dx, dy, dz);
    return length(grad) > 0.001 ? -normalize(grad) : vec3(0.0, 1.0, 0.0);
  }

  void main() {
    const vec3 BOX_SIZE = vec3(1.3, 0.72, 1.05);
    const vec3 BOX_MIN = -BOX_SIZE * 0.5;
    const vec3 BOX_MAX = BOX_SIZE * 0.5;
    vec3 ro = uCameraLocal;
    vec3 rd = normalize(vLocal - ro);
    vec3 safeRd = mix(rd, vec3(1e-5), vec3(lessThan(abs(rd), vec3(1e-5))));
    vec3 invDir = 1.0 / safeRd;
    vec3 a = (BOX_MIN - ro) * invDir;
    vec3 b = (BOX_MAX - ro) * invDir;
    vec3 lo = min(a, b), hi = max(a, b);
    float nearT = max(max(max(lo.x, lo.y), lo.z), 0.0);
    float farT = min(min(hi.x, hi.y), hi.z);
    if (farT <= nearT) discard;

    float stepLen = (farT - nearT) / 40.0;
    // 随机抖动初始采样步长，彻底杜绝切片伪影（Ray Jittering / Dithering）
    float dither = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453);
    float t = nearT + stepLen * dither;
    vec3 accum = vec3(0.0);
    float alpha = 0.0;
    vec3 sunDir = normalize(uSunDirLocal);
    float cosTheta = dot(rd, sunDir);
    float forwardScatter = pow(max(0.0, cosTheta), 3.6) * 1.6;
    float backScatter = pow(max(0.0, -cosTheta), 2.2) * 0.35;

    for (int i = 0; i < 40; i++) {
      vec3 local = ro + rd * t;
      vec3 p = local / BOX_SIZE; // 严格映射到 [-0.5, 0.5]

      float density = evalDensity(p);
      if (density > 0.003) {
        vec3 lobeNormal = evalNormal(p, density);

        // 1. 次级光照步进：沿太阳光照方向求衰减（Light Marching）
        float s1 = evalDensity(p + sunDir * 0.06);
        float s2 = evalDensity(p + sunDir * 0.14);
        float shadowOpticalDepth = s1 * 1.6 + s2 * 1.2;
        float lightTransmittance = exp(-shadowOpticalDepth * 2.6);

        // 2. 迎光面花椰菜包裹光照 (Lobe Wrap)
        float NdotL = dot(lobeNormal, sunDir);
        float lobeWrap = clamp(NdotL * 0.44 + 0.56, 0.0, 1.0);

        // 3. 糖粉与多重散射效应 (Beer-Powder Effect，外层羽绒轻盈透亮)
        float powder = 1.0 - exp(-density * 3.2);
        float litFactor = lightTransmittance * lobeWrap * (0.35 + powder * 0.65);

        // 4. 天空天光与地面反射腔体遮蔽 (Ambient Cavity Occlusion)
        float cavity = clamp(0.38 + lobeNormal.y * 0.28 + (p.y + 0.25) * 0.36 - density * 0.10, 0.26, 1.0);

        // 5. 真实棉花糖云朵物理着色
        vec3 shade = mix(uShadowColor * cavity, uLitColor, litFactor);
        shade += uRimColor * (forwardScatter * 0.50 + backScatter * 0.20) * (1.0 - powder * 0.50);

        // 雷雨闪电内体积发光（多重内散射扩散）
        if (uLightning > 0.01) {
          float flashDist = length(p * vec3(1.0, 1.8, 1.0));
          float flash = (1.0 - smoothstep(0.0, 0.50, flashDist)) * uLightning;
          shade += vec3(0.72, 0.88, 1.0) * flash * 4.5;
        }

        float sampleAlpha = (1.0 - exp(-density * stepLen * 34.0)) * (0.42 + powder * 0.58);
        accum += shade * sampleAlpha * (1.0 - alpha);
        alpha += sampleAlpha * (1.0 - alpha);
        if (alpha > 0.96) break;
      }
      t += stepLen;
    }
    if (alpha < 0.008) discard;
    gl_FragColor = vec4(accum / max(alpha, 0.001), alpha * 0.95);
    #include <logdepthbuf_fragment>
    #include <colorspace_fragment>
  }
`

export function createClouds(mats) {
  const group = new THREE.Group()
  group.name = '漂浮云朵'
  const rand = rng(99)
  const clouds = []
  const cloudGeo = new THREE.BoxGeometry(1.3, 0.72, 1.05)
  const defaultSunPosition = new THREE.Vector3(-1.6, 2.3, 1.6)
  const sunDirection = new THREE.Vector3()
  const RAIN_TRANSITION_SECONDS = 3.2
  const RAIN_READY_AT = 0.985
  let now = 0
  let currentWind = 0
  let currentWeather = 'clear'
  let lightningTimer = 0
  let lightningFlash = 0
  let storm = 0
  let rainReady = false

  const palettes = {
    clear: { lit: '#FFFDF7', shadow: '#7E96B0', rim: '#FFF5DF', coverage: 0.96, density: 0.95, type: 0.0 },
    cloudy: { lit: '#EFF4FA', shadow: '#6C7D92', rim: '#E2ECF7', coverage: 1.25, density: 1.15, type: 0.45 },
    rain: { lit: '#44566A', shadow: '#172230', rim: '#60788F', coverage: 1.65, density: 1.45, type: 0.85 },
    snow: { lit: '#F8FBFE', shadow: '#8697AA', rim: '#FFFFFF', coverage: 1.12, density: 1.05, type: 0.25 },
    wind: { lit: '#FAFCFF', shadow: '#8294A6', rim: '#F0F6FF', coverage: 0.88, density: 0.85, type: 0.10 },
  }
  let targetPalette = palettes.clear

  // 云团包围盒也必须留在缸内：X 边缘 ±0.86，Z 边缘 ±0.58。
  const rainLayout = [
    { x: -0.48, z: -0.20 }, { x: 0.0, z: -0.20 }, { x: 0.48, z: -0.20 },
    { x: -0.48, z: 0.20 }, { x: 0.0, z: 0.20 }, { x: 0.48, z: 0.20 },
  ]
  const rainScale = { sx: 0.56, sy: 0.50, sz: 0.70 }

  function makeCloud(d, added = false) {
    const slot = clouds.length
    const material = new THREE.ShaderMaterial({
      name: `云 · 动态体积 ${slot + 1}`,
      uniforms: {
        uCameraLocal: { value: new THREE.Vector3() },
        uSunDirLocal: { value: new THREE.Vector3(-0.6, 0.8, 0.5).normalize() },
        uLitColor: { value: new THREE.Color(palettes.clear.lit) },
        uShadowColor: { value: new THREE.Color(palettes.clear.shadow) },
        uRimColor: { value: new THREE.Color(palettes.clear.rim) },
        uCoverage: { value: palettes.clear.coverage },
        uDensity: { value: palettes.clear.density },
        uCloudType: { value: palettes.clear.type },
        uTime: { value: now },
        uSeed: { value: d.seed !== undefined ? d.seed : rand() * 17 },
        uLightning: { value: 0 },
        uPinchCenter: { value: new THREE.Vector3() },
        uPinchPull: { value: new THREE.Vector3() },
        uPinchWeight: { value: 0 },
      },
      vertexShader: CLOUD_VERT, fragmentShader: CLOUD_FRAG,
      transparent: true, depthWrite: false, side: THREE.DoubleSide,
    })
    const mesh = new THREE.Mesh(cloudGeo, material)
    mesh.name = `柔软片状云 ${slot + 1}`
    mesh.frustumCulled = false
    mesh.scale.set(d.sx, d.sy, d.sz)
    mesh.position.set(d.x, d.y, d.z)
    mesh.renderOrder = 5
    mesh.onBeforeRender = (_renderer, _scene, camera) => {
      material.uniforms.uCameraLocal.value.copy(camera.position)
      mesh.worldToLocal(material.uniforms.uCameraLocal.value)
    }
    group.add(mesh)
    const cloudItem = {
      mesh, base: { ...d }, speed: 0.026 + rand() * 0.012,
      phase: rand() * Math.PI * 2, born: now, added,
      presence: added || slot < 3 ? 1 : 0,
      isDragging: false,
      recoilActive: false,
      recoilStart: 0,
      recoilPull: new THREE.Vector3(),
      pinchLocal: new THREE.Vector3(),
      pinchWorld: new THREE.Vector3(),
      startMeshPos: new THREE.Vector3(),
    }
    mesh.visible = cloudItem.presence > 0
    mesh.userData.cloudItem = cloudItem
    clouds.push(cloudItem)
    return mesh
  }

  // 每片云都有独立包络、种子和漂移速度；雨天才会连成完整云幕。
  const defs = [
    { x: -0.48, y: 0.84, z: -0.25, sx: 0.44, sy: 0.42, sz: 0.44, bobSpeed: 0.48, bobAmp: 0.012, seed: 2.3 },
    { x: 0.02, y: 0.88, z: -0.18, sx: 0.42, sy: 0.40, sz: 0.42, bobSpeed: 0.44, bobAmp: 0.010, seed: 5.8 },
    { x: 0.47, y: 0.82, z: 0.22, sx: 0.45, sy: 0.42, sz: 0.46, bobSpeed: 0.52, bobAmp: 0.011, seed: 8.4 },
    { x: -0.43, y: 0.84, z: 0.24, sx: 0.43, sy: 0.41, sz: 0.44, bobSpeed: 0.46, bobAmp: 0.010, seed: 11.2 },
    { x: 0.02, y: 0.88, z: 0.26, sx: 0.46, sy: 0.43, sz: 0.46, bobSpeed: 0.50, bobAmp: 0.009, seed: 14.6 },
    { x: 0.48, y: 0.86, z: -0.26, sx: 0.43, sy: 0.41, sz: 0.44, bobSpeed: 0.47, bobAmp: 0.010, seed: 17.9 },
  ]
  defs.forEach((d) => makeCloud(d))

  function addCloud(x, z) {
    const added = clouds.filter((c) => c.added)
    if (added.length >= 6) {
      const oldest = added[0]
      group.remove(oldest.mesh)
      oldest.mesh.material.dispose()
      clouds.splice(clouds.indexOf(oldest), 1)
    }
    const mesh = makeCloud({
      x: THREE.MathUtils.clamp(x, -0.65, 0.65), y: 0.84 + rand() * 0.05,
      z: THREE.MathUtils.clamp(z, -0.42, 0.42),
      sx: 0.40 + rand() * 0.06, sy: 0.38 + rand() * 0.05, sz: 0.40 + rand() * 0.06,
      bobSpeed: 0.48, bobAmp: 0.010, seed: rand() * 15,
    }, true)
    mesh.scale.multiplyScalar(0.01)
    group.userData.addedCount = (group.userData.addedCount || 0) + 1
    return mesh
  }

  function getCloudMeshes() {
    return clouds.filter((c) => c.mesh.visible && c.presence > 0.1).map((c) => c.mesh)
  }

  function findCloudByMesh(mesh) {
    return clouds.find((c) => c.mesh === mesh)
  }

  // 揪角拖拽交互 API：保留直接跟手与松手后的弹性回弹。
  function startPinch(cloud, localPoint, worldPoint) {
    cloud.isDragging = true
    cloud.recoilActive = false
    cloud.pinchLocal.copy(localPoint)
    cloud.pinchWorld.copy(worldPoint)
    cloud.startMeshPos.copy(cloud.mesh.position)
    cloud.mesh.material.uniforms.uPinchCenter.value.copy(localPoint)
    cloud.mesh.material.uniforms.uPinchPull.value.set(0, 0, 0)
    cloud.mesh.material.uniforms.uPinchWeight.value = 1.0
  }

  function dragPinch(cloud, currentWorldPoint, camera) {
    if (!cloud.isDragging) return
    const delta = currentWorldPoint.clone().sub(cloud.pinchWorld)
    const nextPos = cloud.startMeshPos.clone().add(delta)
    const halfX = cloud.mesh.scale.x * 1.3 * 0.5 + 0.012
    const halfY = cloud.mesh.scale.y * 0.72 * 0.5 + 0.012
    const halfZ = cloud.mesh.scale.z * 1.05 * 0.5 + 0.012
    const maxX = Math.max(0, 0.86 - halfX)
    const maxZ = Math.max(0, 0.58 - halfZ)
    cloud.mesh.position.x = THREE.MathUtils.clamp(nextPos.x, -maxX, maxX)
    cloud.mesh.position.y = THREE.MathUtils.clamp(nextPos.y, 0.58 + halfY, 1.08 - halfY)
    cloud.mesh.position.z = THREE.MathUtils.clamp(nextPos.z, -maxZ, maxZ)

    const pullDir = delta.length() > 0.0001 ? delta.clone().normalize() : new THREE.Vector3()
    const pullMag = Math.min(0.045, delta.length() * 0.18)
    const localPull = pullDir.multiplyScalar(pullMag).divide(cloud.mesh.scale)
    localPull.x /= 1.3
    localPull.y /= 0.72
    localPull.z /= 1.05
    localPull.clampLength(0.0, 0.038)
    cloud.mesh.material.uniforms.uPinchPull.value.copy(localPull)
    cloud.mesh.material.uniforms.uPinchWeight.value = THREE.MathUtils.clamp(delta.length() / 0.025, 0.3, 1.0)

    cloud.mesh.updateMatrixWorld(true)
    if (camera) {
      cloud.mesh.material.uniforms.uCameraLocal.value.copy(camera.position)
      cloud.mesh.worldToLocal(cloud.mesh.material.uniforms.uCameraLocal.value)
    }
  }

  function releasePinch(cloud) {
    if (!cloud.isDragging) return
    cloud.isDragging = false
    cloud.recoilActive = true
    cloud.recoilStart = now
    cloud.recoilPull.copy(cloud.mesh.material.uniforms.uPinchPull.value)

    // 精确同步 base 锚点，确保松手瞬间 drift 轨迹完全连续，0 突变、0 跳跃
    if (cloud.added) {
      const age = Math.max(0, now - cloud.born)
      cloud.base.x = cloud.mesh.position.x - Math.sin(age * cloud.speed * 2.5 * (1 + currentWind) + cloud.phase) * 0.25
      cloud.base.y = cloud.mesh.position.y - Math.sin(now * 0.7 + cloud.phase) * 0.012
      cloud.base.z = cloud.mesh.position.z - Math.cos(age * 0.24 + cloud.phase) * 0.05
    } else {
      const offsetX = Math.sin(now * cloud.speed * 2.4 * (1 + currentWind * 0.8) + cloud.phase) * 0.22
      const offsetY = Math.sin(now * cloud.base.bobSpeed + cloud.phase) * cloud.base.bobAmp
      const offsetZ = Math.cos(now * 0.22 + cloud.phase) * 0.06
      cloud.base.x = cloud.mesh.position.x - offsetX
      cloud.base.y = cloud.mesh.position.y - offsetY
      cloud.base.z = cloud.mesh.position.z - offsetZ
    }
  }

  function setWeather(weather, _season, instant = false) {
    currentWeather = weather
    targetPalette = palettes[weather] || palettes.clear
    if (weather !== 'rain') {
      rainReady = false
      if (instant) storm = 0
    } else if (instant) {
      storm = 1
      rainReady = true
    }
  }

  function update(t, dt, wind, cover, camera, sun) {
    now = t
    currentWind = wind
    const step = Math.min(0.1, Math.max(0, dt || 0.016))
    const blend = 1 - Math.exp(-step * 2.4)
    const targetStorm = currentWeather === 'rain' ? 1 : 0
    const stormDelta = targetStorm - storm
    storm += Math.sign(stormDelta) * Math.min(Math.abs(stormDelta), step / RAIN_TRANSITION_SECONDS)
    const gathering = THREE.MathUtils.smoothstep(storm, 0, 1)
    rainReady = currentWeather === 'rain' && storm >= RAIN_READY_AT
    group.userData.rainCoverage = gathering
    group.userData.rainReady = rainReady

    // 闪电也必须等到云层铺满以后，不在聚拢阶段提前出现。
    if (rainReady) {
      lightningTimer += step
      if (lightningTimer > 3.2 + Math.sin(t * 1.5) * 1.8) {
        lightningTimer = 0
        lightningFlash = 1.0
      }
    } else {
      lightningFlash = 0
    }
    if (lightningFlash > 0.01) lightningFlash = Math.max(0, lightningFlash - step * 6.5)

    const sunPos = sun ? sun.position : defaultSunPosition
    const weatherVisibleCount = currentWeather === 'clear' || currentWeather === 'wind' ? 3
      : currentWeather === 'snow' ? 4
      : currentWeather === 'cloudy' ? 5
      : 6

    clouds.forEach((c, i) => {
      const u = c.mesh.material.uniforms
      const shouldShow = c.added || i < weatherVisibleCount
      c.presence = THREE.MathUtils.damp(c.presence, shouldShow ? 1 : 0, 4.2, step)
      if (Math.abs(c.presence - (shouldShow ? 1 : 0)) < 0.002) c.presence = shouldShow ? 1 : 0
      c.mesh.visible = c.presence > 0.008

      u.uLitColor.value.lerp(new THREE.Color(targetPalette.lit), blend)
      u.uShadowColor.value.lerp(new THREE.Color(targetPalette.shadow), blend)
      u.uRimColor.value.lerp(new THREE.Color(targetPalette.rim), blend)
      u.uCoverage.value = THREE.MathUtils.lerp(u.uCoverage.value, targetPalette.coverage, blend)
      u.uDensity.value = THREE.MathUtils.lerp(u.uDensity.value, targetPalette.density * c.presence, blend)
      u.uCloudType.value = THREE.MathUtils.lerp(u.uCloudType.value, targetPalette.type, blend)

      // 先更新尺寸，再用实际云团半宽限制中心点，确保边缘也不会穿出玻璃。
      const presenceScale = 0.35 + c.presence * 0.65
      const targetSx = c.added ? c.base.sx : THREE.MathUtils.lerp(c.base.sx, rainScale.sx, gathering)
      const targetSy = c.added ? c.base.sy : THREE.MathUtils.lerp(c.base.sy, rainScale.sy, gathering)
      const targetSz = c.added ? c.base.sz : THREE.MathUtils.lerp(c.base.sz, rainScale.sz, gathering)
      c.mesh.scale.x = THREE.MathUtils.damp(c.mesh.scale.x, targetSx * presenceScale, 5.0, step)
      c.mesh.scale.y = THREE.MathUtils.damp(c.mesh.scale.y, targetSy * presenceScale, 5.0, step)
      c.mesh.scale.z = THREE.MathUtils.damp(c.mesh.scale.z, targetSz * presenceScale, 5.0, step)

      if (c.isDragging) {
        // 拖拽期间位置交给指针，末尾仍会执行缸内边界约束。
      } else {
        // 连续正弦物理漂移（回弹期间与常规漂移无缝衔接，无停顿、无瞬移）
        if (c.added) {
          const age = Math.max(0, t - c.born)
          c.mesh.position.x = c.base.x + Math.sin(age * c.speed * 2.5 * (1 + wind) + c.phase) * 0.25
          c.mesh.position.y = c.base.y + Math.sin(t * 0.7 + c.phase) * 0.012
          c.mesh.position.z = c.base.z + Math.cos(age * 0.24 + c.phase) * 0.05
        } else {
          const driftX = c.base.x + Math.sin(t * c.speed * 2.4 * (1 + wind * 0.8) + c.phase) * 0.22
          const driftY = c.base.y + Math.sin(t * c.base.bobSpeed + c.phase) * c.base.bobAmp
          const driftZ = c.base.z + Math.cos(t * 0.22 + c.phase) * 0.06
          const cell = rainLayout[i]
          c.mesh.position.x = THREE.MathUtils.lerp(driftX, cell.x, gathering)
          c.mesh.position.y = THREE.MathUtils.lerp(driftY, 0.87 + Math.sin(t * 0.35 + c.phase) * 0.006, gathering)
          c.mesh.position.z = THREE.MathUtils.lerp(driftZ, cell.z, gathering)
        }

        // 处理松手后的棉糖弹性回弹形变衰减
        if (c.recoilActive) {
          const age = Math.max(0, t - c.recoilStart)
          if (age < 0.65) {
            const wobble = Math.exp(-age * 6.5) * Math.cos(age * 22.0)
            if (Number.isFinite(wobble)) {
              u.uPinchPull.value.copy(c.recoilPull).multiplyScalar(wobble)
            } else {
              u.uPinchPull.value.set(0, 0, 0)
            }
            u.uPinchWeight.value = Math.max(0, 1.0 - age / 0.65)
          } else {
            c.recoilActive = false
            u.uPinchWeight.value = 0.0
            u.uPinchPull.value.set(0, 0, 0)
          }
        }
      }

      const halfX = c.mesh.scale.x * 1.3 * 0.5 + 0.012
      const halfY = c.mesh.scale.y * 0.72 * 0.5 + 0.012
      const halfZ = c.mesh.scale.z * 1.05 * 0.5 + 0.012
      const maxX = Math.max(0, 0.86 - halfX)
      const maxZ = Math.max(0, 0.58 - halfZ)
      c.mesh.position.x = THREE.MathUtils.clamp(c.mesh.position.x, -maxX, maxX)
      c.mesh.position.y = THREE.MathUtils.clamp(c.mesh.position.y, 0.58 + halfY, 1.08 - halfY)
      c.mesh.position.z = THREE.MathUtils.clamp(c.mesh.position.z, -maxZ, maxZ)

      u.uTime.value = t
      u.uLightning.value = lightningFlash
      if (camera) {
        c.mesh.updateWorldMatrix(true, false)
        u.uCameraLocal.value.copy(camera.position)
        c.mesh.worldToLocal(u.uCameraLocal.value)
        sunDirection.subVectors(sunPos, c.mesh.position).normalize()
        u.uSunDirLocal.value.copy(sunDirection)
      }
    })
    group.userData.visibleClouds = clouds.filter((c) => c.mesh.visible).length
  }

  function getState() {
    return {
      weather: currentWeather,
      rainCoverage: group.userData.rainCoverage || 0,
      rainReady,
      visibleClouds: group.userData.visibleClouds || 0,
    }
  }

  setWeather('clear', 'spring')
  update(0, 0.016, 0, 0)
  return {
    group, update, addCloud, getCloudMeshes, findCloudByMesh,
    startPinch, dragPinch, releasePinch, setWeather, getState,
    isRainReady: () => rainReady,
  }
}

// 太阳镜头光晕
export function createSunFlare() {
  const size = 512
  const canvas = typeof document !== 'undefined' ? document.createElement('canvas') : null
  let tex = null
  if (canvas) {
    canvas.width = size
    canvas.height = size
    const ctx = canvas.getContext('2d')
    const cx = size / 2, cy = size / 2

    // 1. 紧凑柔和暖金光晕（纯净聚拢，不冲淡背景与箱体）
    const g0 = ctx.createRadialGradient(cx, cy, 0, cx, cy, size * 0.32)
    g0.addColorStop(0, 'rgba(255, 252, 235, 0.95)')
    g0.addColorStop(0.12, 'rgba(255, 234, 180, 0.50)')
    g0.addColorStop(0.30, 'rgba(255, 198, 120, 0.12)')
    g0.addColorStop(0.60, 'rgba(255, 150, 70, 0.0)')
    g0.addColorStop(1, 'rgba(255, 130, 50, 0)')
    ctx.fillStyle = g0
    ctx.beginPath()
    ctx.arc(cx, cy, size * 0.32, 0, Math.PI * 2)
    ctx.fill()

    // 2. 水平变形光斑耀芒（Anamorphic Streak）
    const gh = ctx.createRadialGradient(cx, cy, 0, cx, cy, size * 0.45)
    gh.addColorStop(0, 'rgba(255, 255, 252, 1.0)')
    gh.addColorStop(0.15, 'rgba(255, 245, 215, 0.70)')
    gh.addColorStop(0.40, 'rgba(255, 210, 140, 0.20)')
    gh.addColorStop(1, 'rgba(255, 180, 90, 0)')

    // 强烈的水平横贯耀芒
    ctx.save()
    ctx.translate(cx, cy)
    ctx.scale(0.85, 0.040)
    ctx.fillStyle = gh
    ctx.beginPath()
    ctx.arc(0, 0, size * 0.45, 0, Math.PI * 2)
    ctx.fill()
    ctx.restore()
    ctx.restore()

    // 柔和十字与对角线衍射星芒 (如同单反镜头光圈叶片衍射光芒)
    const angles = [Math.PI / 2, Math.PI / 4, -Math.PI / 4]
    for (const a of angles) {
      ctx.save()
      ctx.translate(cx, cy)
      ctx.rotate(a)
      ctx.scale(0.72, 0.035)
      ctx.fillStyle = gh
      ctx.beginPath()
      ctx.arc(0, 0, size * 0.45, 0, Math.PI * 2)
      ctx.fill()
      ctx.restore()
    }

    // 3. 耀白发光太阳核心（明亮纯净）
    const gc = ctx.createRadialGradient(cx, cy, 0, cx, cy, size * 0.12)
    gc.addColorStop(0, 'rgba(255, 255, 255, 1.0)')
    gc.addColorStop(0.35, 'rgba(255, 255, 245, 0.98)')
    gc.addColorStop(0.65, 'rgba(255, 245, 210, 0.85)')
    gc.addColorStop(1, 'rgba(255, 230, 180, 0)')
    ctx.fillStyle = gc
    ctx.beginPath()
    ctx.arc(cx, cy, size * 0.12, 0, Math.PI * 2)
    ctx.fill()

    tex = new THREE.CanvasTexture(canvas)
    tex.colorSpace = THREE.SRGBColorSpace
  }

  const mat = new THREE.SpriteMaterial({
    map: tex,
    transparent: true,
    opacity: 0.85,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  })
  const sprite = new THREE.Sprite(mat)
  sprite.name = '太阳镜头光晕'
  sprite.scale.set(0.72, 0.72, 1)
  sprite.position.set(-1.18, 0.88, 0.12)
  sprite.renderOrder = 8

  function update(altitude) {
    mat.opacity = THREE.MathUtils.clamp(altitude * 1.0, 0, 1) * 0.85
    const s = 0.68 + altitude * 0.08
    sprite.scale.set(s, s, 1)
  }

  return { sprite, update }
}

const MIST_VERT = /* glsl */`
  varying vec2 vUv;
  #include <common>
  #include <logdepthbuf_pars_vertex>
  void main() {
    vUv = uv;
    vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * mvPosition;
    #include <logdepthbuf_vertex>
  }
`
const MIST_FRAG = /* glsl */`
  uniform float uTime;
  uniform float uOpacity;
  uniform float uSeed;
  varying vec2 vUv;
  #include <common>
  #include <logdepthbuf_pars_fragment>
  float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float noise(vec2 p) {
    vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x),
      mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
  }
  void main() {
    vec2 p = vUv - 0.5;
    float radial = smoothstep(0.52, 0.08, length(p * vec2(1.0, 1.45)));
    vec2 q = vUv * vec2(5.0, 3.0) + vec2(uTime * 0.055 + uSeed, uSeed * 2.0);
    float n = noise(q) * 0.65 + noise(q * 2.07) * 0.35;
    float alpha = radial * smoothstep(0.25, 0.72, n + radial * 0.32) * uOpacity;
    gl_FragColor = vec4(vec3(0.82, 0.88, 0.88), alpha);
    #include <logdepthbuf_fragment>
    #include <colorspace_fragment>
  }
`

export function createMist() {
  const group = new THREE.Group()
  group.name = '低空雾带'
  const patches = []
  let now = 0
  const geo = new THREE.PlaneGeometry(1, 1)
  geo.rotateX(-Math.PI / 2)

  function addMist(x, z, ground = 0.16) {
    let patch = patches.find((p) => !p.mesh.visible)
    if (!patch && patches.length >= 12) patch = patches[0]
    if (!patch) {
      const material = new THREE.ShaderMaterial({
        name: `雾带 · 软噪声 ${patches.length + 1}`,
        uniforms: { uTime: { value: 0 }, uOpacity: { value: 0 }, uSeed: { value: patches.length * 1.73 } },
        vertexShader: MIST_VERT, fragmentShader: MIST_FRAG,
        transparent: true, depthWrite: false, side: THREE.DoubleSide,
      })
      const mesh = new THREE.Mesh(geo, material)
      mesh.renderOrder = 4
      group.add(mesh)
      patch = { mesh, born: 0, x: 0, z: 0, ground }
      patches.push(patch)
    }
    patch.born = now
    patch.x = x; patch.z = z; patch.ground = ground
    patch.mesh.visible = true
    patch.mesh.position.set(x, ground + 0.035, z)
    patch.mesh.scale.set(0.12, 1, 0.09)
    group.userData.activeCount = patches.filter((p) => p.mesh.visible).length
  }

  function update(t, wind) {
    now = t
    for (const p of patches) {
      const age = t - p.born
      const fadeIn = THREE.MathUtils.smoothstep(age, 0, 1.2)
      const fadeOut = 1 - THREE.MathUtils.smoothstep(age, 35, 55)
      const alpha = fadeIn * fadeOut
      p.mesh.visible = alpha > 0.005
      p.mesh.material.uniforms.uTime.value = t
      p.mesh.material.uniforms.uOpacity.value = alpha * 0.68
      const spread = 0.25 + Math.min(age, 15) * 0.018
      p.mesh.scale.set(spread * 1.8, 1, spread)
      p.mesh.position.x = p.x + Math.min(age, 20) * 0.004 * (0.4 + wind)
      p.mesh.position.y = p.ground + 0.032 + Math.sin(t * 0.35 + p.x * 8) * 0.008
    }
    group.userData.activeCount = patches.filter((p) => p.mesh.visible).length
  }
  return { group, addMist, update }
}

export function createRain(water) {
  const group = new THREE.Group()
  group.name = '降雨与地表水面飞溅系统'

  // ---- 1. 雨丝系统 (Directional Rain Streaks Instanced Billboard Ribbons) ----
  const N = 1450
  const rand = rng(42)

  const dropX = new Float32Array(N)
  const dropY = new Float32Array(N)
  const dropZ = new Float32Array(N)
  const dropSpeeds = new Float32Array(N)
  const dropLengths = new Float32Array(N)
  const dropImpactY = new Float32Array(N)
  const dropIsWater = new Uint8Array(N)

  function getImpact(x, z) {
    // 湖面判定
    const dx = (x - LAKE.x) / (LAKE.rx + 0.008)
    const dz = (z - LAKE.z) / (LAKE.rz + 0.008)
    if (dx * dx + dz * dz <= 1.0 && z <= LAKE.front + 0.02) {
      return { y: LAKE.level, isWater: true }
    }
    // 河道判定
    if (z >= -0.18 && z <= 0.24 && x >= -0.12 && x <= 0.28) {
      for (let s = 0; s <= 20; s++) {
        const pt = RIVER_CURVE.getPoint(s / 20)
        if (Math.hypot(x - pt.x, z - pt.z) < 0.040) {
          return { y: pt.y, isWater: true }
        }
      }
    }
    // 地面高程判定
    return { y: heightAt(x, z), isWater: false }
  }

  for (let i = 0; i < N; i++) {
    dropX[i] = (rand() - 0.5) * 1.64
    dropZ[i] = (rand() - 0.5) * 1.08
    dropSpeeds[i] = 2.8 + rand() * 1.4 // 高速自然雨速 2.8 ~ 4.2 m/s
    dropLengths[i] = 0.052 + rand() * 0.035 // 细长雨丝长度 5.2 ~ 8.7 cm
    const imp = getImpact(dropX[i], dropZ[i])
    dropImpactY[i] = imp.y
    dropIsWater[i] = imp.isWater ? 1 : 0
    // 初始状态分散在云底与落点之间
    dropY[i] = dropImpactY[i] + rand() * (0.75 - dropImpactY[i])
  }

  const centers = new Float32Array(N * 3)
  for (let i = 0; i < N; i++) {
    centers[i * 3] = dropX[i]
    centers[i * 3 + 1] = dropY[i]
    centers[i * 3 + 2] = dropZ[i]
  }

  const baseQuad = new THREE.PlaneGeometry(1, 1)
  const streakGeo = new THREE.InstancedBufferGeometry()
  streakGeo.index = baseQuad.index
  streakGeo.attributes.position = baseQuad.attributes.position
  streakGeo.attributes.uv = baseQuad.attributes.uv
  const centerAttr = new THREE.InstancedBufferAttribute(centers, 3)
  streakGeo.setAttribute('aCenter', centerAttr)
  streakGeo.setAttribute('aSpeed', new THREE.InstancedBufferAttribute(dropSpeeds, 1))
  streakGeo.setAttribute('aLength', new THREE.InstancedBufferAttribute(dropLengths, 1))
  streakGeo.instanceCount = N

  const rainUniforms = {
    uWind: { value: 0.12 },
    uColor: { value: new THREE.Color('#D8EEFC') },
    uOpacity: { value: 0.88 },
  }

  const streakMat = new THREE.ShaderMaterial({
    name: '环境 · 丝状雨线材质',
    uniforms: rainUniforms,
    vertexShader: /* glsl */`
      attribute vec3 aCenter;
      attribute float aSpeed;
      attribute float aLength;
      varying vec2 vUv;
      uniform float uWind;

      void main() {
        vUv = uv;
        vec4 headWorld = modelMatrix * vec4(aCenter, 1.0);
        vec4 headView = viewMatrix * headWorld;

        float slantX = 0.16 + uWind * 0.38;
        vec3 vWorld = vec3(slantX, -aSpeed, 0.0);
        vec3 vView = mat3(viewMatrix) * vWorld;

        vec2 dir = normalize(vView.xy);
        vec2 side = vec2(-dir.y, dir.x);

        // 前景近处雨滴稍宽更有体积感，远处雨滴稍细，层次分明
        float dist = -headView.z;
        float width = mix(0.0042, 0.0026, clamp((dist - 1.8) / 1.3, 0.0, 1.0));
        float len = aLength * mix(1.16, 0.96, clamp((dist - 1.8) / 1.3, 0.0, 1.0));

        // Quad 顶点：横向沿 side 展宽，纵向沿 -dir 朝后拖尾
        vec2 offset = side * ((uv.x - 0.5) * width) - dir * (uv.y * len);
        vec4 finalView = headView + vec4(offset, 0.0, 0.0);
        gl_Position = projectionMatrix * finalView;
      }
    `,
    fragmentShader: /* glsl */`
      varying vec2 vUv;
      uniform vec3 uColor;
      uniform float uOpacity;

      void main() {
        float xDist = abs(vUv.x - 0.5) * 2.0;
        float core = pow(1.0 - smoothstep(0.0, 1.0, xDist), 1.35);
        float head = smoothstep(0.0, 0.04, vUv.y);
        float tail = pow(1.0 - vUv.y, 1.25);
        float alpha = clamp(core * head * tail * (uOpacity * 1.15), 0.0, 0.95);
        if (alpha < 0.015) discard;

        // 亮色水滴高光反射：核心带有高光亮线，即使在鲜亮草皮和湖面上也清晰可见
        float glint = pow(core, 2.0) * (1.0 - vUv.y * 0.65);
        vec3 col = mix(uColor, vec3(1.0, 1.0, 1.0), glint * 0.68);
        if (vUv.y < 0.12) {
          col = mix(col, vec3(1.0, 1.0, 1.0), (1.0 - vUv.y / 0.12) * 0.55);
        }
        gl_FragColor = vec4(col, alpha);
      }
    `,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.NormalBlending,
  })

  const streakMesh = new THREE.Mesh(streakGeo, streakMat)
  streakMesh.name = '雨丝网格'
  streakMesh.frustumCulled = false
  streakMesh.renderOrder = 6 // 高于云朵(5)与水体(2/3)，确保雨水在云层下方与地表上方清晰展现
  group.add(streakMesh)

  // ---- 2. 水面飞溅微波环 (Water Splash Rings) ----
  const MAX_WATER_SPLASHES = 64
  const waterSplashCenters = new Float32Array(MAX_WATER_SPLASHES * 3)
  const waterSplashProgress = new Float32Array(MAX_WATER_SPLASHES)
  const waterSplashRadius = new Float32Array(MAX_WATER_SPLASHES)

  for (let i = 0; i < MAX_WATER_SPLASHES; i++) {
    waterSplashProgress[i] = 1.0 // 初始均为死亡状态
    waterSplashRadius[i] = 0.028
  }

  const waterRingBase = new THREE.PlaneGeometry(1, 1)
  waterRingBase.rotateX(-Math.PI / 2) // 平躺在水面上
  const waterSplashGeo = new THREE.InstancedBufferGeometry()
  waterSplashGeo.index = waterRingBase.index
  waterSplashGeo.attributes.position = waterRingBase.attributes.position
  waterSplashGeo.attributes.uv = waterRingBase.attributes.uv
  const waterSplashCenterAttr = new THREE.InstancedBufferAttribute(waterSplashCenters, 3)
  const waterSplashProgAttr = new THREE.InstancedBufferAttribute(waterSplashProgress, 1)
  const waterSplashRadiusAttr = new THREE.InstancedBufferAttribute(waterSplashRadius, 1)
  waterSplashGeo.setAttribute('aCenter', waterSplashCenterAttr)
  waterSplashGeo.setAttribute('aProgress', waterSplashProgAttr)
  waterSplashGeo.setAttribute('aRadius', waterSplashRadiusAttr)
  waterSplashGeo.instanceCount = MAX_WATER_SPLASHES

  const waterSplashMat = new THREE.ShaderMaterial({
    name: '环境 · 水面飞溅波环材质',
    uniforms: {
      uColor: { value: new THREE.Color('#E0F3FF') },
    },
    vertexShader: /* glsl */`
      attribute vec3 aCenter;
      attribute float aProgress;
      attribute float aRadius;
      varying vec2 vUv;
      varying float vProg;

      void main() {
        vUv = uv;
        vProg = aProgress;
        float curR = aRadius * sqrt(max(0.001, aProgress));
        vec3 worldOffset = vec3(position.x * curR * 2.0, 0.001, position.z * curR * 2.0);
        vec4 worldPos = modelMatrix * vec4(aCenter + worldOffset, 1.0);
        gl_Position = projectionMatrix * viewMatrix * worldPos;
      }
    `,
    fragmentShader: /* glsl */`
      varying vec2 vUv;
      varying float vProg;
      uniform vec3 uColor;

      void main() {
        if (vProg >= 1.0) discard;
        float r = length((vUv - 0.5) * 2.0);
        if (r > 1.0) discard;
        float ring = smoothstep(0.68, 0.88, r) * (1.0 - smoothstep(0.92, 1.0, r));
        float inner = (1.0 - smoothstep(0.0, 0.68, r)) * 0.12;
        float alpha = (ring * 0.85 + inner) * pow(1.0 - vProg, 1.2);
        if (alpha < 0.01) discard;
        gl_FragColor = vec4(uColor, alpha);
      }
    `,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.NormalBlending,
  })

  const waterSplashMesh = new THREE.Mesh(waterSplashGeo, waterSplashMat)
  waterSplashMesh.name = '水面飞溅环'
  waterSplashMesh.frustumCulled = false
  waterSplashMesh.renderOrder = 4
  group.add(waterSplashMesh)

  // ---- 3. 地面碰撞微型水花与反弹粒子 (Ground Impact Splashes) ----
  const MAX_GROUND_SPLASHES = 64
  const groundSplashCenters = new Float32Array(MAX_GROUND_SPLASHES * 3)
  const groundSplashProgress = new Float32Array(MAX_GROUND_SPLASHES)
  const groundSplashRadius = new Float32Array(MAX_GROUND_SPLASHES)

  for (let i = 0; i < MAX_GROUND_SPLASHES; i++) {
    groundSplashProgress[i] = 1.0
    groundSplashRadius[i] = 0.020
  }

  const groundSplashBase = new THREE.PlaneGeometry(1, 1)
  const groundSplashGeo = new THREE.InstancedBufferGeometry()
  groundSplashGeo.index = groundSplashBase.index
  groundSplashGeo.attributes.position = groundSplashBase.attributes.position
  groundSplashGeo.attributes.uv = groundSplashBase.attributes.uv
  const groundSplashCenterAttr = new THREE.InstancedBufferAttribute(groundSplashCenters, 3)
  const groundSplashProgAttr = new THREE.InstancedBufferAttribute(groundSplashProgress, 1)
  const groundSplashRadiusAttr = new THREE.InstancedBufferAttribute(groundSplashRadius, 1)
  groundSplashGeo.setAttribute('aCenter', groundSplashCenterAttr)
  groundSplashGeo.setAttribute('aProgress', groundSplashProgAttr)
  groundSplashGeo.setAttribute('aRadius', groundSplashRadiusAttr)
  groundSplashGeo.instanceCount = MAX_GROUND_SPLASHES

  const groundSplashMat = new THREE.ShaderMaterial({
    name: '环境 · 地面碰撞水花材质',
    uniforms: {
      uColor: { value: new THREE.Color('#D8EDF8') },
    },
    vertexShader: /* glsl */`
      attribute vec3 aCenter;
      attribute float aProgress;
      attribute float aRadius;
      varying vec2 vUv;
      varying float vProg;

      void main() {
        vUv = uv;
        vProg = aProgress;
        float curR = aRadius * (0.4 + 0.6 * sqrt(max(0.001, aProgress)));
        vec4 viewCenter = modelViewMatrix * vec4(aCenter, 1.0);
        float bounceY = sin(aProgress * 3.14159) * 0.014;
        vec2 offset = vec2(position.x * curR * 2.0, position.y * curR * 2.0 + bounceY);
        vec4 finalView = viewCenter + vec4(offset, 0.0, 0.0);
        gl_Position = projectionMatrix * finalView;
      }
    `,
    fragmentShader: /* glsl */`
      varying vec2 vUv;
      varying float vProg;
      uniform vec3 uColor;

      void main() {
        if (vProg >= 1.0) discard;
        float r = length((vUv - 0.5) * 2.0);
        if (r > 1.0) discard;
        float shape = (1.0 - smoothstep(0.0, 0.95, r));
        float alpha = shape * pow(1.0 - vProg, 1.4) * 0.72;
        if (alpha < 0.01) discard;
        gl_FragColor = vec4(uColor, alpha);
      }
    `,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.NormalBlending,
  })

  const groundSplashMesh = new THREE.Mesh(groundSplashGeo, groundSplashMat)
  groundSplashMesh.name = '地面碰撞水花'
  groundSplashMesh.frustumCulled = false
  groundSplashMesh.renderOrder = 4
  group.add(groundSplashMesh)

  // 飞溅分配指针
  let waterSplashCursor = 0
  let groundSplashCursor = 0
  let lastRippleAt = 0

  function triggerSplash(x, y, z, isWater) {
    if (isWater) {
      const idx = waterSplashCursor
      waterSplashCenters[idx * 3] = x
      waterSplashCenters[idx * 3 + 1] = y
      waterSplashCenters[idx * 3 + 2] = z
      waterSplashProgress[idx] = 0.0
      waterSplashRadius[idx] = 0.022 + rand() * 0.012
      waterSplashCursor = (waterSplashCursor + 1) % MAX_WATER_SPLASHES
    } else {
      const idx = groundSplashCursor
      groundSplashCenters[idx * 3] = x
      groundSplashCenters[idx * 3 + 1] = y
      groundSplashCenters[idx * 3 + 2] = z
      groundSplashProgress[idx] = 0.0
      groundSplashRadius[idx] = 0.015 + rand() * 0.010
      groundSplashCursor = (groundSplashCursor + 1) % MAX_GROUND_SPLASHES
    }
  }

  // 保持外部接口完全兼容 points
  const points = group
  points.visible = false

  function update(t, dt = 0.016, wind = 0.12) {
    if (!group.visible) return
    const step = Math.min(0.05, dt)
    rainUniforms.uWind.value = wind
    const slantX = (0.16 + wind * 0.38) * step
    const now = performance.now()

    // 1. 更新雨丝下落并进行地面/水面碰撞
    for (let i = 0; i < N; i++) {
      dropY[i] -= dropSpeeds[i] * step
      dropX[i] += slantX

      // 撞击判定
      if (dropY[i] <= dropImpactY[i]) {
        // 触发碰撞水花
        triggerSplash(dropX[i], dropImpactY[i], dropZ[i], dropIsWater[i] === 1)

        // 落在水面上时定期激发物理涟漪
        if (dropIsWater[i] === 1 && now - lastRippleAt > 85 && (i % 6 === 0)) {
          if (water && typeof water.addRipple === 'function') {
            water.addRipple(dropX[i], dropZ[i], 0.45)
          }
          lastRippleAt = now
        }

        // 重新出生：严格限制在【云层正下方】Y: 0.72 ~ 0.76，与云底雨幡衔接
        dropY[i] = 0.72 + rand() * 0.04
        dropX[i] = (rand() - 0.5) * 1.64
        dropZ[i] = (rand() - 0.5) * 1.08
        const imp = getImpact(dropX[i], dropZ[i])
        dropImpactY[i] = imp.y
        dropIsWater[i] = imp.isWater ? 1 : 0
      }

      // X/Z 边界回卷
      if (dropX[i] > 0.83) dropX[i] = -0.83

      // 同步位置缓存
      centers[i * 3] = dropX[i]
      centers[i * 3 + 1] = dropY[i]
      centers[i * 3 + 2] = dropZ[i]
    }
    centerAttr.needsUpdate = true

    // 2. 更新水面飞溅环生命周期
    for (let i = 0; i < MAX_WATER_SPLASHES; i++) {
      if (waterSplashProgress[i] < 1.0) {
        waterSplashProgress[i] += step / 0.22 // 0.22s 寿命
        if (waterSplashProgress[i] > 1.0) waterSplashProgress[i] = 1.0
      }
    }
    waterSplashCenterAttr.needsUpdate = true
    waterSplashProgAttr.needsUpdate = true
    waterSplashRadiusAttr.needsUpdate = true

    // 3. 更新地面碰撞水花生命周期
    for (let i = 0; i < MAX_GROUND_SPLASHES; i++) {
      if (groundSplashProgress[i] < 1.0) {
        groundSplashProgress[i] += step / 0.18 // 0.18s 寿命
        if (groundSplashProgress[i] > 1.0) groundSplashProgress[i] = 1.0
      }
    }
    groundSplashCenterAttr.needsUpdate = true
    groundSplashProgAttr.needsUpdate = true
    groundSplashRadiusAttr.needsUpdate = true
  }

  return { points, group, update }
}

export function createSnow(mats) {
  const N = 420
  const rand = rng(7)
  const pos = new Float32Array(N * 3)
  const seeds = new Float32Array(N * 2)
  for (let i = 0; i < N; i++) {
    pos[i * 3] = (rand() - 0.5) * 1.5
    pos[i * 3 + 1] = 0.16 + rand() * 0.8
    pos[i * 3 + 2] = (rand() - 0.5) * 0.7
    seeds[i * 2] = rand() * 6.28
    seeds[i * 2 + 1] = 0.05 + rand() * 0.06
  }
  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3))
  const points = new THREE.Points(geo, mats.snowflake)
  points.name = '降雪粒子'
  points.frustumCulled = false
  points.visible = false

  function update(t, dt, wind) {
    if (!points.visible) return
    for (let i = 0; i < N; i++) {
      pos[i * 3 + 1] -= seeds[i * 2 + 1] * dt
      pos[i * 3] += (Math.sin(t * 0.9 + seeds[i * 2]) * 0.03 + wind * 0.12) * dt
      if (pos[i * 3 + 1] < 0.17) {
        pos[i * 3 + 1] = 0.96
        pos[i * 3] = (rand() - 0.5) * 1.5
        pos[i * 3 + 2] = (rand() - 0.5) * 0.7
      }
      if (pos[i * 3] > 0.76) pos[i * 3] = -0.76
    }
    geo.attributes.position.needsUpdate = true
  }
  return { points, update }
}
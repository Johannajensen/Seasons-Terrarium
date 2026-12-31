import {createLakeLife} from './lake-life.js'
// 水：3D 悬空飞坠瀑布（自然多股水练、柔化羽化边缘、杜绝洋葱瓶状畸变）、深切峡谷跌水深潭与险滩沟渠、参考 evanw/webgl-water 物理清透湖面（天光云影与山峦动态倒影、双频钻石高光闪耀、水深吸光折射透视湖底焦散）、冬日晶莹冰瀑、秋季河面浮叶、以及前缘透亮水体剖面。
import * as THREE from 'three'
import { merge as mergeGeometries } from './kit/geo.js'
import { rng, metricUV } from './kit/textures.js'
import { createWaterField } from './water-simulation.js'
import {
  heightAt, riverLevelAt, riverHalfWidthAt, headwaterLevelAt,
  LAKE, LAKE_FRONT_HALF, RIVER_CURVE, HEADWATER_CURVE, FALLS,
} from './terrain.js'

const RIPPLE_COUNT = 12
const WATER_VERT = /* glsl */`
  varying vec2 vUv;
  varying vec3 vWorld;
  #include <common>
  #include <logdepthbuf_pars_vertex>
  void main() {
    vUv = uv;
    vWorld = (modelMatrix * vec4(position, 1.0)).xyz;
    vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * mvPosition;
    #include <logdepthbuf_vertex>
  }
`

const NOISE = /* glsl */`
  float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float vnoise(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x),
               mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
  }
  float fbm(vec2 p) {
    float s = 0.0, a = 0.5;
    for (int i = 0; i < 4; i++) { s += a * vnoise(p); p *= 2.03; a *= 0.5; }
    return s;
  }
`

const RIPPLE_GLSL = /* glsl */`
  uniform vec4 uRipples[${RIPPLE_COUNT}];
  vec3 gHash3(vec2 p){
    vec3 q = fract(vec3(p.xyx) * vec3(.1031, .1030, .0973));
    q += dot(q, q.yzx + 33.33);
    return fract((q.xxy + q.yzz) * q.zyx);
  }
  vec2 gRipple(vec2 p, float t, float cell, float seed){
    vec2 q = p / cell + seed * 17.3; vec2 id = floor(q);
    vec3 h0 = gHash3(id + seed);
    float tt = t * (0.6 + 0.6 * h0.x) + h0.y * 9.0;
    float cyc = floor(tt), life = fract(tt);
    vec3 h = gHash3(id + seed + cyc * 7.31);
    vec3 hc = gHash3(id.yx + cyc * 3.71 + seed * 5.0);
    float rmax = mix(0.10, 0.30, h.x * h.x);
    vec2 c = mix(vec2(rmax + 0.08), vec2(0.92 - rmax), hc.xy);
    vec2 dv = fract(q) - c; float d = length(dv);
    float rad = life * rmax;
    float ring = sin(clamp((d - rad) * 75.0, -3.14159, 3.14159)) * smoothstep(0.065, 0.0, abs(d - rad));
    float amp = (1.0 - life) * smoothstep(0.0, 0.08, life);
    return (dv / max(d, 1e-4)) * ring * amp;
  }

  float rippleBand(vec2 p, out vec2 slope) {
    float foam = 0.0; slope = vec2(0.0);
    for (int i = 0; i < ${RIPPLE_COUNT}; i++) {
      vec4 r = uRipples[i];
      float age = uTime - r.z;
      if (age > 0.0 && age < 5.0 && r.w > 0.0) {
        vec2 delta = p - r.xy;
        float d = length(delta);
        float q = (d - age * 0.145) / 0.022;
        float band = exp(-q * q) * exp(-age * 0.62) * r.w;
        float wave = sin(q * 2.4);
        slope += (delta / max(d, 0.001)) * band * wave * 0.075;
        foam += band * 0.32;
      }
    }
    return foam;
  }
`

// 冬季冰瀑生成器（晶莹剔透蓝冰柱、垂挂冰锥、台地与潭底冻结冰丘）
function createFrozenIcefall(mats) {
  const group = new THREE.Group()
  group.name = '冬日壮丽冰瀑'
  const iceGeos = []
  const rimeGeos = []

  // 1. 上段主冰柱群 (崖壁出水口 -> 中阶石阶)
  const upperCols = [
    [-0.065, 0.365, -0.340, -0.064, 0.268, -0.230, 0.010, 0.013],
    [-0.076, 0.364, -0.341, -0.074, 0.266, -0.232, 0.008, 0.011],
    [-0.054, 0.363, -0.339, -0.052, 0.269, -0.228, 0.008, 0.012],
  ]
  for (const [x1, y1, z1, x2, y2, z2, r1, r2] of upperCols) {
    const len = Math.hypot(x2 - x1, y2 - y1, z2 - z1)
    const cyl = new THREE.CylinderGeometry(r1, r2, len, 8, 3)
    cyl.translate(0, len / 2, 0)
    const dir = new THREE.Vector3(x2 - x1, y2 - y1, z2 - z1).normalize()
    const quat = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, -1, 0), dir)
    cyl.applyQuaternion(quat)
    cyl.translate(x1, y1, z1)
    iceGeos.push(cyl)
  }

  // 2. 下段主冰柱群 (中阶石阶 -> 跌水深潭)
  const lowerCols = [
    [-0.064, 0.268, -0.230, -0.065, 0.213, -0.160, 0.011, 0.015],
    [-0.074, 0.266, -0.232, -0.076, 0.212, -0.162, 0.009, 0.013],
    [-0.052, 0.267, -0.228, -0.054, 0.213, -0.158, 0.009, 0.013],
  ]
  for (const [x1, y1, z1, x2, y2, z2, r1, r2] of lowerCols) {
    const len = Math.hypot(x2 - x1, y2 - y1, z2 - z1)
    const cyl = new THREE.CylinderGeometry(r1, r2, len, 8, 3)
    cyl.translate(0, len / 2, 0)
    const dir = new THREE.Vector3(x2 - x1, y2 - y1, z2 - z1).normalize()
    const quat = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, -1, 0), dir)
    cyl.applyQuaternion(quat)
    cyl.translate(x1, y1, z1)
    iceGeos.push(cyl)
  }

  // 3. 悬挂水晶冰锥群
  const icicleSpecs = [
    [-0.055, 0.364, -0.212, 0.0038, 0.045],
    [-0.062, 0.363, -0.213, 0.0034, 0.038],
    [-0.048, 0.363, -0.211, 0.0035, 0.042],
    [-0.068, 0.362, -0.214, 0.0030, 0.032],
    [-0.040, 0.362, -0.210, 0.0032, 0.036],
    [-0.053, 0.266, -0.150, 0.0042, 0.042],
    [-0.060, 0.265, -0.152, 0.0036, 0.035],
    [-0.046, 0.265, -0.148, 0.0038, 0.038],
    [-0.055, 0.263, -0.147, 0.0040, 0.048],
  ]
  for (const [ix, iy, iz, ir, ih] of icicleSpecs) {
    const cone = new THREE.ConeGeometry(ir, ih, 6)
    cone.rotateX(Math.PI)
    cone.translate(ix, iy - ih / 2, iz)
    iceGeos.push(cone)
  }

  // 4. 台地与潭底冻结冰丘
  const shelfMound = new THREE.SphereGeometry(0.022, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2)
  shelfMound.scale(1.3, 0.45, 1.2)
  shelfMound.translate(-0.053, 0.269, -0.155)
  rimeGeos.push(shelfMound)

  const poolMound = new THREE.SphereGeometry(0.034, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2)
  poolMound.scale(1.4, 0.40, 1.3)
  poolMound.translate(-0.055, 0.213, -0.088)
  rimeGeos.push(poolMound)

  const iceMesh = new THREE.Mesh(mergeGeometries(iceGeos), mats.glacierIce)
  iceMesh.castShadow = true
  iceMesh.receiveShadow = true
  const rimeMesh = new THREE.Mesh(mergeGeometries(rimeGeos), mats.frostRime)
  rimeMesh.castShadow = true
  rimeMesh.receiveShadow = true

  group.add(iceMesh, rimeMesh)
  return group
}

// 秋季河湖漂浮落叶系统
function createFloatingLeaves(mats) {
  const count = 28
  const leafGeo = new THREE.PlaneGeometry(0.009, 0.007)
  leafGeo.rotateX(-Math.PI / 2)
  const leavesMesh = new THREE.InstancedMesh(leafGeo, mats.autumnLeaf, count)
  leavesMesh.name = '秋季漂浮落叶'

  const leafSpots = []
  for (let i = 0; i < 10; i++) {
    const t = 0.15 + (i / 10) * 0.70
    const p = RIVER_CURVE.getPoint(t)
    const y = riverLevelAt(p.x, p.z) + 0.0012
    const offset = (Math.sin(i * 3.7) - 0.5) * 0.010
    leafSpots.push({ x: p.x + offset, y, z: p.z, speed: 0.8 + (i % 3) * 0.2, phase: i * 1.3 })
  }
  for (let i = 0; i < 18; i++) {
    const ang = (i / 18) * Math.PI * 2 + 0.3
    const rad = 0.03 + ((i * 17) % 11) / 11 * 0.09
    const x = LAKE.x + Math.cos(ang) * rad
    const z = LAKE.z + Math.sin(ang) * (rad * 0.8)
    const y = LAKE.level + 0.0012
    leafSpots.push({ x, y, z, speed: 0.3 + (i % 4) * 0.15, phase: i * 2.1 })
  }

  const dummy = new THREE.Object3D()
  function update(t) {
    for (let i = 0; i < count; i++) {
      const spot = leafSpots[i]
      const bob = Math.sin(t * 2.5 + spot.phase) * 0.0008
      const driftX = Math.sin(t * spot.speed + spot.phase) * 0.004
      const driftZ = Math.cos(t * spot.speed * 0.8 + spot.phase) * 0.004
      dummy.position.set(spot.x + driftX, spot.y + bob, spot.z + driftZ)
      dummy.rotation.y = t * 0.4 + spot.phase
      dummy.rotation.x = Math.sin(t * 1.8 + spot.phase) * 0.08
      dummy.rotation.z = Math.cos(t * 1.5 + spot.phase) * 0.08
      dummy.updateMatrix()
      leavesMesh.setMatrixAt(i, dummy.matrix)
    }
    leavesMesh.instanceMatrix.needsUpdate = true
  }
  update(0)
  return { mesh: leavesMesh, update }
}

export function createWater(mats, sun) {
  const group = new THREE.Group()
  group.name = '瀑布与河湖'
  const ripples = Array.from({ length: RIPPLE_COUNT }, () => new THREE.Vector4(0, 0, -100, 0))
  const uniforms = {
    time: { value: 3.2 }, wind: { value: 0.12 }, ripples: { value: ripples },
    rain: { value: 0 },
    sky:{ value:new THREE.Vector4(1,0,0,0) }, moon:{value:new THREE.Vector3()},
  }
  let rippleCursor = 0
  let rippleTotal = 0
  let lastUpdate = 0
  let lastInletDrop = -10
  const waterField = createWaterField(LAKE)

  // ---- 1. 自然纵深山瀑系统 (彻底消除洋葱/花瓶状膨胀畸变，呈现多股白练与柔和羽化边缘) ----
  const fallCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.065, 0.365, -0.340), // 悬崖石缝出水口 (Lip)
    new THREE.Vector3(-0.065, 0.320, -0.290), // 上段自然飞坠
    new THREE.Vector3(-0.064, 0.265, -0.230), // 中间石阶跌水撞击 (Shelf)
    new THREE.Vector3(-0.064, 0.235, -0.190), // 下段再次跃起
    new THREE.Vector3(-0.065, 0.213, -0.160), // 跌入深切峡谷深潭 (Plunge Pool Basin)
  ], false, 'catmullrom', 0.25)

  const FALL_COLS = 36, FALL_ROWS = 78
  const fPos = [], fUv = [], fIdx = []
  const vPos = [], vUv = []

  for (let row = 0; row <= FALL_ROWS; row++) {
    const t = row / FALL_ROWS
    const c = fallCurve.getPoint(t)
    const tan = fallCurve.getTangent(t)
    const length = Math.max(0.0001, Math.hypot(tan.x, tan.z))
    const nx = -tan.z / length, nz = tan.x / length

    // 严谨控制宽度变化：上口狭窄 (0.038m) -> 中段平顺 (0.046m) -> 跃水展开 (0.054m) -> 潭底收敛入池 (0.058m)
    const width = 0.037 + t*0.020 + 0.006*Math.sin(t*11.6) + 0.005*Math.sin(t*18.5)
    const bend = Math.sin(t*Math.PI)*Math.sin(t*9.8)*0.004

    for (let col = 0; col <= FALL_COLS; col++) {
      const u = col / FALL_COLS
      const across = (u - 0.5) * 2 // [-1, 1]
      const bulge = Math.max(0, 1 - across * across)

      // 3D 柱面微拱截面
      const x = c.x + bend + nx * across * width * 0.5
      const z = c.z + nz * across * width * 0.5 + bulge * 0.0035
      const y = c.y + 0.0022*Math.sin(u*29+t*4) + 0.0045*Math.sin(t*12.56)*Math.sin(t*Math.PI)
      fPos.push(x, y, z)
      fUv.push(u, 1 - t)

      // 外层轻柔水雾帘 (向外微张 0.002m)
      const vx = c.x + bend + nx * across * (width * 1.15) * 0.5
      const vz = c.z + nz * across * (width * 1.15) * 0.5 + bulge * 0.0055
      const vy = c.y + 0.0008
      vPos.push(vx, vy, vz)
      vUv.push(u, 1 - t)

      if (row < FALL_ROWS && col < FALL_COLS) {
        const a = row * (FALL_COLS + 1) + col
        fIdx.push(a, a + FALL_COLS + 1, a + 1, a + 1, a + FALL_COLS + 1, a + FALL_COLS + 2)
      }
    }
  }

  const fallsGeo = new THREE.BufferGeometry()
  fallsGeo.setAttribute('position', new THREE.Float32BufferAttribute(fPos, 3))
  fallsGeo.setAttribute('uv', new THREE.Float32BufferAttribute(fUv, 2))
  fallsGeo.setIndex(fIdx)
  fallsGeo.computeVertexNormals()

  const fallsMat = new THREE.ShaderMaterial({
    name: '瀑布 · 自然飞流白练', uniforms: { uSky: uniforms.sky, uTime: uniforms.time },
    transparent: true, depthWrite: false, side: THREE.DoubleSide,
    vertexShader: WATER_VERT,
    fragmentShader: /* glsl */`
      uniform vec4 uSky; uniform float uTime;
      varying vec2 vUv;
      #include <common>
      #include <logdepthbuf_pars_fragment>
      ${NOISE}
      void main() {
        vec2 uv = vUv;
        float progress = 1.-uv.y;
        float flow = sqrt(progress+0.12)*8.-uTime*3.4;
        float turbulence = fbm(vec2(uv.x*5.,flow*1.4));
        float lane = uv.x + 0.095*(turbulence-0.5) + 0.032*sin(progress*14.);
        float ribbons = fbm(vec2(lane*19.,flow*0.63));
        float bubbles = fbm(vec2(lane*37.,flow*6.1));
        float collision = exp(-pow(abs(progress-0.51)*12.,2.)) + smoothstep(0.76,1.,progress);
        float aeration = smoothstep(0.28,0.84,ribbons*0.74+bubbles*0.26+collision*0.24);
        float edge = smoothstep(0.01,0.16,min(lane,1.-lane));
        vec3 col = mix(vec3(0.035,0.29,0.34),vec3(0.92,1.,1.),aeration);
        float alpha = edge*(0.52+0.46*aeration);
        gl_FragColor = vec4(col * mix(vec3(.12,.23,.41),vec3(1.),uSky.x), alpha);
        #include <logdepthbuf_fragment>
        #include <colorspace_fragment>
      }
    `,
  })
  const falls = new THREE.Mesh(fallsGeo, fallsMat)
  falls.name = '瀑布核心水柱'
  falls.renderOrder = 3
  group.add(falls)

  // 外层飘逸水雾微光纱帘
  const veilGeo = new THREE.BufferGeometry()
  veilGeo.setAttribute('position', new THREE.Float32BufferAttribute(vPos, 3))
  veilGeo.setAttribute('uv', new THREE.Float32BufferAttribute(vUv, 2))
  veilGeo.setIndex(fIdx)
  veilGeo.computeVertexNormals()

  const veilMat = new THREE.ShaderMaterial({
    name: '瀑布 · 飘逸飞溅水纱', uniforms: { uSky: uniforms.sky, uTime: uniforms.time },
    transparent: true, depthWrite: false, side: THREE.DoubleSide,
    vertexShader: WATER_VERT,
    fragmentShader: /* glsl */`
      uniform vec4 uSky; uniform float uTime;
      varying vec2 vUv;
      #include <common>
      #include <logdepthbuf_pars_fragment>
      ${NOISE}
      void main() {
        vec2 uv = vUv;
        float flow = uv.y * 3.8 + uTime * 2.5;
        float mist = fbm(vec2(uv.x * 16.0 + uTime * 0.2, flow * 2.8));
        float edge = smoothstep(0.0, 0.45, uv.x) * (1.0 - smoothstep(0.55, 1.0, uv.x));
        edge = pow(edge, 1.5);
        vec3 mistCol = vec3(0.94, 0.98, 1.0);
        float alpha = edge * mist * 0.28 * (1.0 - uv.y * 0.35);
        gl_FragColor = vec4(mistCol * (.26+.74*uSky.x), alpha);
        #include <logdepthbuf_fragment>
        #include <colorspace_fragment>
      }
    `,
  })
  const veil = new THREE.Mesh(veilGeo, veilMat)
  veil.name = '瀑布外层水纱'
  veil.renderOrder = 4
  group.add(veil)

  // 中阶撞击白沫
  const shelfFoamMat = new THREE.ShaderMaterial({
    name: '瀑布 · 中阶撞击白沫', uniforms: { uSky: uniforms.sky, uTime: uniforms.time },
    transparent: true, depthWrite: false, vertexShader: WATER_VERT,
    fragmentShader: /* glsl */`
      uniform vec4 uSky; uniform float uTime;
      varying vec2 vUv;
      #include <common>
      #include <logdepthbuf_pars_fragment>
      ${NOISE}
      void main() {
        float d = length(vUv - 0.5) * 2.0;
        float n = fbm(vUv * 18.0 + vec2(uTime * 0.7, -uTime * 0.5));
        float burst = pow(0.5 + 0.5 * sin(d * 22.0 - uTime * 5.2), 4.0) * (1.0 - smoothstep(0.2, 0.95, d));
        float core = (1.0 - smoothstep(0.0, 0.50, d)) * (0.4 + n * 0.6);
        vec3 col = mix(vec3(0.35, 0.68, 0.78), vec3(0.95, 0.98, 1.0), n * 0.8 + burst * 0.2);
        float alpha = (1.0 - smoothstep(0.1, 1.0, d)) * (0.20 + burst * 0.35 + core * 0.45);
        gl_FragColor = vec4(col * mix(vec3(.12,.23,.41),vec3(1.),uSky.x), alpha);
        #include <logdepthbuf_fragment>
        #include <colorspace_fragment>
      }
    `,
  })
  const shelfFoam = new THREE.Mesh(new THREE.CircleGeometry(0.028, 24), shelfFoamMat)
  shelfFoam.rotation.x = -Math.PI / 2
  shelfFoam.scale.set(1.1, 0.80, 1)
  shelfFoam.position.set(-0.064, 0.266, -0.230)
  shelfFoam.renderOrder = 3
  group.add(shelfFoam)

  // 跌水深潭落点翻滚沸腾白沫
  const fallImpact = new THREE.Vector2(-0.065, -0.160)
  const foamMat = new THREE.ShaderMaterial({
    name: '瀑布 · 潭底沸腾白沫', uniforms: { uSky: uniforms.sky, uTime: uniforms.time },
    transparent: true, depthWrite: false, vertexShader: WATER_VERT,
    fragmentShader: /* glsl */`
      uniform vec4 uSky; uniform float uTime;
      varying vec2 vUv;
      #include <common>
      #include <logdepthbuf_pars_fragment>
      ${NOISE}
      void main() {
        float d = length(vUv - 0.5) * 2.0;
        float n = fbm(vUv * 16.0 + vec2(uTime * 0.55, -uTime * 0.40));
        float ring = 1.0 - smoothstep(0.15, 1.0, d);
        float travelling = pow(0.5 + 0.5 * sin(d * 24.0 - uTime * 4.6), 5.0) * (1.0 - smoothstep(0.15, 0.95, d));
        float center = (1.0 - smoothstep(0.0, 0.45, d)) * (0.40 + n * 0.60);
        vec3 col = mix(vec3(0.32, 0.65, 0.75), vec3(0.94, 0.98, 1.0), n * 0.7 + travelling * 0.3);
        float alpha = ring * (0.13 + smoothstep(0.38,0.72,n)*0.61 + travelling * 0.31 + center * 0.45);
        gl_FragColor = vec4(col * mix(vec3(.12,.23,.41),vec3(1.),uSky.x), alpha);
        #include <logdepthbuf_fragment>
        #include <colorspace_fragment>
      }
    `,
  })
  const foam = new THREE.Mesh(new THREE.CircleGeometry(0.042, 36), foamMat)
  foam.rotation.x = -Math.PI / 2
  foam.scale.set(0.94, 0.69, 1)
  foam.position.set(fallImpact.x, 0.214, fallImpact.y)
  foam.renderOrder = 3
  group.add(foam)

  // 飞溅水雾蒸腾粒子
  const SPRAY_COUNT = 174
  const sprayPositions = new Float32Array(SPRAY_COUNT * 3)
  const spraySeeds = Array.from({ length: SPRAY_COUNT }, (_, i) => ({
    isShelf: i % 3 === 0,
    phase: (i * 0.61803398875) % 1,
    angle: i * 2.3999632297,
    energy: 0.55 + ((i * 37) % 17) / 17 * 0.45,
  }))
  const sprayGeo = new THREE.BufferGeometry()
  sprayGeo.setAttribute('position', new THREE.BufferAttribute(sprayPositions, 3))
  const sprayMat = new THREE.PointsMaterial({
    name: '瀑布 · 弥散水雾', color: '#E4F4F8', size: 0.0052,
    map: mats.smoke.map, transparent: true, opacity: 0.76,
    depthWrite: false, alphaTest: 0.025, sizeAttenuation: true,
  })
  const spray = new THREE.Points(sprayGeo, sprayMat)
  spray.name = '瀑布飞散水雾'
  spray.renderOrder = 4
  group.add(spray)

  function updateSpray(t) {
    for (let i = 0; i < SPRAY_COUNT; i++) {
      const seed = spraySeeds[i]
      const phase = (seed.phase + t * (1.4 + seed.energy*0.65)) % 1
      const radius = phase * 0.041 * seed.energy
      const cx = seed.isShelf ? -0.064 : fallImpact.x
      const cy = seed.isShelf ? 0.266 : 0.214
      const cz = seed.isShelf ? -0.230 : fallImpact.y
      sprayPositions[i * 3] = cx + Math.cos(seed.angle) * radius
      sprayPositions[i * 3 + 1] = cy + 0.003 + phase*(1-phase)*0.078*seed.energy
      sprayPositions[i * 3 + 2] = cz + Math.sin(seed.angle)*radius*0.61 + phase*0.018
    }
    sprayGeo.attributes.position.needsUpdate = true
  }
  updateSpray(0)

  // ---- 2. 冬季冰瀑系统 ----
  const frozenFalls = createFrozenIcefall(mats)
  frozenFalls.visible = false
  group.add(frozenFalls)

  // ---- 3. 秋季漂浮落叶系统 ----
  const floatingLeaves = createFloatingLeaves(mats)
  floatingLeaves.mesh.visible = false
  group.add(floatingLeaves.mesh)

  // ---- 4. 真实深切峡谷河流与自然三角洲河口 (Alluvial Estuary Delta) ----
  const curve = RIVER_CURVE
  // 深入湖盆自然汇入 (t 从深切峡谷一路延伸至湖面下方，彻底告别直切断头)
  const inletT = 0.94
  const inlet = curve.getPoint(0.70) // 河口入湖交汇中心点，作为湖面动态涟漪源
  inlet.y = LAKE.level

  // 高精河道网格细分 (CROSS = 10, 纵向 120 级联段)，支持河口扇形展宽与弧形出水舌
  const SEG = 120, CROSS = 10
  const rPos = [], rUv = [], rFlow = [], rProg = [], rIdx = []
  for (let i = 0; i <= SEG; i++) {
    const t = i / SEG
    const curveT = t * inletT
    const c = curve.getPoint(curveT), tan = curve.getTangent(curveT)
    const length = Math.max(0.0001, Math.hypot(tan.x, tan.z))
    const tx = tan.x / length, tz = tan.z / length
    const nx = -tz, nz = tx

    // 入湖三角洲扇形自然展宽 (Estuary Delta Fan-out)
    // 从峡谷窄流 (0.034m) 顺滑舒展至河口宽阔水面 (~0.105m)
    const estuaryT = Math.max(0, (t - 0.48) / 0.52)
    const fanMultiplier = 1.0 + Math.pow(estuaryT, 1.6) * 2.1
    const half = (riverHalfWidthAt(c.z) + 0.013) * fanMultiplier

    // 水面高程平滑无缝收敛至湖面标高 LAKE.level
    const rawWaterY = riverLevelAt(c.x, c.z)
    const waterY = THREE.MathUtils.lerp(rawWaterY, LAKE.level, Math.pow(estuaryT, 1.3))

    for (let j = 0; j <= CROSS; j++) {
      const u = j / CROSS
      const offset = (u - 0.5) * 2 // [-1, 1]

      // 真实河口抛物线圆润水舌 (Parabolic Curved Tongue Lip)：彻底告别横截面直切方方正正的硬边！
      // 中心水流向前拱出舒展，两侧平顺贴合两岸
      const centerForward = (1.0 - offset * offset) * (0.001 + estuaryT * 0.017)
      // 河流微下沉张力弧在进入湖泊时自然舒平为平展镜面
      const centerDip = (1.0 - offset * offset) * 0.0008 * (1.0 - estuaryT)

      const x = c.x + nx * half * offset + tx * centerForward
      const z = c.z + nz * half * offset + tz * centerForward
      const y = waterY - centerDip

      rPos.push(x, y, z)
      rUv.push(u, t * 7.0)
      rFlow.push(tx, tz)
      rProg.push(t, estuaryT)

      if (i < SEG && j < CROSS) {
        const a = i * (CROSS + 1) + j
        rIdx.push(a, a + 1, a + CROSS + 1, a + 1, a + CROSS + 2, a + CROSS + 1)
      }
    }
  }
  const riverGeo = new THREE.BufferGeometry()
  riverGeo.setAttribute('position', new THREE.Float32BufferAttribute(rPos, 3))
  riverGeo.setAttribute('uv', new THREE.Float32BufferAttribute(rUv, 2))
  riverGeo.setAttribute('aFlow', new THREE.Float32BufferAttribute(rFlow, 2))
  riverGeo.setAttribute('aProg', new THREE.Float32BufferAttribute(rProg, 2))
  riverGeo.setIndex(rIdx)
  riverGeo.computeVertexNormals()

  // 严格继承湖水物理材质参数，保证全水体光学属性与折射色调 100% 浑然一体
  const riverMat = mats.lakeWater.clone()
  riverMat.name = '河流 · 清澈峡谷流水与河口'
  riverMat.color.copy(mats.lakeWater.color)
  riverMat.opacity = 0.35
  riverMat.roughness = 0.23
  riverMat.metalness = 0.0
  riverMat.clearcoat = 0.085
  riverMat.clearcoatRoughness = 0.02
  riverMat.ior = 1.333
  riverMat.normalMap = mats.lakeWater.normalMap
  riverMat.normalScale = new THREE.Vector2(0.20, 0.20)
  riverMat.side = THREE.DoubleSide
  riverMat.depthWrite = false
  riverMat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, {
      uSky: uniforms.sky, uTime: uniforms.time, uWind: uniforms.wind, uRipples: uniforms.ripples,
      uWaterNormal: { value: mats.lakeWater.normalMap },
      uFallImpact: { value: fallImpact },
    })
    shader.vertexShader = `
      uniform vec4 uSky; uniform float uTime;
      uniform float uWind;
      attribute vec2 aFlow;
      attribute vec2 aProg;
      varying vec2 vFlowDir;
      varying vec2 vRiverUV;
      varying vec2 vRiverProg;
      varying vec3 vWaterWorld;
    ` + shader.vertexShader
    shader.vertexShader = shader.vertexShader.replace('#include <begin_vertex>', `
      #include <begin_vertex>
      vRiverUV = uv;
      vFlowDir = aFlow;
      vRiverProg = aProg;
      float center = sin(uv.x * 3.14159265);
      float calmFactor = 1.0 - smoothstep(0.50, 0.95, aProg.x) * 0.75;
      transformed.y += (sin(uv.y * 6.0 - uTime * 3.1) + sin(uv.y * 11.0 - uTime * 4.4) * 0.45)
        * 0.00065 * center * (0.75 + uWind * 0.5) * calmFactor;
      vWaterWorld = (modelMatrix * vec4(transformed, 1.0)).xyz;
    `)
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `
      #include <common>
      uniform vec4 uSky; uniform float uTime;
      uniform float uWind;
      uniform sampler2D uWaterNormal;
      uniform vec2 uFallImpact;
      varying vec2 vFlowDir;
      varying vec2 vRiverUV;
      varying vec2 vRiverProg;
      varying vec3 vWaterWorld;
      ${NOISE}
      ${RIPPLE_GLSL}
    `)
    shader.fragmentShader = shader.fragmentShader.replace('#include <map_fragment>', `
      #include <map_fragment>
      float across = abs(vRiverUV.x - 0.5) * 2.0;
      float t = vRiverProg.x;
      float estuaryT = vRiverProg.y;

      // 水流条纹与岸边白沫
      float flow = vRiverUV.y - uTime * (0.72 + uWind * 0.2);
      float n = fbm(vec2(vRiverUV.x * 5.0, flow * 2.6));
      float streak = fbm(vec2(vRiverUV.x * 15.0 + 3.0, flow * 7.5));
      float bankNoise = fbm(vec2(flow * 4.0, vRiverUV.x * 18.0));
      float bankFoam = smoothstep(0.68, 0.98, across) * smoothstep(0.55, 0.85, bankNoise)
        * (1.0 - smoothstep(0.60, 0.92, t));

      vec2 slope;
      float rippleFoam = rippleBand(vWaterWorld.xz, slope);
      float impactD = distance(vWaterWorld.xz, uFallImpact);
      float impact = exp(-impactD * 28.0) * (0.45 + 0.55 * pow(0.5 + 0.5 * sin(impactD * 175.0 - uTime * 4.8), 3.0));

      // 上游急流白水随水流向下游平缓过渡淡出
      float rapidsDamp = 1.0 - smoothstep(0.40, 0.80, t);
      float whiteWater = (smoothstep(0.58, 0.81, streak) * 0.42 + bankFoam * 0.62 + impact * 0.50) * rapidsDamp
        + rippleFoam * 0.50;

      // 河口三角洲汇流微澜与柔白汇水环 (Estuary Confluence Flow)
      float mouthWave = pow(0.5 + 0.5 * sin(t * 28.0 - uTime * 3.4), 4.0)
        * smoothstep(0.55, 0.78, t) * (1.0 - smoothstep(0.85, 0.98, t)) * (1.0 - across * across);
      float mouthFoam = mouthWave * 0.20;

      // 严格对标 lakeWater 的湖水色彩基调（浅水清透翡翠青 -> 深邃湖水海蓝宝石）
      vec3 shallowWater = vec3(0.078, 0.64, 0.54);
      vec3 deepWater = vec3(0.016, 0.33, 0.39);
      float lakeBlend = smoothstep(0.42, 0.90, t);
      vec3 waterTint = mix(shallowWater, deepWater, lakeBlend * 0.65);

      // 与 lakeWater 相同的 0.18 漫射强度系数，达到无缝色彩融合
      diffuseColor.rgb = waterTint * (0.32 + n*0.25);
      diffuseColor.rgb += vec3(0.92, 0.98, 1.0) * (clamp(whiteWater, 0.0, 0.68) + mouthFoam);

      // 真实无缝羽化融合 (Seamless Alpha Dissolve into Lake Basin)：
      // 在河口处平缓过渡为完全透明，使河流几何体在汇入湖面时完全隐形并被湖水与湖底焦散自然承接
      float alphaFade = 1.0 - smoothstep(0.68, 0.98, t);
      float baseAlpha = mix(0.56, 0.42, lakeBlend);
      float eddy = smoothstep(0.55,0.77,fbm(vec2(vRiverUV.x*12.+n*2.,flow*2.)));
      float rippleEdge = exp(-abs(t-0.216)*42.)*(0.35+0.65*eddy);
      diffuseColor.rgb += vec3(.52,.75,.78)*(rippleEdge+streak*bankFoam);
      baseAlpha += rippleEdge*.23;
      diffuseColor.a = baseAlpha * alphaFade + clamp(whiteWater, 0.0, 0.68) * 0.30 * alphaFade + mouthFoam * 0.25;
    `)
    shader.fragmentShader = shader.fragmentShader.replace('#include <normal_fragment_maps>', `
      #include <normal_fragment_maps>
      vec2 flowUV = vec2(vRiverUV.x * 1.3, vRiverUV.y * 0.38 - uTime * 0.19);
      vec2 n0 = texture2D(uWaterNormal, flowUV).xy * 2.0 - 1.0;
      vec2 n1 = texture2D(uWaterNormal, flowUV * vec2(2.1, 1.7) + vec2(0.13, -uTime * 0.11)).xy * 2.0 - 1.0;
      float flowStrength = 1.0 - smoothstep(0.55, 0.92, vRiverProg.x) * 0.65;
      vec2 localSlope = (n0 * 0.14 + n1 * 0.08) * (0.72 + uWind * 0.75) * flowStrength;
      vec2 acrossDir = vec2(-vFlowDir.y, vFlowDir.x);
      vec2 waterSlope = acrossDir * localSlope.x + vFlowDir * localSlope.y + slope * 0.55;
      normal = normalize(mat3(viewMatrix) * normalize(vec3(-waterSlope.x, 1.0, -waterSlope.y)));
    `)
    shader.fragmentShader = shader.fragmentShader.replace('#include <dithering_fragment>', `
      #include <dithering_fragment>
      vec3 lightDir = normalize(vec3(-0.65, 1.35, 0.60));
      vec3 viewDir = normalize(cameraPosition - vWaterWorld);
      vec3 halfDir = normalize(lightDir + viewDir);
      vec3 worldNormal = normalize(vec3(-waterSlope.x, 1.0, -waterSlope.y));
      float NdotH = max(0.0, dot(worldNormal, halfDir));
      float sunGlint = pow(NdotH, 300.0) * 8.5;
      float sunShimmer = pow(NdotH, 44.0) * 0.90;
      gl_FragColor.rgb += (vec3(1.0, 0.98, 0.92) * sunGlint + vec3(1.0, 0.90, 0.70) * sunShimmer) * (1.0 - smoothstep(0.75, 0.98, vRiverProg.x) * 0.5);

      // 动态天空与环境反射
      vec3 reflDir = reflect(-viewDir, worldNormal);
      float cosT = max(0.0, dot(worldNormal, viewDir));
      float fresnel = 0.0204 + 0.9796 * pow(1.0 - cosT, 5.0);
      vec3 reflSky = mix(vec3(0.90, 0.94, 0.98), vec3(0.26, 0.60, 0.86), clamp(reflDir.y * 1.5, 0.0, 1.0));
      gl_FragColor.rgb = mix(gl_FragColor.rgb, reflSky, fresnel * 0.58);
      float run = vRiverUV.y - uTime*.68;
      float current = fbm(vec2(vRiverUV.x*24.+2.*n,run*2.8));
      float flecks = smoothstep(.63,.83,current)*smoothstep(.45,.69,streak);
      gl_FragColor.rgb += vec3(.44,.59,.57)*flecks;
      gl_FragColor.rgb*=mix(vec3(.18,.32,.54),vec3(1.),uSky.x);
    `)
  }
  riverMat.customProgramCacheKey = () => 'terrarium-river-estuary-v1'
  const river = new THREE.Mesh(riverGeo, riverMat)
  river.name = '河流'
  river.renderOrder = 2
  group.add(river)

  // 跌水深潭开阔水面 (Plunge Pool Basin Water Surface)
  // 椭圆形深潭水面，完全填满水潭石槽，承接瀑布飞坠并顺流汇入下游沟渠
  const POOL_SEG = 36, POOL_RINGS = 8
  const poolCenter = new THREE.Vector2(-0.065, -0.160)
  const poolRx = 0.038, poolRz = 0.027
  const ppPos = [poolCenter.x, 0.2125, poolCenter.y], ppUv = [0.5, 0.5], ppFlow = [0, 1], ppProg = [0, 0], ppIdx = []
  for (let r = 1; r <= POOL_RINGS; r++) {
    const radius = r / POOL_RINGS
    for (let c = 0; c <= POOL_SEG; c++) {
      const angle = (c / POOL_SEG) * Math.PI * 2
      const x = poolCenter.x + Math.cos(angle) * poolRx * radius
      const z = poolCenter.y + Math.sin(angle) * poolRz * radius
      ppPos.push(x, 0.2125, z)
      ppUv.push(0.5 + Math.cos(angle) * 0.5 * radius, 0.5 + Math.sin(angle) * 0.5 * radius)
      ppFlow.push(0, 1)
      ppProg.push(0, 0)
      if (r === 1 && c < POOL_SEG) ppIdx.push(0, c + 2, c + 1)
      if (r > 1 && c < POOL_SEG) {
        const in_ = 1 + (r - 2) * (POOL_SEG + 1) + c
        const out_ = 1 + (r - 1) * (POOL_SEG + 1) + c
        ppIdx.push(in_, out_ + 1, out_, in_, in_ + 1, out_ + 1)
      }
    }
  }
  const poolWaterGeo = new THREE.BufferGeometry()
  poolWaterGeo.setAttribute('position', new THREE.Float32BufferAttribute(ppPos, 3))
  poolWaterGeo.setAttribute('uv', new THREE.Float32BufferAttribute(ppUv, 2))
  poolWaterGeo.setAttribute('aFlow', new THREE.Float32BufferAttribute(ppFlow, 2))
  poolWaterGeo.setAttribute('aProg', new THREE.Float32BufferAttribute(ppProg, 2))
  poolWaterGeo.setIndex(ppIdx)
  poolWaterGeo.computeVertexNormals()
  const poolWater = new THREE.Mesh(poolWaterGeo, riverMat)
  poolWater.name = '跌水深潭水面'
  poolWater.renderOrder = 2
  group.add(poolWater)

  // 山涧上游
  const HEAD_SEG = 36
  const hPos = [], hUv = [], hFlow = [], hProg = [], hIdx = []
  for (let i = 0; i <= HEAD_SEG; i++) {
    const t = i / HEAD_SEG
    const c = HEADWATER_CURVE.getPoint(t), tan = HEADWATER_CURVE.getTangent(t)
    const length = Math.max(0.0001, Math.hypot(tan.x, tan.z))
    const tx = tan.x / length, tz = tan.z / length
    const nx = -tz, nz = tx
    const half = THREE.MathUtils.lerp(0.007, 0.018, t)
    const waterY = headwaterLevelAt(c.x, c.z) - 0.029*(1-THREE.MathUtils.smoothstep(t,0.63,1))
    for (let j = 0; j <= CROSS; j++) {
      const u = j / CROSS, offset = (u - 0.5) * 2
      hPos.push(c.x + nx * half * offset, waterY, c.z + nz * half * offset)
      hUv.push(u, t * 1.4)
      hFlow.push(tx, tz)
      hProg.push(0, 0)
      if (i < HEAD_SEG && j < CROSS) {
        const a = i * (CROSS + 1) + j
        hIdx.push(a, a + 1, a + CROSS + 1, a + 1, a + CROSS + 2, a + CROSS + 1)
      }
    }
  }
  const headwaterGeo = new THREE.BufferGeometry()
  headwaterGeo.setAttribute('position', new THREE.Float32BufferAttribute(hPos, 3))
  headwaterGeo.setAttribute('uv', new THREE.Float32BufferAttribute(hUv, 2))
  headwaterGeo.setAttribute('aFlow', new THREE.Float32BufferAttribute(hFlow, 2))
  headwaterGeo.setAttribute('aProg', new THREE.Float32BufferAttribute(hProg, 2))
  headwaterGeo.setIndex(hIdx)
  headwaterGeo.computeVertexNormals()
  const headwater = new THREE.Mesh(headwaterGeo, riverMat)
  headwater.name = '山涧上游'
  headwater.renderOrder = 2
  group.add(headwater)
  const crown = new THREE.Mesh(new THREE.CircleGeometry(0.017,32),foamMat)
  crown.position.set(-0.065,0.361,-0.340)
  crown.rotation.x = -Math.PI/2
  crown.renderOrder = 4
  group.add(crown)

  // ---- 5. 湖面几何体 ----
  // Use a continuous grid through the front cutaway. A single triangle
  // across this section opens visible cracks once wave displacement is on.
  const cols=128, rows=100
  const lPos=[],lUv=[],lIdx=[]
  for(let row=0;row<=rows;row++) {
    const z=THREE.MathUtils.lerp(-LAKE.rz,LAKE.front-LAKE.z,row/rows)
    const half=LAKE.rx*Math.sqrt(Math.max(0,1-(z/LAKE.rz)**2))
    for(let col=0;col<=cols;col++) {
      const x=half*(2*col/cols-1)
      lPos.push(x,0,z)
      lUv.push(x/(2*LAKE.rx)+.5,z/(2*LAKE.rz)+.5)
      const i=row*(cols+1)+col
      if(row<rows && col<cols) lIdx.push(i,i+cols+1,i+1,i+1,i+cols+1,i+cols+2)
    }
  }
  const lakeGeo = new THREE.BufferGeometry()
  lakeGeo.setAttribute('position', new THREE.Float32BufferAttribute(lPos, 3))
  lakeGeo.setAttribute('uv', new THREE.Float32BufferAttribute(lUv, 2))
  lakeGeo.setIndex(lIdx)
  lakeGeo.computeVertexNormals()

  const ice = new THREE.Mesh(lakeGeo, mats.ice)
  ice.position.set(LAKE.x, LAKE.level, LAKE.z)
  ice.receiveShadow = true
  ice.renderOrder = 1
  ice.name = '冰面'

  const water = new THREE.Mesh(lakeGeo, mats.lakeWater)
  water.position.copy(ice.position)
  water.renderOrder = 2
  water.name = '水面'

  // ---- 6. 湖底几何体与 evanw/webgl-water 动态双频焦散投影 ----
  const bed = new THREE.Mesh(lakeGeo, mats.lakeBed)
  bed.position.set(LAKE.x, LAKE.bed - 0.002, LAKE.z)
  bed.name = '湖底'
  mats.lakeBed.onBeforeCompile = (shader) => {
    shader.uniforms.uSky=uniforms.sky
    shader.uniforms.uTime = uniforms.time
    shader.vertexShader = `varying vec3 vBedWorld;\n` + shader.vertexShader
    shader.vertexShader = shader.vertexShader.replace('#include <begin_vertex>', `
      #include <begin_vertex>
      vBedWorld = (modelMatrix * vec4(transformed, 1.0)).xyz;
    `)
    shader.fragmentShader = `uniform vec4 uSky; uniform float uTime;\nvarying vec3 vBedWorld;\n` + shader.fragmentShader
    shader.fragmentShader = shader.fragmentShader.replace('#include <dithering_fragment>', `
      #include <dithering_fragment>
      vec2 cp = vBedWorld.xz * 38.0;
      float ct = uTime * 1.15;
      vec2 cuv1 = cp + vec2(ct * 0.45, ct * 0.28);
      vec2 cuv2 = cp * 1.35 - vec2(ct * 0.32, ct * 0.44);
      vec2 cuv3 = cp * 0.74 + vec2(-ct * 0.26, ct * 0.36);
      float cc1 = sin(cuv1.x + sin(cuv1.y * 1.45)) * sin(cuv1.y + sin(cuv1.x * 1.45));
      float cc2 = sin(cuv2.x + sin(cuv2.y * 1.32)) * sin(cuv2.y + sin(cuv2.x * 1.32));
      float cc3 = sin(cuv3.x + sin(cuv3.y * 1.58)) * sin(cuv3.y + sin(cuv3.x * 1.52));
      float caustic = pow(max(0.0, 0.38 + 0.62 * (cc1 * 0.48 + cc2 * 0.32 + cc3 * 0.20)), 4.8) * 4.2;
      vec3 causticCol = vec3(0.55, 0.98, 1.0) * caustic;
      gl_FragColor.rgb += causticCol * 0.18;
      gl_FragColor.rgb*=mix(vec3(.18,.32,.54),vec3(1.),uSky.x);
    `)
  }
  mats.lakeBed.needsUpdate = true
  mats.lakeBed.customProgramCacheKey = () => 'terrarium-lakebed-caustics-v4'

  // ---- 7. 湖体前缘透亮剖面 ----
  const BOWL_SEGS = 48, BOWL_ROWS = 12
  const bp = [], buv = [], bidx = []
  for (let r = 0; r <= BOWL_ROWS; r++) {
    const v = r / BOWL_ROWS
    for (let c = 0; c <= BOWL_SEGS; c++) {
      const u = c / BOWL_SEGS
      const x = LAKE.x - LAKE_FRONT_HALF + 2 * LAKE_FRONT_HALF * u
      const cu = (x - LAKE.x) / LAKE_FRONT_HALF
      const yBottom = LAKE.level - (LAKE.level - LAKE.bed) * Math.max(0, 1.0 - cu * cu)
      const y = THREE.MathUtils.lerp(yBottom, LAKE.level, v)
      bp.push(x, y, LAKE.front)
      buv.push(u, v)
      if (r < BOWL_ROWS && c < BOWL_SEGS) {
        const i0 = r * (BOWL_SEGS + 1) + c
        const i1 = i0 + 1
        const i2 = (r + 1) * (BOWL_SEGS + 1) + c
        const i3 = i2 + 1
        bidx.push(i0, i1, i2, i1, i3, i2)
      }
    }
  }
  const frontGeo = new THREE.BufferGeometry()
  frontGeo.setAttribute('position', new THREE.Float32BufferAttribute(bp, 3))
  frontGeo.setAttribute('uv', new THREE.Float32BufferAttribute(buv, 2))
  frontGeo.setIndex(bidx)
  frontGeo.computeVertexNormals()

  const frontWaterMat = new THREE.ShaderMaterial({
    name: '湖体 · 前缘水下透光剖面',
    uniforms: { uSky: uniforms.sky, uTime: uniforms.time },
    transparent: true, depthWrite: false, side: THREE.DoubleSide,
    vertexShader: WATER_VERT,
    fragmentShader: /* glsl */`
      uniform vec4 uSky; uniform float uTime;
      varying vec2 vUv;
      #include <common>
      #include <logdepthbuf_pars_fragment>
      ${NOISE}
      void main() {
        vec2 uv = vUv;
        vec3 surfaceWater = vec3(0.035, 0.74, 0.65);
        vec3 deepWater = vec3(0.007, 0.12, 0.19);
        vec3 baseCol = mix(deepWater, surfaceWater, pow(uv.y, 0.75));

        // 斜向太阳光束 (God Rays)
        float beamCoord = uv.x * 2.8 + uv.y * 1.8 - uTime * 0.12;
        float ray1 = pow(0.5 + 0.5 * sin(beamCoord * 14.0 + fbm(uv * 8.0 + uTime * 0.08) * 3.2), 3.2);
        float ray2 = pow(0.5 + 0.5 * sin(beamCoord * 8.5 - 1.2), 2.2);
        float caustics = (ray1 * 0.68 + ray2 * 0.32) * (0.28 + uv.y * 0.72);

        float sparkle = pow(fbm(vec2(uv.x * 24.0, uv.y * 18.0 - uTime * 0.25)), 4.0) * 1.2;
        vec3 beamCol = vec3(0.65, 0.98, 1.0);
        vec3 col = baseCol * 0.67 + beamCol * (caustics * 0.22 + sparkle * 0.09);

        float topGlint = smoothstep(0.95, 1.0, uv.y) * 0.55;
        col += vec3(0.92, 1.0, 1.0) * topGlint;

        float alpha = 0.56 + caustics * 0.16 + topGlint * 0.35;
        gl_FragColor = vec4(col * mix(vec3(.12,.23,.41),vec3(1.),uSky.x), alpha);
        #include <logdepthbuf_fragment>
        #include <colorspace_fragment>
      }
    `,
  })

  const frontWater = new THREE.Mesh(frontGeo, frontWaterMat)
  frontWater.renderOrder = 3
  frontWater.name = '湖体前缘剖面'
  const frontIce = new THREE.Mesh(frontGeo, mats.ice)
  frontIce.renderOrder = 3
  frontIce.name = '冰体前缘剖面'
  group.add(bed, ice, water, frontWater, frontIce)

  // ---- 8. 物理水体着色器（参考 evanw/webgl-water 天光云影与山峦动态倒影、双频钻石高光闪耀、光线水深吸收折射） ----
  mats.lakeWater.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, {
      uSky: uniforms.sky, uTime: uniforms.time, uWind: uniforms.wind, uRipples: uniforms.ripples,
      uRain: uniforms.rain, uMoon:uniforms.moon,uSolar: { value: sun.position },
      uWaterNormal: { value: mats.lakeWater.normalMap },
      uWaveField: { value: waterField.texture },
      uLakeSize: { value: new THREE.Vector2(LAKE.rx * 2, LAKE.rz * 2) },
      uInlet: { value: new THREE.Vector2(inlet.x, inlet.z) },
    })
    shader.vertexShader = `
      uniform sampler2D uWaveField;
      uniform vec2 uLakeSize;
      varying vec3 vWaterWorld;
      varying vec2 vLakeUV;
    ` + shader.vertexShader
    shader.vertexShader = shader.vertexShader.replace('#include <begin_vertex>', `
      #include <begin_vertex>
      vLakeUV = position.xz / uLakeSize + 0.5;
      float waveHeight = texture2D(uWaveField, vLakeUV).b - 0.5;
      transformed.y += waveHeight * 0.016;
      vWaterWorld = (modelMatrix * vec4(transformed, 1.0)).xyz;
    `)
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `
      #include <common>
      uniform vec4 uSky; uniform float uTime;
      uniform float uWind;
      uniform float uRain;
      uniform vec3 uSolar,uMoon;
      uniform sampler2D uWaterNormal;
      uniform sampler2D uWaveField;
      uniform vec2 uInlet;
      varying vec3 vWaterWorld;
      varying vec2 vLakeUV;
      ${NOISE}
      ${RIPPLE_GLSL}
    `)
    shader.fragmentShader = shader.fragmentShader.replace('#include <map_fragment>', `
      #include <map_fragment>
      vec2 rippleSlope;
      float rippleFoam = rippleBand(vWaterWorld.xz, rippleSlope);

      // 边缘岸滩浪沫
      float lakeRadius = length((vLakeUV - 0.5) * 2.0);
      float shore = smoothstep(0.78, 1.0, lakeRadius);
      float shoreNoise = fbm(vLakeUV * 32.0 + vec2(uTime * 0.08, -uTime * 0.05));
      float shoreFoam = shore * smoothstep(0.54, 0.85, shoreNoise + sin(uTime * 1.5 + vLakeUV.x * 40.0) * 0.10);

      // 入水口冲击同心涟漪环
      float inletD = distance(vWaterWorld.xz, uInlet);
      float inletRing = pow(0.5 + 0.5 * sin(inletD * 180.0 - uTime * 4.5), 5.0) * exp(-inletD * 18.0);
      float inletFoam = inletRing * smoothstep(0.16, 0.0, inletD) * 0.55;

      // 真实高山清冽湖泊水色：浅水透澈碧绿 -> 深水深邃海蓝
      vec3 shallowWater = vec3(0.16, 0.94, 0.74);
      vec3 deepWater = vec3(0.016, 0.29, 0.41);
      float depthBlend = smoothstep(0.12, 0.85, 1.0 - lakeRadius);
      vec3 waterTint = mix(shallowWater, deepWater, depthBlend);

      diffuseColor.rgb = waterTint * 0.62;
      diffuseColor.rgb += vec3(0.95, 0.99, 1.0) * (shoreFoam * 0.32 + inletFoam * 0.65);
      diffuseColor.a = 0.32 + shoreFoam * 0.28;
    `)
    shader.fragmentShader = shader.fragmentShader.replace('#include <normal_fragment_maps>', `
      #include <normal_fragment_maps>
      vec2 wxz = vWaterWorld.xz;
      vec2 n0 = texture2D(uWaterNormal, wxz * 4.5 + uTime * vec2(0.025, 0.014)).xy * 2.0 - 1.0;
      vec2 n1 = texture2D(uWaterNormal, wxz.yx * 7.5 - uTime * vec2(0.018, 0.031)).xy * 2.0 - 1.0;
      vec2 simulationSlope = texture2D(uWaveField, vLakeUV).rg * 2.0 - 1.0;
      vec2 inletNormalDelta = wxz - uInlet;
      float inletNormalD = length(inletNormalDelta);
      vec2 inletSlope = (inletNormalDelta / max(inletNormalD, 0.001)) * cos(inletNormalD * 180.0 - uTime * 4.5) * exp(-inletNormalD * 18.0) * 0.026;
      vec2 rip1 = gRipple(wxz, uTime * 0.88, 0.16, 1.0);
      vec2 rip2 = gRipple(wxz + 0.08, uTime * 0.95, 0.24, 2.0);
      vec2 waterSlope = (n0 * 0.09 + n1 * 0.06) * (0.7 + uWind * 0.9)
        + (rip1 + rip2 * 0.7) * 0.038
        + rippleSlope * 0.5 + simulationSlope * 0.75 + inletSlope;
      // The same simulated impulses move the hull and refract the sky.
      waterSlope += simulationSlope * uRain * .26;
      normal = normalize(mat3(viewMatrix) * normalize(vec3(-waterSlope.x, 1.0, -waterSlope.y)));
    `)
    shader.fragmentShader = shader.fragmentShader.replace('#include <dithering_fragment>', `
      #include <dithering_fragment>
      vec3 lightDir = normalize(uSolar - vWaterWorld);
      vec3 viewDir = normalize(cameraPosition - vWaterWorld);
      vec3 halfDir = normalize(lightDir + viewDir);
      vec3 worldNormal = normalize(vec3(-waterSlope.x, 1.0, -waterSlope.y));
      float NdotH = max(0.0, dot(worldNormal, halfDir));

      // 1. 锐利钻石太阳耀斑 (Diamond Glint) 与宽域金芒
      float sunGlint = pow(NdotH, 320.0) * 9.5;
      float sunShimmer = pow(NdotH, 48.0) * 0.95;
      gl_FragColor.rgb += vec3(1.0, 0.98, 0.92) * sunGlint + vec3(1.0, 0.90, 0.70) * sunShimmer;

      // 2. 真实物理环境漫反射与动态倒影 (Evan Wallace Sky, Cloud & Mountain Reflection)
      vec3 reflDir = reflect(-viewDir, worldNormal);
      float cosT = max(0.0, dot(worldNormal, viewDir));
      float fresnel = 0.0204 + 0.9796 * pow(1.0 - cosT, 5.0);

      // 倒影天空渐变：地平线柔白暖光 -> 天顶湛蓝
      vec3 reflSky = mix(vec3(0.92, 0.94, 0.98), vec3(0.28, 0.62, 0.88), clamp(reflDir.y * 1.6, 0.0, 1.0));

      // 倒影云朵：随风飘移的柔软白云
      float cloudCoord = reflDir.y > 0.02 ? fbm(reflDir.xz / max(0.06, reflDir.y) * 2.2 + vec2(uTime * 0.035, 0.0)) : 0.0;
      reflSky = mix(reflSky, vec3(1.0, 1.0, 1.0), smoothstep(0.46, 0.76, cloudCoord) * 0.72);

      // 倒影远山与苍松：向后方山体方向的深邃暗绿倒影
      float mtnDist = smoothstep(0.0, 0.32, -reflDir.z) * (1.0 - smoothstep(0.02, 0.68, reflDir.y));
      vec3 mtnReflCol = vec3(0.05, 0.25, 0.24); // 山峦苍翠暗影
      vec3 finalReflection = mix(reflSky, mtnReflCol, mtnDist * 0.85);

      // 菲涅尔漫射与镜面反射混合
      gl_FragColor.rgb = mix(gl_FragColor.rgb, finalReflection, fresnel * 0.68);
      gl_FragColor.rgb = mix(gl_FragColor.rgb, vec3(.18,.32,.39) + reflSky*.16, .32*uRain);
      // Broken ribbons of reflected sky along the moving wave crests.
      vec2 crestUV = wxz * vec2(16., 76.) + vec2(uTime * 0.28, -uTime * 0.72);
      float crest = fbm(crestUV + waterSlope * 1.7);
      float sparkle = smoothstep(0.72,0.89,crest) * (1.0 - shore);
      gl_FragColor.rgb += vec3(0.67,0.91,0.94) * sparkle * 0.36;
      gl_FragColor.rgb += vec3(0.01,0.08,0.06) * (1.0-depthBlend);
      // Project a broken path of light down the lake from the distant source.
      if(uSky.y+uSky.z>.001){
        vec2 toEye=normalize(cameraPosition.xz-vec2(.25,.36)+vec2(.0001));
        vec2 across=vec2(toEye.y,-toEye.x);
        float source=mix(uMoon.x,uSky.w,uSky.z);
        vec2 delta=wxz-vec2(.25,.36);
        float jitter=(crest-.5)*.082+waterSlope.x*.053;
        float lateral=dot(delta,across)-(source-.25)*(.34-.61*dot(delta,toEye))+jitter;
        float stripe=exp(-lateral*lateral*470.);
        float shards=fbm(wxz*vec2(26.,178.)+vec2(.45,-.95)*uTime+waterSlope*.72);
        float path=(.19+smoothstep(.51,.79,shards)*2.3)*stripe+.085*exp(-lateral*lateral*65.);
        float facing=smoothstep(-.15,.55,dot(toEye,normalize(vec2(.25-source,.91))));
        gl_FragColor.rgb=mix(gl_FragColor.rgb,vec3(.024,.093,.185)+min(gl_FragColor.rgb,vec3(.72))*.26,1.-uSky.x);
        gl_FragColor.a=clamp(gl_FragColor.a+stripe*uSky.y*.29,0.,1.);
        gl_FragColor.rgb+=path*facing*(1.-shore)*(vec3(.44,.78,1.15)*uSky.y+vec3(1.,.49,.21)*uSky.z);
      }

    `)
  }
  mats.lakeWater.customProgramCacheKey = () => 'terrarium-water-webgl-water-11'
  mats.lakeWater.needsUpdate = true

  // ---- 9. 小木桥 ----
  const bridge = new THREE.Group()
  bridge.name = '小木桥'
  const bridgeCenter = curve.getPoint(0.35), bridgeTan = curve.getTangent(0.35)
  const bridgeLength = Math.max(0.0001, Math.hypot(bridgeTan.x, bridgeTan.z))
  const acrossX = -bridgeTan.z / bridgeLength, acrossZ = bridgeTan.x / bridgeLength
  const bx = bridgeCenter.x, bz = bridgeCenter.z
  const axisAngle = Math.atan2(-bridgeTan.x / bridgeLength, -bridgeTan.z / bridgeLength)
  const endA = heightAt(bx - acrossX * 0.034, bz - acrossZ * 0.034)
  const endB = heightAt(bx + acrossX * 0.034, bz + acrossZ * 0.034)
  const by = Math.max(endA, endB, riverLevelAt(bx, bz) + 0.012) + 0.001
  // A cambered crossing with separate stringers, dowels and rope rails.
  const randomBank = rng(355)
  const boards=[], iron=[], ropes=[]
  function addPart(parts,g,x,y,z,hex) {
    const tone=new THREE.Color(hex)
    const attr=new THREE.BufferAttribute(new Float32Array(g.attributes.position.count*3),3)
    for(let i=0;i<attr.count;i++) attr.setXYZ(i,tone.r,tone.g,tone.b)
    g.setAttribute('color',attr)
    g.translate(x,y,z)
    parts.push(g)
  }
  function assemble(parent,parts,name,roughness) {
    const mesh=new THREE.Mesh(mergeGeometries(parts),new THREE.MeshStandardMaterial({vertexColors:true,roughness}))
    mesh.name=name
    mesh.castShadow=mesh.receiveShadow=true
    parent.add(mesh)
  }
  const arch=x=>0.0045*(1-(x/0.05)**2)
  for(let i=-7;i<=7;i++) {
    const x=i*0.0068
    const plank=new THREE.BoxGeometry(0.00645,0.0026,0.037+randomBank()*0.002)
    plank.rotateZ(-3.6*x)
    addPart(boards,plank,x,arch(x),0,['#ad7545','#99633a','#c08b57','#a16e45'][(i+8)%4])
    for(const side of [-1,1]) addPart(iron,new THREE.CylinderGeometry(0.00054,0.00054,0.0005,7),x,arch(x)+0.00134,side*0.012,'#43372e')
  }
  for(const side of [-1,1]) {
    const z=side*0.016
    const beam=[]
    for(let i=-5;i<=5;i++) beam.push(new THREE.Vector3(i*0.01,arch(i*0.01)-0.003,z*0.77))
    addPart(boards,new THREE.TubeGeometry(new THREE.CatmullRomCurve3(beam),20,0.0022,7),0,0,0,'#663c21')
    for(let i=-2;i<=2;i++) {
      const x=i*0.023, y=arch(x)+0.018
      addPart(boards,new THREE.CylinderGeometry(0.0018,0.0023,0.052,9),x,y-0.023,z,'#895732')
      for(let k=0;k<3;k++) {
        const loop=new THREE.TorusGeometry(0.00195,0.00039,5,10)
        loop.rotateX(Math.PI/2)
        addPart(ropes,loop,x,y-0.0008+k*0.0008,z,'#d8b27b')
      }
      if(i===2) continue
      const points=[new THREE.Vector3(x,y,z),new THREE.Vector3(x+0.0115,arch(x+0.0115)+0.014,z),new THREE.Vector3(x+0.023,arch(x+0.023)+0.018,z)]
      addPart(ropes,new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points),12,0.00077,6),0,0,0,'#bc9861')
    }
  }
  for(const side of [-1,1]) {
    const abutment=new THREE.BoxGeometry(.012,.022,.041)
    addPart(boards,abutment,side*.046,-.012,0,'#646057')
  }
  assemble(bridge,boards,'木桥 · 桥板与承梁',0.76)
  assemble(bridge,iron,'桥钉',0.4)
  assemble(bridge,ropes,'麻绳扶手',0.92)
  bridge.position.set(bx,by-0.003,bz)
  bridge.rotation.y=axisAngle
  group.add(bridge)

  // Irregular cobbles intersect the bed, including the submerged parts.
  const cobbles=[]
  function pebble(x,y,z,r,h,depth,colors) {
    const g=new THREE.IcosahedronGeometry(1,1)
    const p=g.attributes.position
    for(let j=0;j<p.count;j++) {
      const a=p.getX(j), b=p.getY(j), c=p.getZ(j)
      const q=1+0.12*Math.sin(4*a+2*c)*Math.cos(3*b)
      p.setXYZ(j,a*r*q,b*h*q,c*depth*q)
    }
    g.computeVertexNormals()
    g.rotateY(randomBank()*6.28)
    addPart(cobbles,g,x,y,z,colors[Math.floor(randomBank()*colors.length)])
  }
  const wet=['#475756','#69726c','#70675a','#48555a','#a5997f']
  for(let i=0;i<510;i++) {
    const t=0.02+randomBank()*0.685
    const center=curve.getPoint(t), dir=curve.getTangent(t)
    const width=riverHalfWidthAt(center.z)
    const offset=(randomBank()<0.5?-1:1)*(width+0.003+randomBank()*0.021)
    const x=center.x-dir.z*offset,z=center.z+dir.x*offset
    const r=0.0015+randomBank()**3*0.0076
    pebble(x,heightAt(x,z)-r*0.16,z,r,r*0.78,r*0.85,wet)
  }
  for(let i=0;i<4;i++) {
    const t=0.205+i*0.012,c=curve.getPoint(t),d=curve.getTangent(t),off=(i-1.5)*0.013
    pebble(c.x-d.z*off,c.y-0.006,c.z+d.x*off,0.008,0.011,0.009,wet)
  }
  // Stones sit in the plunge pool rather than on the vertical faces.
  for(const side of [-1,1]) {
    for(let j=0;j<13;j++) {
      const z=-0.165+randomBank()*0.041
      const x=-0.065+side*(0.025+randomBank()*0.018)
      const r=0.004+randomBank()*0.008
      pebble(x,Math.min(0.214,heightAt(x,z)),z,r,r*0.93,r,wet)
    }
    const footX = bx+acrossX*side*0.046, footZ = bz+acrossZ*side*0.046
    for(let j=-2;j<=2;j++) {
      pebble(footX+acrossZ*j*0.009,by-0.012,footZ-acrossX*j*0.009,0.009,0.008,0.011,wet)
    }
  }
  assemble(group,cobbles,'溪岸 · 湿石与汀步',0.65)

  // ---- 11. 湖畔天然原木系缆桩与水边滩头叠石（完全去掉人工木码头，回归纯天然质朴湖岸）----
  const stakeX = 0.075, stakeZ = 0.368
  const stakeY = LAKE.level - 0.006
  const mooringStakeGeo = new THREE.CylinderGeometry(0.0035, 0.0042, 0.094, 12)
  mooringStakeGeo.rotateZ(0.03)
  mooringStakeGeo.rotateX(-0.018)
  mooringStakeGeo.translate(stakeX, stakeY - 0.026, stakeZ)
  const mooringStake = new THREE.Mesh(mooringStakeGeo, mats.boatWood)
  mooringStake.castShadow = true
  mooringStake.receiveShadow = true
  group.add(mooringStake)

  // 滩头平缓天然垫脚石（水蚀自然卵石踏石，替代生硬棱柱）
  const shoreStoneGeos = []
  const shoreStones = [
    [0.082, 0.378, 0.015, 0.006, 0.4],
    [0.096, 0.388, 0.013, 0.005, 1.9],
    [0.108, 0.372, 0.012, 0.005, 3.1],
  ]
  for (const [sx, sz, sr, sh, rot] of shoreStones) {
    const sGeo = new THREE.IcosahedronGeometry(1, 1)
    const sp = sGeo.attributes.position
    for (let k = 0; k < sp.count; k++) {
      const px = sp.getX(k), py = sp.getY(k), pz = sp.getZ(k)
      const w = 1.0 + Math.sin(px * 4.1 + rot) * 0.14 + Math.cos(pz * 3.5) * 0.10
      sp.setXYZ(k, px * sr * 1.15 * w, py * sh * 0.85 * w, pz * sr * 0.95 * w)
    }
    sGeo.computeVertexNormals()
    metricUV(sGeo, 0.4)
    sGeo.rotateY(rot)
    sGeo.translate(sx, heightAt(sx, sz) + sh * 0.18, sz)
    shoreStoneGeos.push(sGeo)
  }
  const shoreStonesMesh = new THREE.Mesh(mergeGeometries(shoreStoneGeos), mats.rock)
  shoreStonesMesh.castShadow = true
  shoreStonesMesh.receiveShadow = true
  group.add(shoreStonesMesh)

  const padSpots = [
    { x: 0.175, z: 0.315, r: 0.016, rot: 0.4 },
    { x: 0.192, z: 0.328, r: 0.014, rot: 1.8 },
    { x: 0.165, z: 0.332, r: 0.012, rot: 3.1 },
    { x: 0.180, z: 0.298, r: 0.015, rot: 5.2, hasFlower: true },
    { x: 0.208, z: 0.305, r: 0.013, rot: 2.3 },
    { x: 0.224, z: 0.318, r: 0.018, rot: 0.9, hasFlower: true },
    { x: 0.238, z: 0.335, r: 0.014, rot: 4.1 },
    { x: 0.218, z: 0.345, r: 0.011, rot: 2.8 },
    { x: 0.198, z: 0.355, r: 0.013, rot: 1.2 },
    { x: 0.142, z: 0.348, r: 0.013, rot: 3.7, hasFlower: true },
    { x: 0.128, z: 0.360, r: 0.011, rot: 0.6 },
    { x: 0.248, z: 0.295, r: 0.015, rot: 4.8 },
    { x: 0.265, z: 0.310, r: 0.012, rot: 2.1, hasFlower: true },
    { x: 0.280, z: 0.325, r: 0.010, rot: 0.5 },
  ]

  const lifeGroup = new THREE.Group()
  lifeGroup.name='湖上生境'
  group.add(lifeGroup)
  const life = createLakeLife(lifeGroup,waterField,new THREE.Vector3(stakeX,stakeY+0.016,stakeZ),padSpots)

  // ---- 15. 湖畔水生香蒲芦苇群落 (Lakeshore Cattails & Reeds) ----
  const cattailGroup = new THREE.Group()
  cattailGroup.name = '湖畔香蒲芦苇'
  const stemGeos = [], spikeGeos = []

  const cattailClusters = [
    { cx: 0.078, cz: 0.342, count: 9 },
    { cx: 0.082, cz: 0.425, count: 7 },
    { cx: 0.310, cz: 0.245, count: 8 },
  ]

  cattailClusters.forEach((cl) => {
    for (let k = 0; k < cl.count; k++) {
      const sx = cl.cx + Math.sin(k * 2.3) * 0.016
      const sz = cl.cz + Math.cos(k * 3.1) * 0.016
      const stemH = 0.038 + (k % 4) * 0.007
      const leanX = Math.sin(k * 1.7) * 0.08
      const leanZ = Math.cos(k * 2.1) * 0.08

      const stem = new THREE.CylinderGeometry(0.0008, 0.0011, stemH, 5)
      stem.rotateZ(leanX)
      stem.rotateX(leanZ)
      stem.translate(sx, LAKE.level - 0.005 + stemH / 2, sz)
      stemGeos.push(stem)

      if (k % 2 === 0) {
        const spikeH = 0.011
        const spike = new THREE.CylinderGeometry(0.0022, 0.0022, spikeH, 6)
        spike.rotateZ(leanX)
        spike.rotateX(leanZ)
        spike.translate(sx + leanX * stemH * 0.3, LAKE.level - 0.005 + stemH * 0.82, sz + leanZ * stemH * 0.3)
        spikeGeos.push(spike)
      }
    }
  })

  const stemMesh = new THREE.Mesh(mergeGeometries(stemGeos), mats.cattailStem)
  stemMesh.castShadow = true
  const spikeMesh = new THREE.Mesh(mergeGeometries(spikeGeos), mats.cattailSpike)
  spikeMesh.castShadow = true
  cattailGroup.add(stemMesh, spikeMesh)
  group.add(cattailGroup)

  function addRipple(x, z, strength = 1.8) {
    ripples[rippleCursor].set(x, z, uniforms.time.value, strength)
    rippleCursor = (rippleCursor + 1) % RIPPLE_COUNT
    if (waterField.addDrop(x,z,strength*0.55) && strength>0.5) life.startle(x,z)
    group.userData.rippleCount = ++rippleTotal
    group.userData.waterDrops = waterField.dropCount
  }

  function updateSeason(season) {
    const winter = season === 'winter'
    const autumn = season === 'autumn'

    // 1. 冬季结冰 vs 清澈活水
    ice.visible = winter
    frontIce.visible = winter
    water.visible = !winter
    frontWater.visible = !winter
    river.visible = !winter
    poolWater.visible = !winter
    headwater.visible = crown.visible = !winter

    // 2. 流动瀑布 vs 冬日冰瀑
    falls.visible = !winter
    veil.visible = !winter
    foam.visible = !winter
    shelfFoam.visible = !winter
    spray.visible = !winter
    frozenFalls.visible = winter

    // 3. 湖泊生态群落
    floatingLeaves.mesh.visible = autumn
    lifeGroup.visible = !winter
    cattailGroup.visible = !winter
  }

  function update(t, wind = 0.12, rain = 0) {
    const dt = Math.max(0, Math.min(0.06, t - lastUpdate))
    lastUpdate = t
    uniforms.time.value = t + 3.2
    uniforms.wind.value = wind
    uniforms.rain.value = THREE.MathUtils.damp(uniforms.rain.value, rain, 4.0, dt || 0.016)
    if (spray.visible) updateSpray(t + 3.2)
    if (floatingLeaves.mesh.visible) floatingLeaves.update(t)

    // 芦苇随风微晃
    if (cattailGroup.visible) {
      cattailGroup.rotation.z = Math.sin(t * 1.8) * wind * 0.04
    }

    if (water.visible && t - lastInletDrop > 0.85) {
      waterField.addDrop(inlet.x, inlet.z, 0.18)
      lastInletDrop = t
    }
    if(water.visible) waterField.update(dt,wind)
    if(lifeGroup.visible) life.update(t,dt,wind)
  }

  updateSeason('spring')
  return {
    group, updateSeason, update, addRipple,
    setSky({day,night,twilight,moon,phase},cover){
      uniforms.sky.value.set(day,night*(1-cover),twilight*(1-cover),-.625*Math.cos(phase))
      uniforms.moon.value.copy(moon)
    },
    sampleWave:waterField.sample,
    rainImpact(x,z,energy) {
      if(!water.visible || z>LAKE.front) return
      if(waterField.addDrop(x,z,energy,true)) group.userData.rainImpacts=(group.userData.rainImpacts||0)+1
    },
    dispose() { waterField.dispose() },
  }
}

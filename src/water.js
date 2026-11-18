// 水：3D 悬空飞坠瀑布（自然多股水练、柔化羽化边缘、杜绝洋葱瓶状畸变）、深切峡谷跌水深潭与险滩沟渠、参考 evanw/webgl-water 物理清透湖面（天光云影与山峦动态倒影、双频钻石高光闪耀、水深吸光折射透视湖底焦散）、冬日晶莹冰瀑、秋季河面浮叶、以及前缘透亮水体剖面。
import * as THREE from 'three'
import { merge as mergeGeometries } from './kit/geo.js'
import { metricUV } from './kit/textures.js'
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
    float rmax = mix(0.12, 0.40, h.x * h.x);
    vec2 c = mix(vec2(rmax + 0.05), vec2(0.95 - rmax), hc.xy);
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

export function createWater(mats) {
  const group = new THREE.Group()
  group.name = '瀑布与河湖'
  const ripples = Array.from({ length: RIPPLE_COUNT }, () => new THREE.Vector4(0, 0, -100, 0))
  const uniforms = {
    time: { value: 3.2 }, wind: { value: 0.12 }, ripples: { value: ripples },
    rain: { value: 0 },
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

  const FALL_COLS = 12, FALL_ROWS = 48
  const fPos = [], fUv = [], fIdx = []
  const vPos = [], vUv = []

  for (let row = 0; row <= FALL_ROWS; row++) {
    const t = row / FALL_ROWS
    const c = fallCurve.getPoint(t)
    const tan = fallCurve.getTangent(t)
    const length = Math.max(0.0001, Math.hypot(tan.x, tan.z))
    const nx = -tan.z / length, nz = tan.x / length

    // 严谨控制宽度变化：上口狭窄 (0.038m) -> 中段平顺 (0.046m) -> 跃水展开 (0.054m) -> 潭底收敛入池 (0.058m)
    const width = THREE.MathUtils.lerp(0.038, 0.058, t) * (1.0 + Math.sin(t * Math.PI) * 0.12)

    for (let col = 0; col <= FALL_COLS; col++) {
      const u = col / FALL_COLS
      const across = (u - 0.5) * 2 // [-1, 1]
      const bulge = Math.max(0, 1 - across * across)

      // 3D 柱面微拱截面
      const x = c.x + nx * across * width * 0.5
      const z = c.z + nz * across * width * 0.5 + bulge * 0.0035
      const y = c.y - bulge * 0.0010
      fPos.push(x, y, z)
      fUv.push(u, 1 - t)

      // 外层轻柔水雾帘 (向外微张 0.002m)
      const vx = c.x + nx * across * (width * 1.15) * 0.5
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
    name: '瀑布 · 自然飞流白练', uniforms: { uTime: uniforms.time },
    transparent: true, depthWrite: false, side: THREE.DoubleSide,
    vertexShader: WATER_VERT,
    fragmentShader: /* glsl */`
      uniform float uTime;
      varying vec2 vUv;
      #include <common>
      #include <logdepthbuf_pars_fragment>
      ${NOISE}
      void main() {
        vec2 uv = vUv;
        float flow = uv.y * 4.6 + uTime * 2.8;

        // 纵向多股缕缕白练 (Braided Water Chutes)
        float strands = pow(0.5 + 0.5 * sin(uv.x * 42.0 + fbm(vec2(uv.x * 8.0, flow * 1.4)) * 5.2), 3.0);
        float bodyNoise = fbm(vec2(uv.x * 12.0, flow * 2.2));
        float aerated = strands * 0.65 + bodyNoise * 0.35;

        // 柔和羽化边缘 (Soft Natural Edge Falloff)：保持宽阔丰满的白水帘面，两侧自然羽化
        float edge = smoothstep(0.0, 0.12, uv.x) * (1.0 - smoothstep(0.88, 1.0, uv.x));
        edge = pow(edge, 0.75);

        // 清澈高山雪水 -> 充气湍急白水
        vec3 waterTint = vec3(0.24, 0.72, 0.82);
        vec3 pureWhite = vec3(0.96, 0.98, 1.0);
        vec3 col = mix(waterTint, pureWhite, 0.35 + aerated * 0.65);

        float alpha = edge * (0.35 + aerated * 0.55);
        gl_FragColor = vec4(col, alpha);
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
    name: '瀑布 · 飘逸飞溅水纱', uniforms: { uTime: uniforms.time },
    transparent: true, depthWrite: false, side: THREE.DoubleSide,
    vertexShader: WATER_VERT,
    fragmentShader: /* glsl */`
      uniform float uTime;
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
        gl_FragColor = vec4(mistCol, alpha);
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
    name: '瀑布 · 中阶撞击白沫', uniforms: { uTime: uniforms.time },
    transparent: true, depthWrite: false, vertexShader: WATER_VERT,
    fragmentShader: /* glsl */`
      uniform float uTime;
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
        gl_FragColor = vec4(col, alpha);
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
    name: '瀑布 · 潭底沸腾白沫', uniforms: { uTime: uniforms.time },
    transparent: true, depthWrite: false, vertexShader: WATER_VERT,
    fragmentShader: /* glsl */`
      uniform float uTime;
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
        float alpha = ring * (0.16 + n * 0.28 + travelling * 0.28 + center * 0.32);
        gl_FragColor = vec4(col, alpha);
        #include <logdepthbuf_fragment>
        #include <colorspace_fragment>
      }
    `,
  })
  const foam = new THREE.Mesh(new THREE.CircleGeometry(0.046, 36), foamMat)
  foam.rotation.x = -Math.PI / 2
  foam.scale.set(1.0, 1.15, 1)
  foam.position.set(fallImpact.x, 0.213, fallImpact.y)
  foam.renderOrder = 3
  group.add(foam)

  // 飞溅水雾蒸腾粒子
  const SPRAY_COUNT = 36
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
    name: '瀑布 · 弥散水雾', color: '#E4F4F8', size: 0.006,
    map: mats.snowflake.map, transparent: true, opacity: 0.45,
    depthWrite: false, alphaTest: 0.025, sizeAttenuation: true,
  })
  const spray = new THREE.Points(sprayGeo, sprayMat)
  spray.name = '瀑布飞散水雾'
  spray.renderOrder = 4
  group.add(spray)

  function updateSpray(t) {
    for (let i = 0; i < SPRAY_COUNT; i++) {
      const seed = spraySeeds[i]
      const phase = (seed.phase + t * 0.75) % 1
      const radius = phase * 0.026 * seed.energy
      const cx = seed.isShelf ? -0.064 : fallImpact.x
      const cy = seed.isShelf ? 0.266 : 0.214
      const cz = seed.isShelf ? -0.230 : fallImpact.y
      sprayPositions[i * 3] = cx + Math.cos(seed.angle) * radius
      sprayPositions[i * 3 + 1] = cy + 0.003 + Math.sin(phase * Math.PI) * 0.020 * seed.energy
      sprayPositions[i * 3 + 2] = cz + Math.sin(seed.angle) * radius * 0.70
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
    const half = riverHalfWidthAt(c.z) * 1.02 * fanMultiplier

    // 水面高程平滑无缝收敛至湖面标高 LAKE.level
    const rawWaterY = riverLevelAt(c.x, c.z)
    const waterY = THREE.MathUtils.lerp(rawWaterY, LAKE.level, Math.pow(estuaryT, 1.3))

    for (let j = 0; j <= CROSS; j++) {
      const u = j / CROSS
      const offset = (u - 0.5) * 2 // [-1, 1]

      // 真实河口抛物线圆润水舌 (Parabolic Curved Tongue Lip)：彻底告别横截面直切方方正正的硬边！
      // 中心水流向前拱出舒展，两侧平顺贴合两岸
      const centerForward = (1.0 - offset * offset) * (0.008 + estuaryT * 0.038)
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
  riverMat.roughness = 0.015
  riverMat.metalness = 0.0
  riverMat.clearcoat = 1.0
  riverMat.clearcoatRoughness = 0.02
  riverMat.ior = 1.333
  riverMat.normalMap = mats.lakeWater.normalMap
  riverMat.normalScale = new THREE.Vector2(0.20, 0.20)
  riverMat.side = THREE.DoubleSide
  riverMat.depthWrite = false
  riverMat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, {
      uTime: uniforms.time, uWind: uniforms.wind, uRipples: uniforms.ripples,
      uWaterNormal: { value: mats.lakeWater.normalMap },
      uFallImpact: { value: fallImpact },
    })
    shader.vertexShader = `
      uniform float uTime;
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
      uniform float uTime;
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
      float whiteWater = (smoothstep(0.66, 0.88, streak) * 0.22 + bankFoam * 0.30 + impact * 0.50) * rapidsDamp
        + rippleFoam * 0.50;

      // 河口三角洲汇流微澜与柔白汇水环 (Estuary Confluence Flow)
      float mouthWave = pow(0.5 + 0.5 * sin(t * 28.0 - uTime * 3.4), 4.0)
        * smoothstep(0.55, 0.78, t) * (1.0 - smoothstep(0.85, 0.98, t)) * (1.0 - across * across);
      float mouthFoam = mouthWave * 0.20;

      // 严格对标 lakeWater 的湖水色彩基调（浅水清透翡翠青 -> 深邃湖水海蓝宝石）
      vec3 shallowWater = vec3(0.14, 0.76, 0.86);
      vec3 deepWater = vec3(0.04, 0.42, 0.56);
      float lakeBlend = smoothstep(0.42, 0.90, t);
      vec3 waterTint = mix(shallowWater, deepWater, lakeBlend * 0.65);

      // 与 lakeWater 相同的 0.18 漫射强度系数，达到无缝色彩融合
      diffuseColor.rgb = waterTint * 0.18;
      diffuseColor.rgb += vec3(0.92, 0.98, 1.0) * (clamp(whiteWater, 0.0, 0.68) + mouthFoam);

      // 真实无缝羽化融合 (Seamless Alpha Dissolve into Lake Basin)：
      // 在河口处平缓过渡为完全透明，使河流几何体在汇入湖面时完全隐形并被湖水与湖底焦散自然承接
      float alphaFade = 1.0 - smoothstep(0.68, 0.98, t);
      float baseAlpha = mix(0.35, 0.26, lakeBlend);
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
      gl_FragColor.rgb = mix(gl_FragColor.rgb, reflSky, fresnel * 0.75);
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
  const poolRx = 0.046, poolRz = 0.042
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
    const waterY = headwaterLevelAt(c.x, c.z)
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

  // ---- 5. 湖面几何体 ----
  const LAKE_ARC = 128, LAKE_RINGS = 24
  const theta = Math.asin((LAKE.front - LAKE.z) / LAKE.rz)
  const startAngle = Math.PI - theta, endAngle = Math.PI * 2 + theta
  const lPos = [0, 0, 0], lUv = [0.5, 0.5], lIdx = []
  for (let ring = 1; ring <= LAKE_RINGS; ring++) {
    const radius = ring / LAKE_RINGS
    for (let j = 0; j <= LAKE_ARC; j++) {
      const angle = THREE.MathUtils.lerp(startAngle, endAngle, j / LAKE_ARC)
      const x = Math.cos(angle) * LAKE.rx * radius
      const z = Math.sin(angle) * LAKE.rz * radius
      lPos.push(x, 0, z)
      lUv.push(x / (LAKE.rx * 2) + 0.5, z / (LAKE.rz * 2) + 0.5)
      if (ring === 1 && j < LAKE_ARC) lIdx.push(0, 1 + j + 1, 1 + j)
      if (ring > 1 && j < LAKE_ARC) {
        const inner = 1 + (ring - 2) * (LAKE_ARC + 1) + j
        const outer = 1 + (ring - 1) * (LAKE_ARC + 1) + j
        lIdx.push(inner, outer + 1, outer, inner, inner + 1, outer + 1)
      }
    }
  }
  const lastRingStart = 1 + (LAKE_RINGS - 1) * (LAKE_ARC + 1)
  lIdx.push(0, lastRingStart, lastRingStart + LAKE_ARC)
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
  bed.position.set(LAKE.x, LAKE.bed, LAKE.z)
  bed.name = '湖底'
  mats.lakeBed.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = uniforms.time
    shader.vertexShader = `varying vec3 vBedWorld;\n` + shader.vertexShader
    shader.vertexShader = shader.vertexShader.replace('#include <begin_vertex>', `
      #include <begin_vertex>
      vBedWorld = (modelMatrix * vec4(transformed, 1.0)).xyz;
    `)
    shader.fragmentShader = `uniform float uTime;\nvarying vec3 vBedWorld;\n` + shader.fragmentShader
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
      gl_FragColor.rgb += causticCol * 0.95;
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
    uniforms: { uTime: uniforms.time },
    transparent: true, depthWrite: false, side: THREE.DoubleSide,
    vertexShader: WATER_VERT,
    fragmentShader: /* glsl */`
      uniform float uTime;
      varying vec2 vUv;
      #include <common>
      #include <logdepthbuf_pars_fragment>
      ${NOISE}
      void main() {
        vec2 uv = vUv;
        vec3 surfaceWater = vec3(0.18, 0.74, 0.88);
        vec3 deepWater = vec3(0.04, 0.28, 0.40);
        vec3 baseCol = mix(deepWater, surfaceWater, pow(uv.y, 0.75));

        // 斜向太阳光束 (God Rays)
        float beamCoord = uv.x * 2.8 + uv.y * 1.8 - uTime * 0.12;
        float ray1 = pow(0.5 + 0.5 * sin(beamCoord * 14.0 + fbm(uv * 8.0 + uTime * 0.08) * 3.2), 3.2);
        float ray2 = pow(0.5 + 0.5 * sin(beamCoord * 8.5 - 1.2), 2.2);
        float caustics = (ray1 * 0.68 + ray2 * 0.32) * (0.28 + uv.y * 0.72);

        float sparkle = pow(fbm(vec2(uv.x * 24.0, uv.y * 18.0 - uTime * 0.25)), 4.0) * 1.2;
        vec3 beamCol = vec3(0.65, 0.98, 1.0);
        vec3 col = baseCol * 0.40 + beamCol * (caustics * 0.65 + sparkle * 0.20);

        float topGlint = smoothstep(0.95, 1.0, uv.y) * 0.55;
        col += vec3(0.92, 1.0, 1.0) * topGlint;

        float alpha = 0.16 + caustics * 0.26 + topGlint * 0.35;
        gl_FragColor = vec4(col, alpha);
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
      uTime: uniforms.time, uWind: uniforms.wind, uRipples: uniforms.ripples,
      uRain: uniforms.rain,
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
      uniform float uTime;
      uniform float uWind;
      uniform float uRain;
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
      vec3 shallowWater = vec3(0.20, 0.86, 0.92);
      vec3 deepWater = vec3(0.06, 0.52, 0.68);
      float depthBlend = smoothstep(0.12, 0.85, 1.0 - lakeRadius);
      vec3 waterTint = mix(shallowWater, deepWater, depthBlend);

      diffuseColor.rgb = waterTint * 0.42;
      diffuseColor.rgb += vec3(0.95, 0.99, 1.0) * (shoreFoam * 0.32 + inletFoam * 0.65);
      diffuseColor.a = 0.32;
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
      if (uRain > 0.01) {
        float rainPatter = sin(wxz.x * 190.0 + uTime * 28.0) * cos(wxz.y * 190.0 - uTime * 24.0) * 0.018 * uRain;
        waterSlope += vec2(rainPatter, rainPatter);
      }
      normal = normalize(mat3(viewMatrix) * normalize(vec3(-waterSlope.x, 1.0, -waterSlope.y)));
    `)
    shader.fragmentShader = shader.fragmentShader.replace('#include <dithering_fragment>', `
      #include <dithering_fragment>
      vec3 lightDir = normalize(vec3(-0.65, 1.35, 0.60));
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
      float mtnDist = smoothstep(0.0, 0.32, -reflDir.z) * smoothstep(0.68, 0.02, reflDir.y);
      vec3 mtnReflCol = vec3(0.08, 0.15, 0.11); // 山峦苍翠暗影
      vec3 finalReflection = mix(reflSky, mtnReflCol, mtnDist * 0.85);

      // 菲涅尔漫射与镜面反射混合
      gl_FragColor.rgb = mix(gl_FragColor.rgb, finalReflection, fresnel * 0.82);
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
  const plankGeos = []
  for (let i = 0; i < 9; i++) {
    const g = new THREE.BoxGeometry(0.008, 0.0035, 0.038)
    g.translate((i - 4) * 0.0075, Math.sin((i / 8) * Math.PI) * 0.004, 0)
    plankGeos.push(g)
  }
  for (const side of [-1, 1]) {
    const rail = new THREE.BoxGeometry(0.068, 0.003, 0.003)
    rail.translate(0, 0.017, side * 0.017)
    plankGeos.push(rail)
    for (const px of [-0.028, 0, 0.028]) {
      // 桥桩深插入两岸地质泥土中，告别悬空错觉
      const post = new THREE.BoxGeometry(0.0032, 0.038, 0.0032)
      post.translate(px, 0.001, side * 0.017)
      plankGeos.push(post)
    }
    // 两端石基墩 (Stone Abutments)
    for (const px of [-0.028, 0.028]) {
      const stoneFoot = new THREE.BoxGeometry(0.007, 0.016, 0.007)
      stoneFoot.translate(px, -0.010, side * 0.017)
      plankGeos.push(stoneFoot)
    }
  }
  const bridgeGeo = mergeGeometries(plankGeos)
  metricUV(bridgeGeo, 0.2, { along: 'x' })
  const bridgeMesh = new THREE.Mesh(bridgeGeo, mats.cabinRoof)
  bridgeMesh.castShadow = true
  bridgeMesh.receiveShadow = true
  bridge.add(bridgeMesh)
  bridge.position.set(bx, by, bz)
  bridge.rotation.y = axisAngle
  group.add(bridge)

  // ---- 10. 溪流踏水石（图二标志性视觉：在溪流浅滩处错落横跨的天然扁圆踏石）----
  const stoneGeos = []
  const stoneSpots = [
    [-0.015, -0.035, 0.016, 0.013],
    [0.005, -0.015, 0.018, 0.014],
    [0.025, 0.005, 0.017, 0.013],
    [0.045, 0.025, 0.015, 0.012],
  ]
  for (const [sx, sz, rx, rz] of stoneSpots) {
    const sy = riverLevelAt(sx, sz) + 0.003
    const sGeo = new THREE.CylinderGeometry(rx, rx * 1.15, 0.012, 12)
    sGeo.scale(1, 0.75, rz / rx)
    sGeo.translate(sx, sy, sz)
    stoneGeos.push(sGeo)
  }
  const steppingStonesMesh = new THREE.Mesh(mergeGeometries(stoneGeos), mats.stone)
  steppingStonesMesh.name = '溪流踏水石'
  steppingStonesMesh.castShadow = true
  steppingStonesMesh.receiveShadow = true
  group.add(steppingStonesMesh)

  // ---- 11. 湖畔天然原木系缆桩与水边滩头叠石（完全去掉人工木码头，回归纯天然质朴湖岸）----
  const stakeX = 0.075, stakeZ = 0.368
  const stakeY = heightAt(stakeX, stakeZ)
  const mooringStakeGeo = new THREE.CylinderGeometry(0.0035, 0.0042, 0.024, 7)
  mooringStakeGeo.rotateZ(0.12)
  mooringStakeGeo.rotateX(-0.08)
  mooringStakeGeo.translate(stakeX, stakeY + 0.009, stakeZ)
  const mooringStake = new THREE.Mesh(mooringStakeGeo, mats.cabinRoof)
  mooringStake.castShadow = true
  mooringStake.receiveShadow = true
  group.add(mooringStake)

  // 滩头平缓天然垫脚石（小径通向水边的自然石阶）
  const shoreStoneGeos = []
  const shoreStones = [
    [0.082, 0.378, 0.016, 0.006],
    [0.096, 0.388, 0.014, 0.005],
    [0.108, 0.372, 0.013, 0.005],
  ]
  for (const [sx, sz, sr, sh] of shoreStones) {
    const sGeo = new THREE.CylinderGeometry(sr, sr * 1.15, sh, 7)
    sGeo.translate(sx, heightAt(sx, sz) + sh * 0.25, sz)
    shoreStoneGeos.push(sGeo)
  }
  const shoreStonesMesh = new THREE.Mesh(mergeGeometries(shoreStoneGeos), mats.stone)
  shoreStonesMesh.castShadow = true
  shoreStonesMesh.receiveShadow = true
  group.add(shoreStonesMesh)

  // ---- 12. 经典手作原木手划木舟（Dory/Rowboat，含凹陷船舱、横座板、双木桨与系缆）----
  const boatGroup = new THREE.Group()
  boatGroup.name = '湖面小木舟'
  const boatHullGeos = [], boatRibGeos = [], boatOarGeos = [], boatIronGeos = []

  const BL = 0.078, BW = 0.032, BH = 0.015
  // 1. 船底弧板与龙骨
  const keel = new THREE.BoxGeometry(BL, 0.004, 0.005)
  keel.translate(0, -0.004, 0)
  boatHullGeos.push(keel)

  // 船底板（前窄中宽后收拢）
  const bottomPlank = new THREE.BoxGeometry(BL * 0.90, 0.003, BW * 0.65)
  bottomPlank.translate(0, -0.002, 0)
  boatHullGeos.push(bottomPlank)

  // 2. 左右两侧带外倾弧度的搭接舷板 (Flared Gunwale Strakes)
  const numStrakes = 4
  for (const side of [-1, 1]) {
    for (let k = 0; k < numStrakes; k++) {
      const sy = (k + 0.5) * (BH / numStrakes)
      const sw = BW * (0.35 + (k / numStrakes) * 0.65)
      const strake = new THREE.BoxGeometry(BL * (0.96 - k * 0.04), BH / numStrakes + 0.001, 0.0022)
      strake.rotateX(side * 0.22)
      strake.translate(0, sy, side * (sw / 2))
      boatHullGeos.push(strake)
    }
  }

  // 3. 尖削上翘的船首柱 (Bow Cutwater Stem)
  const bowStem = new THREE.BoxGeometry(0.004, BH * 1.35, 0.004)
  bowStem.rotateZ(-0.35)
  bowStem.translate(BL / 2 + 0.002, BH * 0.55, 0)
  boatHullGeos.push(bowStem)

  // 4. 船尾后视平板 (Flat Transom Stern)
  const transom = new THREE.BoxGeometry(0.003, BH * 1.05, BW * 0.82)
  transom.rotateZ(0.18)
  transom.translate(-BL / 2 + 0.001, BH * 0.50, 0)
  boatHullGeos.push(transom)

  // 5. 船舱内三道横座板 (Thwarts: 船首三角板、中席划桨座、船尾座)
  const bowThwart = new THREE.BoxGeometry(0.014, 0.003, BW * 0.42)
  bowThwart.translate(BL * 0.32, BH * 0.62, 0)
  boatRibGeos.push(bowThwart)
  const midThwart = new THREE.BoxGeometry(0.012, 0.003, BW * 0.86)
  midThwart.translate(0.002, BH * 0.50, 0)
  boatRibGeos.push(midThwart)
  const sternThwart = new THREE.BoxGeometry(0.013, 0.003, BW * 0.68)
  sternThwart.translate(-BL * 0.34, BH * 0.60, 0)
  boatRibGeos.push(sternThwart)

  // 舱内肋骨加强肋 (Internal Ribs)
  for (const rx of [-BL * 0.18, BL * 0.18]) {
    const rib = new THREE.BoxGeometry(0.003, BH * 0.70, BW * 0.80)
    rib.translate(rx, BH * 0.35, 0)
    boatRibGeos.push(rib)
  }

  // 6. 左右两侧铸铁桨叉 (Rowlocks / Oarlocks)
  for (const side of [-1, 1]) {
    const lock = new THREE.CylinderGeometry(0.0012, 0.0012, 0.006, 6)
    lock.translate(0.002, BH + 0.003, side * (BW * 0.50 + 0.001))
    boatIronGeos.push(lock)
  }

  // 7. 两支精雕木质船桨 (Carved Wooden Oars)
  const oar1Shaft = new THREE.CylinderGeometry(0.0012, 0.0012, 0.056, 6)
  oar1Shaft.rotateZ(0.75)
  oar1Shaft.rotateX(0.25)
  oar1Shaft.translate(-0.008, BH * 0.75, -BW * 0.45)
  boatOarGeos.push(oar1Shaft)
  const oar1Blade = new THREE.BoxGeometry(0.015, 0.0015, 0.006)
  oar1Blade.rotateZ(0.75)
  oar1Blade.rotateX(0.25)
  oar1Blade.translate(-0.026, BH * 0.48, -BW * 0.55)
  boatOarGeos.push(oar1Blade)

  const oar2Shaft = new THREE.CylinderGeometry(0.0012, 0.0012, 0.054, 6)
  oar2Shaft.rotateZ(1.57)
  oar2Shaft.rotateY(0.18)
  oar2Shaft.translate(-0.005, BH * 0.65, BW * 0.18)
  boatOarGeos.push(oar2Shaft)
  const oar2Blade = new THREE.BoxGeometry(0.015, 0.0015, 0.006)
  oar2Blade.rotateZ(1.57)
  oar2Blade.rotateY(0.18)
  oar2Blade.translate(-0.028, BH * 0.65, BW * 0.22)
  boatOarGeos.push(oar2Blade)

  // 船艏铁环 (Bow Mooring Eyelet)
  const eyelet = new THREE.TorusGeometry(0.0025, 0.0008, 6, 12)
  eyelet.rotateY(Math.PI / 2)
  eyelet.translate(BL / 2 + 0.006, BH * 0.55, 0)
  boatIronGeos.push(eyelet)

  const boatHullMesh = new THREE.Mesh(mergeGeometries(boatHullGeos), mats.boatWood)
  boatHullMesh.castShadow = true
  boatHullMesh.receiveShadow = true
  const boatRibMesh = new THREE.Mesh(mergeGeometries(boatRibGeos), mats.boatInterior)
  boatRibMesh.castShadow = true
  const boatOarMesh = new THREE.Mesh(mergeGeometries(boatOarGeos), mats.boatOar)
  boatOarMesh.castShadow = true
  const boatIronMesh = new THREE.Mesh(mergeGeometries(boatIronGeos), mats.ironHardware)

  const boatContainer = new THREE.Group()
  boatContainer.name = '船体主容器'
  boatContainer.add(boatHullMesh, boatRibMesh, boatOarMesh, boatIronMesh)
  const boatBaseX = 0.138, boatBaseZ = 0.388, boatRot = 2.96
  boatContainer.position.set(boatBaseX, LAKE.level - 0.002, boatBaseZ)
  boatContainer.rotation.y = boatRot
  boatGroup.add(boatContainer)

  // 8. 真实悬垂系泊缆绳 (Catenary Mooring Painter Line)
  // 从船艏铁环自然弧度垂吊并系于岸边原木木桩上
  const bowX = boatBaseX + (BL / 2 + 0.006) * Math.cos(boatRot)
  const bowZ = boatBaseZ - (BL / 2 + 0.006) * Math.sin(boatRot)
  const ropeCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(bowX, LAKE.level + 0.006, bowZ),
    new THREE.Vector3((bowX + stakeX) * 0.5, LAKE.level + 0.003, (bowZ + stakeZ) * 0.5),
    new THREE.Vector3(stakeX, stakeY + 0.016, stakeZ),
  ])
  const ropeGeo = new THREE.TubeGeometry(ropeCurve, 16, 0.0012, 6, false)
  const ropeMesh = new THREE.Mesh(ropeGeo, mats.rope)
  ropeMesh.castShadow = true
  boatGroup.add(ropeMesh)

  group.add(boatGroup)

  // ---- 13. 栩栩如生的清澈灵动游鱼群 (高山彩斑鳟与金鳞锦鲤，S型摇尾游弋) ----
  const fishGroup = new THREE.Group()
  fishGroup.name = '湖中游鱼'

  function createFishGeometry() {
    const bodyPts = []
    const numPts = 10
    for (let i = 0; i <= numPts; i++) {
      const u = i / numPts
      const x = (u - 0.5) * 0.018
      const r = Math.sin(u * Math.PI) * 0.0032 * (u < 0.4 ? 1.0 : (1.0 - (u - 0.4) * 0.5))
      bodyPts.push(new THREE.Vector2(r, x))
    }
    const bodyGeo = new THREE.LatheGeometry(bodyPts, 10)
    bodyGeo.rotateZ(Math.PI / 2)
    bodyGeo.scale(1.0, 1.15, 0.58)

    const dFinShape = new THREE.Shape()
    dFinShape.moveTo(-0.004, 0.002)
    dFinShape.lineTo(-0.001, 0.0065)
    dFinShape.lineTo(0.003, 0.0025)
    dFinShape.closePath()
    const dFinGeo = new THREE.ExtrudeGeometry(dFinShape, { depth: 0.0006, bevelEnabled: false })
    dFinGeo.translate(0, 0, -0.0003)

    const pFinGeos = []
    for (const s of [-1, 1]) {
      const pShape = new THREE.Shape()
      pShape.moveTo(0, 0)
      pShape.lineTo(-0.005, -0.002)
      pShape.lineTo(-0.003, -0.004)
      pShape.closePath()
      const pFin = new THREE.ExtrudeGeometry(pShape, { depth: 0.0004, bevelEnabled: false })
      pFin.rotateX(s * 0.45)
      pFin.translate(0.003, -0.001, s * 0.0025)
      pFinGeos.push(pFin)
    }

    const mergedHeadGeo = mergeGeometries([bodyGeo, dFinGeo, ...pFinGeos])

    const tailPeduncle = new THREE.BoxGeometry(0.006, 0.0035, 0.0016)
    tailPeduncle.translate(-0.003, 0, 0)

    const cFinShape = new THREE.Shape()
    cFinShape.moveTo(0, 0.001)
    cFinShape.lineTo(-0.007, 0.0055)
    cFinShape.lineTo(-0.005, 0.0)
    cFinShape.lineTo(-0.007, -0.0055)
    cFinShape.lineTo(0, -0.001)
    cFinShape.closePath()
    const cFinGeo = new THREE.ExtrudeGeometry(cFinShape, { depth: 0.0005, bevelEnabled: false })
    cFinGeo.translate(-0.006, 0, -0.00025)

    const mergedTailGeo = mergeGeometries([tailPeduncle, cFinGeo])
    return { headGeo: mergedHeadGeo, tailGeo: mergedTailGeo }
  }

  const fishGeos = createFishGeometry()
  const fishList = []
  const fishConfigs = [
    { type: 'trout', cx: 0.28, cz: 0.44, rx: 0.075, rz: 0.055, sp: 0.55, ph: 0.0, depth: 0.024, scale: 1.15 },
    { type: 'trout', cx: 0.24, cz: 0.46, rx: 0.060, rz: 0.045, sp: 0.65, ph: 1.8, depth: 0.032, scale: 0.95 },
    { type: 'trout', cx: 0.33, cz: 0.41, rx: 0.070, rz: 0.060, sp: 0.50, ph: 3.2, depth: 0.020, scale: 1.05 },
    { type: 'trout', cx: 0.20, cz: 0.42, rx: 0.050, rz: 0.040, sp: 0.70, ph: 4.6, depth: 0.028, scale: 0.85 },
    { type: 'koi', cx: 0.26, cz: 0.35, rx: 0.065, rz: 0.048, sp: 0.48, ph: 0.9, depth: 0.018, scale: 1.25 },
    { type: 'koi', cx: 0.30, cz: 0.37, rx: 0.055, rz: 0.050, sp: 0.58, ph: 2.7, depth: 0.022, scale: 1.00 },
    { type: 'koi', cx: 0.22, cz: 0.38, rx: 0.045, rz: 0.038, sp: 0.62, ph: 5.1, depth: 0.016, scale: 0.90 },
  ]

  fishConfigs.forEach((cfg, idx) => {
    const fMat = cfg.type === 'trout' ? mats.fishTrout : mats.fishKoi
    const fGroup = new THREE.Group()
    fGroup.name = `鱼_${cfg.type}_${idx}`

    const headMesh = new THREE.Mesh(fishGeos.headGeo, fMat)
    headMesh.castShadow = true
    fGroup.add(headMesh)

    const tailMesh = new THREE.Mesh(fishGeos.tailGeo, fMat)
    tailMesh.position.set(-0.008, 0, 0)
    tailMesh.castShadow = true
    fGroup.add(tailMesh)

    fGroup.scale.setScalar(cfg.scale)
    fishGroup.add(fGroup)
    fishList.push({ group: fGroup, tail: tailMesh, head: headMesh, ...cfg })
  })
  group.add(fishGroup)

  // ---- 14. 湖面生机盎然的睡莲群落与盛开睡莲花 (Water Lily Pads & Blossoms) ----
  const lilyGroup = new THREE.Group()
  lilyGroup.name = '湖面睡莲群'
  const lilyPadGeos = [], lilyFlowerGeos = [], lilyStamenGeos = []

  function createLilyPadShape(radius) {
    const shape = new THREE.Shape()
    const startAngle = 0.22, endAngle = Math.PI * 2 - 0.22
    shape.moveTo(0, 0)
    shape.absarc(0, 0, radius, startAngle, endAngle, false)
    shape.closePath()
    return shape
  }

  function buildLilyFlower(x, z, rot) {
    const numPetals = 8
    for (let tier = 0; tier < 2; tier++) {
      const pLen = 0.0048 - tier * 0.0010
      const pW = 0.0018
      const tilt = 0.35 + tier * 0.25
      for (let p = 0; p < numPetals; p++) {
        const ang = rot + (p / numPetals) * Math.PI * 2 + tier * (Math.PI / numPetals)
        const petal = new THREE.BoxGeometry(pLen, 0.0006, pW)
        petal.rotateZ(tilt)
        petal.rotateY(ang)
        petal.translate(x + Math.cos(ang) * 0.0012, LAKE.level + 0.0022 + tier * 0.0008, z + Math.sin(ang) * 0.0012)
        lilyFlowerGeos.push(petal)
      }
    }
    const stamen = new THREE.CylinderGeometry(0.0015, 0.0012, 0.0015, 6)
    stamen.translate(x, LAKE.level + 0.0032, z)
    lilyStamenGeos.push(stamen)
  }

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

  padSpots.forEach((spot) => {
    const padShape = createLilyPadShape(spot.r)
    const padGeo = new THREE.ShapeGeometry(padShape)
    padGeo.rotateX(-Math.PI / 2)
    padGeo.rotateY(spot.rot)
    padGeo.translate(spot.x, LAKE.level + 0.0006, spot.z)
    lilyPadGeos.push(padGeo)

    if (spot.hasFlower) {
      buildLilyFlower(spot.x, spot.z, spot.rot + 0.3)
    }
  })

  const lilyPadMesh = new THREE.Mesh(mergeGeometries(lilyPadGeos), mats.lilyPad)
  lilyPadMesh.receiveShadow = true
  lilyGroup.add(lilyPadMesh)

  if (lilyFlowerGeos.length > 0) {
    const lilyFlowerMesh = new THREE.Mesh(mergeGeometries(lilyFlowerGeos), mats.lilyFlower)
    lilyFlowerMesh.castShadow = true
    const lilyStamenMesh = new THREE.Mesh(mergeGeometries(lilyStamenGeos), mats.windowGlow)
    lilyGroup.add(lilyFlowerMesh, lilyStamenMesh)
  }
  group.add(lilyGroup)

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
    waterField.addDrop(x, z, strength * 0.35)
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
    headwater.visible = !winter

    // 2. 流动瀑布 vs 冬日冰瀑
    falls.visible = !winter
    veil.visible = !winter
    foam.visible = !winter
    shelfFoam.visible = !winter
    spray.visible = !winter
    frozenFalls.visible = winter

    // 3. 湖泊生态群落
    floatingLeaves.mesh.visible = autumn
    fishGroup.visible = !winter
    boatGroup.visible = !winter
    lilyGroup.visible = !winter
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

    // 灵动游鱼真实游弋动画：切线转向与鱼身/鱼尾 S 型摆动
    if (fishGroup.visible) {
      fishList.forEach((f) => {
        const ang = t * f.sp + f.ph
        const fx = f.cx + Math.cos(ang) * f.rx
        const fz = f.cz + Math.sin(ang) * f.rz
        const vx = -Math.sin(ang) * f.rx * f.sp
        const vz = Math.cos(ang) * f.rz * f.sp
        const heading = Math.atan2(-vz, vx)
        const fy = LAKE.level - f.depth + Math.sin(t * 1.6 + f.ph) * 0.0025

        f.group.position.set(fx, fy, fz)
        f.group.rotation.y = heading
        f.group.rotation.z = Math.sin(t * 2.2 + f.ph) * 0.08

        const tailFreq = 6.5 + f.sp * 2.8
        f.tail.rotation.y = Math.sin(t * tailFreq + f.ph) * 0.42
        f.head.rotation.y = Math.sin(t * tailFreq + f.ph + Math.PI) * 0.08
      })
    }

    // 手划小舟浮水微动与横摇
    if (boatGroup.visible) {
      boatContainer.position.y = LAKE.level - 0.002 + Math.sin(t * 1.5) * 0.0016
      boatContainer.rotation.z = Math.sin(t * 1.2) * 0.024
      boatContainer.rotation.x = Math.sin(t * 1.0 + 0.8) * 0.012
    }

    // 芦苇随风微晃
    if (cattailGroup.visible) {
      cattailGroup.rotation.z = Math.sin(t * 1.8) * wind * 0.04
    }

    if (water.visible && t - lastInletDrop > 0.85) {
      waterField.addDrop(inlet.x, inlet.z, 0.18)
      lastInletDrop = t
    }
    waterField.update(dt)
  }

  updateSeason('spring')
  return {
    group, updateSeason, update, addRipple,
    dispose() { waterField.dispose() },
  }
}

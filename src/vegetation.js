// 植被与草甸：原型图 3D 立体草叶、高山野花、多孔叶簇阔叶树、白桦树干、高山冷杉与截面悬垂根。
// 严格对标原型图设计稿 (media_1794895454196_2df22347.jpg)：
// 1. 密集立体草丛 (InstancedMesh 草叶，带风动与尖端金梢)，点缀红/白/黄/蓝野花
// 2. 原型图白桦细干与多孔透光叶片卡片树冠，背景山体和炊烟透过叶隙隐约可见
// 3. 多层高山冷杉针叶，攀登横向山体阶梯台地
// 4. 地质截面边缘悬挂自然须根
import * as THREE from 'three'
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js'
import { merge as mergeGeometries } from './kit/geo.js'
import { rng, metricUV } from './kit/textures.js'
import { heightAt, slopeAt, pathDistance, LAKE, LAKE_FRONT_HALF, RIVER, RIVER_CURVE, riverHalfWidthAt, FALLS } from './terrain.js'
import { softDisc } from './materials.js'

export function applyWind(material, uniforms, amount = 0.032, cap=false) {
  if (!material) return
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uSnow = uniforms.snow
    shader.uniforms.uWet = uniforms.wet
    shader.uniforms.uTime = uniforms.time
    shader.uniforms.uWind = uniforms.wind
    shader.uniforms.uGust = uniforms.gust
    shader.vertexShader = `
      uniform float uTime;
      uniform float uWind;
      uniform vec4 uGust;
      varying vec3 vFoliageWorld;
      varying vec3 vFoliageNormal;
    ` + shader.vertexShader
    shader.vertexShader = shader.vertexShader.replace('#include <begin_vertex>', `
      #include <begin_vertex>
      #ifdef USE_INSTANCING
        float phase = instanceMatrix[3].x * 9.0 + instanceMatrix[3].z * 7.0;
        float gustDist = distance(instanceMatrix[3].xz, uGust.xy);
        float localGust = (1.0 - smoothstep(0.0, uGust.z, gustDist)) * uGust.w;
        float sway = sin(uTime * (2.0 + localGust) + phase) * 0.7 + sin(uTime * 3.6 + phase * 1.3) * 0.3;
        float w = pow(max(transformed.y, 0.0), 1.6) * (uWind + localGust * 1.8) * ${amount.toFixed(4)};
        transformed.x += sway * w;
        transformed.z += cos(uTime * 1.6 + phase) * w * 0.5;
      #endif
      #ifdef USE_INSTANCING
        vFoliageWorld = (modelMatrix * instanceMatrix * vec4(transformed, 1.0)).xyz;
        vFoliageNormal = normalize(mat3(modelMatrix) * mat3(instanceMatrix) * normal);
      #else
        vFoliageWorld = (modelMatrix * vec4(transformed, 1.0)).xyz;
        vFoliageNormal = normalize(mat3(modelMatrix) * normal);
      #endif
    `)
    shader.fragmentShader = `
      uniform float uSnow, uWet;
      varying vec3 vFoliageWorld;
      varying vec3 vFoliageNormal;
    ` + shader.fragmentShader
    shader.fragmentShader = shader.fragmentShader.replace('#include <color_fragment>', `
      #include <color_fragment>
      // 真实透光与背光边缘微光 (Foliage Subsurface Translucency - 双面法线一致)
      vec3 sunDir = normalize(vec3(-0.55, 0.78, 0.55));
      vec3 viewDir = normalize(cameraPosition - vFoliageWorld);
      vec3 nSurf = gl_FrontFacing ? vFoliageNormal : -vFoliageNormal;
      float backlight = pow(max(0.0, dot(-viewDir, sunDir)), 2.8) * (0.25 + 0.75 * max(0.0, dot(nSurf, -sunDir)));
      vec3 sssTrans = vec3(0.45, 0.68, 0.18) * backlight * 0.18;
      diffuseColor.rgb += sssTrans;
      vec3 p=vFoliageWorld;
      float pocket=.46+.19*sin(78.*p.x+121.*p.y)+.18*cos(153.*p.z-74.*p.y)+.09*sin(317.*p.x+163.*p.z);
      float exposure=clamp(nSurf.y*0.5+0.5,0.,1.);
      float limit=clamp(.9-.46*exposure-.33*pocket,.04,.88);
      ${cap ? 'if(uSnow < limit) discard;' : ''}
      float frost=smoothstep(limit,limit+.24,uSnow);
      diffuseColor.rgb *= 1.-uWet*.23;
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.78,.865,.96)*(.76+.25*pocket),frost*(.28+.72*exposure));

    `)
    shader.fragmentShader = shader.fragmentShader.replace('#include <roughnessmap_fragment>', `
      #include <roughnessmap_fragment>
      roughnessFactor = mix(.72-.22*uWet,.88,uSnow);
    `)
    shader.fragmentShader = shader.fragmentShader.replace('#include <normal_fragment_begin>', `
      #include <normal_fragment_begin>
      // 保持薄叶片双面均朝外受天光漫射，杜绝卡片背面法线反转成黑边锯齿
      if (!gl_FrontFacing) normal = -normal;
    `)
  }
  material.customProgramCacheKey = () => `wind-gust-foliage-${amount}-${cap}`
}

// 原型图 3D 草叶风力扰动与背光透射着色器
export function applyGrassWind(material, uniforms) {
  if (!material) return
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uSnow = uniforms.snow
    shader.uniforms.uWet = uniforms.wet
    shader.uniforms.uTime = uniforms.time
    shader.uniforms.uWind = uniforms.wind
    shader.uniforms.uGust = uniforms.gust
    shader.vertexShader = `
      uniform float uTime;
      uniform float uWind;
      uniform vec4 uGust;
      varying vec3 vGrassWorld;
    ` + shader.vertexShader
    shader.vertexShader = shader.vertexShader.replace('#include <begin_vertex>', `
      #include <begin_vertex>
      #ifdef USE_INSTANCING
        vec3 worldPos = (instanceMatrix * vec4(position, 1.0)).xyz;
        float phase = worldPos.x * 14.0 + worldPos.z * 11.0;
        float windSway = sin(uTime * 3.4 + phase) * 0.75 + sin(uTime * 5.6 + phase * 1.5) * 0.25;
        float gustDist = distance(worldPos.xz, uGust.xy);
        float localGust = (1.0 - smoothstep(0.0, uGust.z, gustDist)) * uGust.w;
        float tipFactor = pow(clamp(position.y / 0.035, 0.0, 1.0), 1.5);
        transformed.x += windSway * tipFactor * (uWind + localGust * 1.6) * 0.015;
        transformed.z += cos(uTime * 2.8 + phase) * tipFactor * (uWind + localGust * 1.6) * 0.010;
      #endif
      vGrassWorld = (modelMatrix * instanceMatrix * vec4(transformed, 1.0)).xyz;
    `)
    shader.fragmentShader = `
      uniform float uSnow, uWet;
      varying vec3 vGrassWorld;
    ` + shader.fragmentShader
    shader.fragmentShader = shader.fragmentShader.replace('#include <color_fragment>', `
      #include <color_fragment>
      // 草叶逆光透射光芒 (Subsurface Light Glow)
      vec3 sunDir = normalize(vec3(-0.55, 0.78, 0.55));
      vec3 viewDir = normalize(cameraPosition - vGrassWorld);
      float backlight = pow(max(0.0, dot(-viewDir, sunDir)), 2.0);
      diffuseColor.rgb += vec3(0.26, 0.46, 0.10) * backlight * 0.45;
      float snowPatch=.51+.28*sin(vGrassWorld.x*63.)+.2*cos(vGrassWorld.z*79.);
      diffuseColor.rgb=mix(diffuseColor.rgb*(1.-uWet*.28),vec3(.76,.855,.94),smoothstep(.16+.38*snowPatch,.9,uSnow));
    `)
  }
  material.customProgramCacheKey = () => 'grass-wind-sss-v1'
}

// 原型图特征：白桦多干分叉树干（修长微弯银白主干 + 伴生细干与分枝）
function branchingTrunkGeometry() {
  const parts = []
  // 主干：修长银白桦主干，拔地而起并向上微曲
  const main = new THREE.CylinderGeometry(0.005, 0.010, 0.13, 7)
  main.translate(0, 0.065, 0)
  parts.push(main)

  // 伴生副干（原型图树木双干成簇生长的特征）
  const sub = new THREE.CylinderGeometry(0.0035, 0.007, 0.10, 6)
  sub.rotateZ(0.22)
  sub.rotateY(0.55)
  sub.translate(-0.018, 0.05, 0.010)
  parts.push(sub)

  // 分枝 1（左前）
  const b1 = new THREE.CylinderGeometry(0.003, 0.005, 0.08, 5)
  b1.rotateZ(0.42)
  b1.rotateY(0.65)
  b1.translate(-0.022, 0.12, 0.016)
  parts.push(b1)

  // 分枝 2（右后）
  const b2 = new THREE.CylinderGeometry(0.003, 0.005, 0.085, 5)
  b2.rotateZ(-0.38)
  b2.rotateY(-0.75)
  b2.translate(0.024, 0.125, -0.018)
  parts.push(b2)

  // 分枝 3（中后向上）
  const b3 = new THREE.CylinderGeometry(0.003, 0.005, 0.09, 5)
  b3.rotateX(-0.30)
  b3.translate(0.003, 0.135, -0.020)
  parts.push(b3)

  const geo = mergeGeometries(parts)
  geo.computeVertexNormals()
  return geo
}

// 原型图特征：多孔真实的叶簇卡片树冠（每棵树包含 7 个丰满叶团，向外发散的多角度叶片卡片）
function broadleafCanopyGeometry() {
  const cards = []
  const clusterCenters = [
    [0.0, 0.16, 0.0, 0.075],        // 核心叶团
    [0.0, 0.21, -0.01, 0.065],      // 顶部叶团
    [-0.055, 0.15, 0.030, 0.070],   // 左前分枝叶团
    [0.058, 0.15, -0.025, 0.070],   // 右后分枝叶团
    [0.012, 0.13, 0.050, 0.060],    // 前下叶团
    [-0.020, 0.15, -0.050, 0.060],  // 后下叶团
    [-0.045, 0.12, 0.020, 0.055],   // 伴生干叶团
  ]

  // Smaller curved sprays distributed around each branch end.
  const scatter = rng(905)
  for (const [cx,cy,cz,cr] of clusterCenters) {
    for (let i=0;i<38;i++) {
      const phi = i*2.39996
      const y = 1-2*(i+0.5)/38
      const span = Math.sqrt(1-y*y)
      const radial = new THREE.Vector3(Math.cos(phi)*span,y,Math.sin(phi)*span)
      const size = cr*(0.61+scatter()*0.56)
      const g = new THREE.PlaneGeometry(size,size,2,2)
      const p = g.attributes.position
      p.setZ(4,size*0.18)
      g.rotateZ(scatter()*Math.PI)
      g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0,0,1),radial))
      radial.multiplyScalar(cr*(0.42+scatter()*0.44))
      g.translate(cx+radial.x,cy+radial.y+0.015,cz+radial.z)
      cards.push(g)
    }
  }

  const geo = mergeGeometries(cards)
  // 球形法线：朝向树冠整体中心外展并向上微偏，形成饱满云朵般的漫反射体积感
  const pos = geo.attributes.position
  const normals = new Float32Array(pos.count * 3)
  const canopyCenter = new THREE.Vector3(0, 0.16, 0)
  for (let i = 0; i < pos.count; i++) {
    const px = pos.getX(i), py = pos.getY(i), pz = pos.getZ(i)
    const dx = px - canopyCenter.x, dy = py - canopyCenter.y, dz = pz - canopyCenter.z
    const len = Math.hypot(dx, dy, dz) || 1
    normals[i * 3] = dx / len
    normals[i * 3 + 1] = Math.max(0.28, dy / len)
    normals[i * 3 + 2] = dz / len
  }
  geo.setAttribute('normal', new THREE.BufferAttribute(normals, 3))
  return geo
}

// 原型图特征：立体星状多叶草簇几何体（6片高低错落向外微弧细叶，呈现丰满自然的高山草坪）
function createGrassTuftGeometry(distant=false) {
  const parts = []
  // 6 片不同高度与外倾角度的立体草叶
  const bladeSpecs = [
    // [rot, h0, h1, h2, w0, w1, w2, bend1, bend2]
    [0.00 * Math.PI, 0.0, 0.009, 0.021, 0.0028, 0.0016, 0.0004, 0.0020, 0.0055], // 主草叶1
    [0.33 * Math.PI, 0.0, 0.007, 0.016, 0.0024, 0.0014, 0.0003, 0.0016, 0.0042], // 伴生中草叶1
    [0.66 * Math.PI, 0.0, 0.005, 0.012, 0.0022, 0.0012, 0.0003, 0.0012, 0.0035], // 侧生低矮草叶1
    [1.00 * Math.PI, 0.0, 0.009, 0.020, 0.0026, 0.0015, 0.0004, 0.0018, 0.0050], // 主草叶2
    [1.33 * Math.PI, 0.0, 0.007, 0.015, 0.0024, 0.0013, 0.0003, 0.0015, 0.0040], // 伴生中草叶2
    [1.66 * Math.PI, 0.0, 0.005, 0.011, 0.0020, 0.0011, 0.0003, 0.0010, 0.0032], // 侧生低矮草叶2
  ]
  for (const [rot, h0, h1, h2, w0, w1, w2, bend1, bend2] of bladeSpecs) {
    const verts = new Float32Array([
      -w0, h0, 0, w0, h0, 0, -w1, h1, bend1,
      w0, h0, 0, w1, h1, bend1, -w1, h1, bend1,
      -w1, h1, bend1, w1, h1, bend1, -w2, h2, bend2,
      w1, h1, bend1, w2, h2, bend2, -w2, h2, bend2,
    ])
    // 渐变色彩：草根深润腐殖绿 -> 中部生机鲜绿 -> 草尖金黄光泽金梢
    const c0 = [0.06, 0.16, 0.03]
    const c1 = [0.32, 0.68, 0.14]
    const c2 = [0.60, 0.90, 0.22]
    const colors = new Float32Array([
      ...c0, ...c0, ...c1,
      ...c0, ...c1, ...c1,
      ...c1, ...c1, ...c2,
      ...c1, ...c2, ...c2,
    ])
    const g = new THREE.BufferGeometry()
    if (distant) {
      // Single taper per blade. Keep the footprint and tint of the tuft.
      g.setAttribute('position',new THREE.Float32BufferAttribute([-w0*1.35,0,0, w0*1.35,0,0, 0,h2,bend2],3))
      g.setAttribute('color',new THREE.Float32BufferAttribute([...c0,...c0,...c2],3))
      g.rotateY(rot)
      parts.push(g)
      continue
    }
    g.setAttribute('position', new THREE.BufferAttribute(verts, 3))
    g.setAttribute('color', new THREE.BufferAttribute(colors, 3))
    g.rotateY(rot)
    parts.push(g)
  }
  const tuft = mergeGeometries(parts)
  tuft.computeVertexNormals()
  return tuft
}

// 原型图特征：逼真高山冷杉/云杉（独立上下法线多层锯齿下垂松针轮套）
// Each whorl is a fan of tapering boughs. The folded spine catches rim light.
function createSpruceTier(radius,height,count,droop,seed,simple) {
  const random = rng(seed+901)
  const xyz=[], uv=[], index=[]
  for (let i=0;i<count;i++) {
    const angle = (i+random()*0.25)*Math.PI*2/count + seed*2.4
    const reach = radius*(0.78+random()*0.34)
    const fall = droop*(0.5+random())
    const first = xyz.length/3
    for (let row=0;row<=4;row++) {
      const t = row/4
      for (let k=-2;k<=2;k++) {
        const side = k/2
        const phi = angle+side*4.3/count*(1-t*0.46)
        const r = reach*t*(1-0.38*side*side+(k%2)*0.06)
        const y = height*(1-t)**1.6-fall*t+height*t*(0.19-0.35*Math.abs(side)+random()*0.14)
        xyz.push(Math.cos(phi)*r,y,Math.sin(phi)*r)
        uv.push(0.5+side*0.5,1-t)
        const v = first+row*5+k+2
        if(simple){
          if(row%2===0 && row>0 && (k===0 || k===2)){
            index.push(v-12,v,v-2)
            if(row>2)index.push(v-12,v-10,v)
          }
          continue
        }
        if (row && k>-2) {
          index.push(v-6,v,v-1)
          if (row>1) index.push(v-6,v-5,v)
        }
      }
    }
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position',new THREE.Float32BufferAttribute(xyz,3))
  g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2))
  g.setIndex(index)
  g.computeVertexNormals()
  return g
}

function pineGeometry(simple=false) {
  const green = [], snow = []
  // 底部显露的自然树干（隐藏在树冠内部，仅底部出露）
  const trunk = new THREE.CylinderGeometry(0.005, 0.012, 0.16, 6)
  trunk.translate(0, 0.08, 0)

  const tiers = [
    { y: 0.06, r: 0.28, h: 0.18, droop: 0.065, boughs: 8 },
    { y: 0.16, r: 0.25, h: 0.17, droop: 0.055, boughs: 8 },
    { y: 0.26, r: 0.21, h: 0.16, droop: 0.048, boughs: 7 },
    { y: 0.35, r: 0.17, h: 0.15, droop: 0.040, boughs: 7 },
    { y: 0.44, r: 0.13, h: 0.13, droop: 0.032, boughs: 6 },
    { y: 0.52, r: 0.09, h: 0.12, droop: 0.024, boughs: 6 },
    { y: 0.59, r: 0.05, h: 0.10, droop: 0.016, boughs: 5 },
    { y: 0.65, r: 0.02, h: 0.08, droop: 0.010, boughs: 5 },
  ]

  for (let i = 0; i < tiers.length; i++) {
    const { y, r, h, droop, boughs } = tiers[i]
    const tierGeo = createSpruceTier(r, h, boughs, droop, i,simple)
    tierGeo.translate(0, y + 0.055, 0)
    green.push(tierGeo)

    // 冬季积雪轮套
    const snowGeo = createSpruceTier(r * 0.88, h * 0.84, boughs, droop * 0.90, i,simple)
    snowGeo.translate(0, y + 0.063 + h * 0.16, 0)
    snow.push(snowGeo)
  }

  const mergedGreen = mergeGeometries(green)
  const mergedSnow = mergeGeometries(snow)
  return { green: mergedGreen, snow: mergedSnow, trunk }
}

// 灌木丛：紧凑错落的微叶簇，内深外亮，与阔叶林及立体草叶和谐统一
function shrubGeometry() {
  const blobs = []
  const randShrub = rng(317)
  const offsets = [
    [0, 0.022, 0, 0.032, 0.024, 0.032, 0.78],
    [-0.022, 0.018, 0.015, 0.026, 0.020, 0.026, 0.88],
    [0.023, 0.020, -0.012, 0.024, 0.019, 0.024, 0.94],
    [0.008, 0.032, 0.014, 0.022, 0.018, 0.022, 1.05],
    [-0.014, 0.026, -0.017, 0.024, 0.018, 0.024, 0.92],
    [0.016, 0.014, 0.020, 0.020, 0.016, 0.020, 0.84],
    [-0.008, 0.015, -0.022, 0.019, 0.015, 0.019, 0.82],
    [0.026, 0.028, 0.006, 0.018, 0.015, 0.018, 1.02],
  ]
  for (const [x, y, z, rx, ry, rz, shade] of offsets) {
    const raw = new THREE.SphereGeometry(1.0, 9, 7)
    raw.deleteAttribute('uv')
    const g = mergeVertices(raw, 1e-4)
    const pos = g.attributes.position
    const cols = new Float32Array(pos.count * 3)
    for (let i = 0; i < pos.count; i++) {
      const px = pos.getX(i), py = pos.getY(i), pz = pos.getZ(i)
      const j = 1.0 + Math.sin(px * 4.5 + py * 5.2) * 0.14 + Math.cos(pz * 5.1) * 0.10
      pos.setXYZ(i, px * rx * j, py * ry * j, pz * rz * j)
      const vShade = shade * (0.86 + py * 0.18 + (randShrub() - 0.5) * 0.08)
      cols[i * 3] = vShade * 0.92
      cols[i * 3 + 1] = vShade * 1.04
      cols[i * 3 + 2] = vShade * 0.86
    }
    g.setAttribute('color', new THREE.BufferAttribute(cols, 3))
    g.rotateY(randShrub() * Math.PI * 2)
    g.computeVertexNormals()
    g.translate(x, y, z)
    blobs.push(g)
  }
  return mergeGeometries(blobs)
}

const riverSamples=RIVER_CURVE.getPoints(60)
function insideWaterChannel(x, z, margin = 0.025) {
  // 1. 湖泊内部与亲水浅滩
  const e = ((x - LAKE.x) / (LAKE.rx + margin)) ** 2 + ((z - LAKE.z) / (LAKE.rz + margin)) ** 2
  if (e < 1.05) return true
  // 2. 瀑布跌水深潭
  const poolD = Math.hypot(x - (-0.055), z - (-0.088))
  if (poolD < 0.062 + margin) return true
  // 3. 瀑布岩壁跌水凹槽
  if (Math.abs(x - (-0.055)) < 0.045 + margin && z > -0.23 && z < -0.06) return true
  // 4. 连续河流深切沟渠全线判断（沿采样点计算到河流中心线的精确距离）
  const halfW = riverHalfWidthAt(z)
  for (let i = 0; i <= 60; i++) {
    const pt = riverSamples[i]
    if ((x-pt.x)**2+(z-pt.z)**2 < (halfW+margin)**2) return true
  }
  return false
}

// Reuse the rendered terrain grid for dense grass placement. Interpolate
// along the same diagonal as PlaneGeometry so tips stay anchored at slopes.
function surfaceSampler(geometry) {
  const {width,height,widthSegments:n,heightSegments:m}=geometry.parameters
  const y=geometry.attributes.position
  return (x,z)=>{
    const u=THREE.MathUtils.clamp((x/width+.5)*n,0,n-.0001)
    const v=THREE.MathUtils.clamp((z/height+.5)*m,0,m-.0001)
    const a=Math.floor(u),b=Math.floor(v),i=b*(n+1)+a
    const f=u-a,g=v-b,left=y.getY(i+n+1),right=y.getY(i+1)
    return f+g<=1 ? y.getY(i)*(1-f-g)+f*right+g*left
      : y.getY(i+n+2)*(f+g-1)+(1-f)*left+(1-g)*right
  }
}

export function createVegetation(mats, windUniforms, terrain) {
  const surface=terrain?surfaceSampler(terrain.geometry):heightAt
  const group = new THREE.Group()
  group.name = '生态植被与群石'
  const rand = rng(2026)

  // ---- 1. 原型图 3D 立体草地系统 (InstancedMesh 草叶覆盖草甸、山坡与台地) ----
  const tuftGeo = createGrassTuftGeometry()
  const grassSpots = []
  const GRASS_TARGET = 13500
  for (let tries = 0; tries < 50000 && grassSpots.length < GRASS_TARGET; tries++) {
    const x = -0.78 + rand() * 1.56
    const z = -0.38 + rand() * 0.84
    const h = surface(x, z)
    if (h < 0.158 || h > 0.44) continue
    if (insideWaterChannel(x, z, 0.014)) continue
    if (pathDistance(x, z) < 0.016) continue // 留出清晰泥土小径
    const s = (Math.abs(surface(x+.006,z)-surface(x-.006,z))+Math.abs(surface(x,z+.006)-surface(x,z-.006)))/.012
    if (s > 1.08) continue
    // 排除瀑布峡谷石壁核心内侧陡壁
    if (Math.abs(x - (-0.065)) < 0.075 && z > -0.34 && z < -0.14 && h > 0.20 && s > 0.50) continue
    // 排除山体与岩石断崖区域的过度密集草丛（杜绝绿毛梯田）
    // 雄伟花岗岩主峰保持纯粹岩石质感，但中央绿色鞍部山谷 (Image 1 核心特征) 保留茂密草甸！
    const isSaddlePass = (x >= 0.04 && x <= 0.20 && z >= -0.38 && z <= -0.10 && s < 0.65)
    if (!isSaddlePass && h > 0.21 && z < 0.02) {
      if (h > 0.29 || s > 0.36 || rand() > 0.09) continue
    }
    const sc = 0.82 + rand() * 0.38
    // Spread the outer meadow to the exposed edges without changing the seed sequence.
    const px=x+Math.sign(x)*Math.max(0,Math.abs(x)-.62)*.33
    const pz=z+Math.max(0,z-.32)*.67
    const py=surface(px,pz)
    const margin=Math.min(.84-Math.abs(px),.56-pz)
    const size=sc*(.5+.5*THREE.MathUtils.smoothstep(margin,.002,.044))
    grassSpots.push([px,pz,py,py<.154 ? 0 : size])
  }

  const grassMesh = new THREE.InstancedMesh(tuftGeo, mats.grass, grassSpots.length)
  grassMesh.name = '草地 · 立体草叶'
  grassMesh.castShadow = false
  grassMesh.receiveShadow = true

  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3()
  const up = new THREE.Vector3(0, 1, 0), normal = new THREE.Vector3()
  const axis = new THREE.Vector3(0, 1, 0)

  grassSpots.forEach(([x, z, h, sc], i) => {
    const dx = (surface(x + 0.005, z) - surface(x - 0.005, z)) / 0.01
    const dz = (surface(x, z + 0.005) - surface(x, z - 0.005)) / 0.01
    normal.set(-dx, 1, -dz).normalize()
    q.setFromUnitVectors(up, normal)
    q.multiply(new THREE.Quaternion().setFromAxisAngle(axis, rand() * Math.PI * 2))
    p.set(x, h - 0.001, z)
    s.set(sc, sc * (0.9 + rand() * 0.25), sc)
    m.compose(p, q, s)
    if((Math.abs(x+0.38)<0.066 && z>0.135 && z<0.25) || (z< -0.14 && Math.abs(x+0.065)<0.042)) m.makeTranslation(0,-0.20,0)
    else if(Math.hypot(x+0.37,z-0.22)<0.105 || Math.hypot(x-0.015,z-0.03)<0.07) m.scale(new THREE.Vector3(0.64,0.48,0.64))
    grassMesh.setMatrixAt(i, m)
  })
  // Tiles keep a cabin close-up from submitting the entire meadow.
  const meadow = new THREE.Group()
  const simpleTuft=createGrassTuftGeometry(true)
  const cells=new Map()
  for(let i=0;i<grassMesh.count;i++){
    grassMesh.getMatrixAt(i,m)
    const [x,y,z]=m.elements.slice(12,15)
    if(y<0 || grassSpots[i][3]===0)continue
    const key=Math.floor((x+.84)/.28)+6*Math.floor((z+.56)/.28)
    if(!cells.has(key))cells.set(key,[])
    cells.get(key).push(i)
  }
  for(const indices of cells.values()){
    const tile=new THREE.InstancedMesh(simpleTuft,mats.grass,indices.length)
    tile.name=grassMesh.name
    tile.receiveShadow=true
    indices.forEach((i,j)=>{grassMesh.getMatrixAt(i,m);tile.setMatrixAt(j,m)})
    tile.computeBoundingSphere()
    tile.boundingSphere.radius+=.025
    meadow.add(tile)
  }
  group.add(meadow)
  grassMesh.dispose()
  applyGrassWind(mats.grass, windUniforms)

  // ---- 2. 原型图草甸野花散点 (金黄毛茛、白菊、蓝铃、三叶草粉、虞美人) ----
  const petals=[]
  for(let i=0;i<6;i++) {
    const petal=new THREE.CircleGeometry(0.00165,7)
    petal.scale(1.45,1,1)
    petal.rotateX(-Math.PI/2)
    petal.rotateZ(0.38)
    petal.translate(0.0025,0,0)
    petal.rotateY(i*Math.PI/3)
    petals.push(petal)
  }
  const flowerGeo=mergeGeometries(petals)
  const flowerSpots = []
  const FLOWER_TARGET = 620
  for (let i = 0; i < grassSpots.length && flowerSpots.length < FLOWER_TARGET; i += 7) {
    const [x, z, h, sc] = grassSpots[i]
    if (h < 0.162 || h > 0.29) continue
    if (pathDistance(x, z) < 0.022) continue
    flowerSpots.push([x, z, h + sc * 0.014])
  }
  const flowerMesh = new THREE.InstancedMesh(flowerGeo, mats.wildflower, flowerSpots.length)
  flowerMesh.name = '草地 · 原型野花'
  const flowerPalette = [
    new THREE.Color('#FFCE18'), // 金黄毛茛
    new THREE.Color('#FFFFFF'), // 高山白菊
    new THREE.Color('#4FA8F5'), // 勿忘我天蓝
    new THREE.Color('#FF729C'), // 三叶草粉红
    new THREE.Color('#FF5A18'), // 橙红虞美人
  ]
  const stemGeo=new THREE.CylinderGeometry(0.00022,0.00033,0.023,5)
  stemGeo.translate(0,-0.0115,0)
  const stems=new THREE.InstancedMesh(stemGeo,mats.shrub,flowerSpots.length)
  const centers=new THREE.InstancedMesh(new THREE.SphereGeometry(0.00145,7,4),new THREE.MeshStandardMaterial({color:0xffbc30}),flowerSpots.length)
  group.add(stems,centers)
  flowerSpots.forEach(([x, z, y], i) => {
    q.setFromAxisAngle(axis, rand() * Math.PI * 2)
    p.set(x + (rand() - 0.5) * 0.008, y, z + (rand() - 0.5) * 0.008)
    s.setScalar(0.75 + rand() * 0.45)
    m.compose(p, q, s)
    if((Math.abs(x+0.38)<0.066 && z>0.135 && z<0.25) || (z< -0.14 && Math.abs(x+0.065)<0.042)) m.makeTranslation(0,-0.20,0)
    else if(Math.hypot(x+0.37,z-0.22)<0.105 || Math.hypot(x-0.015,z-0.03)<0.07) m.scale(new THREE.Vector3(0.64,0.48,0.64))
    stems.setMatrixAt(i,m)
    centers.setMatrixAt(i,m)
    flowerMesh.setMatrixAt(i, m)
    const col = flowerPalette[Math.floor(rand() * flowerPalette.length)]
    flowerMesh.setColorAt(i, col)
  })
  if (flowerMesh.instanceColor) flowerMesh.instanceColor.needsUpdate = true
  group.add(flowerMesh)

  // ---- 3. 原型图阔叶树 (严格贴合设计稿图一：阔叶树仅分布于前景平缓草甸，决不长在垂直悬崖上) ----
  const broadleafSpots = [
    // 1. 左侧草甸与小屋林簇（为小屋与瀑布留出明亮通透的视野）
    [-0.62, 0.26, heightAt(-0.62, 0.26), 0.65], // 0: 粉红樱花树（小屋左侧）
    [-0.58, 0.36, heightAt(-0.58, 0.36), 0.62], // 小屋后方草坪
    [-0.50, 0.416, heightAt(-0.50, 0.416), 0.60], // 小屋后方草坪
    [-0.203, 0.409, heightAt(-0.203, 0.409), 0.58], // 小屋前方草坪
    [-0.64, 0.16, heightAt(-0.64, 0.16), 0.56], // 左侧草甸边缘
    [-0.14, 0.16, heightAt(-0.14, 0.16), 0.62], // 5: 小径分岔处的标志性独木林荫大树 (图一图二标志)

    // 2. 右侧草甸与湖畔林簇（错落点缀，绝无悬崖横插生长的怪诞现象）
    [0.265, 0.040, heightAt(0.265, 0.040), 0.64], // 小溪右岸草甸
    [0.39, 0.065, heightAt(0.39, 0.065), 0.66], // 7: 粉红樱花树（草甸中央点睛）
    [0.48, 0.08, heightAt(0.48, 0.08), 0.62], // 草甸林缘
    [0.58, 0.12, heightAt(0.58, 0.12), 0.60], // 草甸外缘
    [0.627, 0.328, heightAt(0.627, 0.328), 0.60], // 10: 粉红樱花树（湖畔草坡）
    [0.62, 0.22, heightAt(0.62, 0.22), 0.62], // 湖畔上方林缘
    [0.68, 0.415, heightAt(0.68, 0.415), 0.58], // 湖泊前方草坡
  ]

  const bCanopyGeo = broadleafCanopyGeometry()
  const bTrunkGeo = branchingTrunkGeometry()
  const BN = broadleafSpots.length
  const broadCanopyMesh = new THREE.InstancedMesh(bCanopyGeo, mats.broadleaf, BN)
  const broadTrunkMesh = new THREE.InstancedMesh(bTrunkGeo, mats.broadleafTrunk, BN)
  broadCanopyMesh.name = '阔叶树冠'
  broadTrunkMesh.name = '阔叶树干'
  broadCanopyMesh.castShadow = true
  broadCanopyMesh.receiveShadow = false
  broadTrunkMesh.castShadow = true

  const broadVariants = []
  broadleafSpots.forEach(([x, z, h, sc], i) => {
    q.setFromAxisAngle(axis, rand() * Math.PI * 2)
    p.set(x, h - 0.002, z)
    s.set(sc * (0.94 + rand() * 0.14), sc, sc * (0.94 + rand() * 0.14))
    m.compose(p, q, s)
    broadCanopyMesh.setMatrixAt(i, m)
    broadTrunkMesh.setMatrixAt(i, m)
    broadVariants.push(rand())
  })
  group.add(broadCanopyMesh, broadTrunkMesh)

  // ---- 4. 原型图高山针叶松林（严格对齐目标参考图 media_1795059544712_5714ac76.jpg 孤峰高山松布局） ----
  const pineSpots = [
    // 1. 左侧主峰山脊挺拔松
    [-0.56, -0.30, heightAt(-0.56, -0.30), 0.23], // 左侧外延高耸山脊挺拔松
    [-0.42, -0.24, heightAt(-0.42, -0.24), 0.24], // 左峰向阳岩台冷杉
    [-0.30, -0.18, heightAt(-0.30, -0.18), 0.22], // 左峰前侧石台

    // 2. 瀑布跌水峭壁守护冷杉
    [-0.16, -0.26, heightAt(-0.16, -0.26), 0.22], // 瀑布上方垭口守护冷杉

    // 3. 中央金字塔奇峰（图一核心标志：金字塔奇峰高台上的高山孤松）
    [-0.08, -0.42, heightAt(-0.08, -0.42), 0.22], // 金字塔岩台上的点睛孤松

    // 4. 中央绿色鞍部山谷 (Image 1 核心视觉焦点：绿草垭口中的两株挺拔冷杉)
    [0.11, -0.22, heightAt(0.11, -0.22), 0.26], // 垭口中央挺立主冷杉
    [0.17, -0.14, heightAt(0.17, -0.14), 0.24], // 垭口前缘次冷杉

    // 5. 右侧嶙峋主峰群（图一：右侧主峰多重峰顶、山脊线挺拔松）
    [0.28, -0.26, heightAt(0.28, -0.26), 0.25], // 右侧主峰山脊线标志性挺拔松
    [0.44, -0.22, heightAt(0.44, -0.22), 0.23], // 右峰向阳侧翼高山冷杉
    [0.58, -0.18, heightAt(0.58, -0.18), 0.20], // 右侧背景山脊过渡松
    [0.68, -0.22, heightAt(0.68, -0.22), 0.18], // 右侧边缘山脊松

    // 6. 山脚过渡区冷杉
    [-0.50, 0.08, heightAt(-0.50, 0.08), 0.18], // 小屋后侧林地边缘冷杉
    [-0.14, -0.06, heightAt(-0.14, -0.06), 0.18], // 跌水潭左岸山脚冷杉
    [0.09, -0.06, heightAt(0.09, -0.06), 0.18], // 跌水潭右岸山脚冷杉
  ]

  // Leave a central clearing and a clear sightline to the falls.
  for (let i=pineSpots.length-1;i>=0;i--) {
    const [x,z,h] = pineSpots[i]
    if (h>0.41 || slopeAt(x,z)>1.48) pineSpots.splice(i,1)
  }
  const grove = rng(482)
  for (let i=0;i<900 && pineSpots.length<122;i++) {
    const x = grove()*1.56-0.78, z = grove()*0.46-0.39
    if (Math.abs(x+0.065)<0.095 || insideWaterChannel(x,z,0.04)) continue
    const h = heightAt(x,z)
    if (h>0.425 || h<0.168 || slopeAt(x,z)>1.52) continue
    const size = (0.080+grove()*0.113)*(1.17-h)
    if (pineSpots.some(([px,pz,,sc])=>Math.hypot(px-x,pz-z)<(size+sc)*0.205)) continue
    pineSpots.push([x,z,h,size])
  }
  const { green: pGreenGeo, snow: pSnowGeo, trunk: pTrunkGeo } = pineGeometry()
  const PN = pineSpots.length
  const pineMesh = new THREE.InstancedMesh(pGreenGeo, mats.pine, PN)
  const snowMesh = new THREE.InstancedMesh(pSnowGeo, mats.pineSnow, PN)
  const pineTrunkMesh = new THREE.InstancedMesh(pTrunkGeo, mats.bark, PN)
  pineMesh.name = '松针树冠'
  snowMesh.name = '松针积雪'
  pineMesh.castShadow = true
  pineMesh.receiveShadow = true
  snowMesh.castShadow = false
  snowMesh.receiveShadow = true
  pineTrunkMesh.castShadow = true

  pineSpots.forEach(([x, z, h, sc], i) => {
    q.setFromAxisAngle(axis, rand() * Math.PI * 2)
    p.set(x, h - 0.012, z)
    s.set(sc * 0.88, sc * 1.04, sc * 0.88)
    m.compose(p, q, s)
    pineMesh.setMatrixAt(i, m)
    snowMesh.setMatrixAt(i, m)
    pineTrunkMesh.setMatrixAt(i, m)
    pineMesh.setColorAt(i, new THREE.Color('#2E683E'))
  })
  group.add(pineMesh, snowMesh, pineTrunkMesh)

  // ---- 5. 低矮灌木丛 ----
  const shrubGeo = shrubGeometry()
  const shrubSpots = []
  for (let tries = 0; tries < 200 && shrubSpots.length < 14; tries++) {
    const x = (rand() - 0.5) * 1.34
    const z = -0.05 + rand() * 0.38
    if (insideWaterChannel(x, z, 0.065)) continue
    const h = heightAt(x, z)
    if (h < 0.16 || h > 0.26) continue
    const e = ((x - LAKE.x) / (LAKE.rx + 0.035)) ** 2 + ((z - LAKE.z) / (LAKE.rz + 0.035)) ** 2
    if (e < 1.10) continue
    shrubSpots.push([x, z, h, 0.65 + rand() * 0.7])
  }
  for(let i=shrubSpots.length-1;i>=0;i--){
    const [x,z]=shrubSpots[i]
    if(Math.hypot(x+0.365,z-0.196)<0.115) shrubSpots.splice(i,1)
  }
  const shrubMesh = new THREE.InstancedMesh(shrubGeo, mats.shrub, shrubSpots.length)
  shrubMesh.name = '河滩灌木'
  shrubMesh.castShadow = true
  shrubSpots.forEach(([x, z, h, sc], i) => {
    q.setFromAxisAngle(axis, rand() * Math.PI * 2)
    p.set(x, h - 0.002, z)
    s.setScalar(sc * 0.48)
    m.compose(p, q, s)
    shrubMesh.setMatrixAt(i, m)
  })
  group.add(shrubMesh)

  applyWind(mats.broadleaf, windUniforms, 0.022)
  applyWind(mats.pine, windUniforms, 0.030)
  applyWind(mats.pineSnow, windUniforms, 0.030,true)

  // ---- 6. 原型图特征：四周地质截面边缘悬垂天然须根 ----
  const rootStrands = []
  const rootRand = rng(888)
  for (let i = 0; i < 96; i++) {
    const side = Math.floor(rootRand() * 4) // 0: 前, 1: 右, 2: 后, 3: 左
    let rx, rz
    if (side === 0) {
      rx = -0.80 + rootRand() * 1.60
      if (rx > LAKE.x - LAKE_FRONT_HALF - 0.02 && rx < LAKE.x + LAKE_FRONT_HALF + 0.02) continue
      rz = 0.56
    } else if (side === 1) {
      rx = 0.84
      rz = -0.52 + rootRand() * 1.04
    } else if (side === 2) {
      rx = -0.80 + rootRand() * 1.60
      rz = -0.56
    } else {
      rx = -0.84
      rz = -0.52 + rootRand() * 1.04
    }
    const ryTop = heightAt(rx, rz)
    const len = 0.016 + rootRand() * 0.032
    const strand = new THREE.CylinderGeometry(0.0009, 0.0004, len, 4)
    const tilt = (rootRand() - 0.5) * 0.25
    strand.rotateZ(tilt)
    strand.translate(rx, ryTop - len * 0.48, rz)
    rootStrands.push(strand)
  }
  if (rootStrands.length > 0) {
    const rootGeo = mergeGeometries(rootStrands)
    const rootMesh = new THREE.Mesh(rootGeo, mats.hangingRoot)
    rootMesh.name = '地质 · 截面悬垂根'
    rootMesh.renderOrder = 2
    group.add(rootMesh)
  }

  // ---- 7. 草甸林下贴地软影（山坡冷杉由太阳阴影贴图精确投射，避免陡坡黑斑贴片）----
  const allTrees = broadleafSpots.map(([x, z, h, sc]) => ({ x, z, h, sc }))
  const shadowMat = new THREE.MeshBasicMaterial({
    name: '林下 · 贴地软影', map: softDisc(), color: '#0E1718',
    transparent: true, opacity: 0.36, depthWrite: false,
  })
  const shadowGeo = new THREE.CircleGeometry(1, 16)
  shadowGeo.rotateX(-Math.PI / 2)
  const shadowMesh = new THREE.InstancedMesh(shadowGeo, shadowMat, allTrees.length)
  allTrees.forEach(({ x, z, h, sc }, i) => {
    const dx = (heightAt(x + 0.006, z) - heightAt(x - 0.006, z)) / 0.012
    const dz = (heightAt(x, z + 0.006) - heightAt(x, z - 0.006)) / 0.012
    normal.set(-dx, 1, -dz).normalize()
    q.setFromUnitVectors(up, normal)
    p.set(x + sc * 0.06, h + 0.002, z - sc * 0.05)
    s.setScalar(sc * 0.16)
    m.compose(p, q, s)
    shadowMesh.setMatrixAt(i, m)
  })
  shadowMesh.renderOrder = 1
  group.add(shadowMesh)

  // ---- 8. 湖岸与山坡散石（天然水蚀卵石与花岗岩巨石，锚定河谷两翼而不阻塞水流） ----
  const rockGeo = new THREE.IcosahedronGeometry(1, 1)
  const rp = rockGeo.attributes.position
  for (let i = 0; i < rp.count; i++) {
    const rx = rp.getX(i), ry = rp.getY(i), rz = rp.getZ(i)
    const wobble = 1.0 + Math.sin(rx * 3.8 + ry * 2.5) * 0.12 + Math.cos(rz * 4.1) * 0.09
    rp.setXYZ(i, rx * 1.15 * wobble, ry * 0.62 * wobble, rz * 1.08 * wobble)
  }
  rockGeo.computeVertexNormals()
  metricUV(rockGeo, 1.4)
  const rocks = [
    // 参考图 media_1794984441540_d85b9858.jpg 小屋周边与山林散石（为小屋门前草地、小径与前院留出开阔视野）
    [-0.46, 0.14, 0.036], // 小屋后侧山崖边的风化花岗岩
    [-0.30, 0.08, 0.030], // 小屋右上林地边缘自然圆石
    [0.14, 0.26, 0.024], // 湖畔入水口滩头自然半浸水汀石（替换原先湖中央突兀的几何块）
    [-0.44, 0.28, 0.032], // 小屋左下侧近林缘散石
    [0.10, 0.12, 0.025],
    [0.04, 0.16, 0.022],
    // 瀑布跌水潭左右两翼守护石（自然错落散布于峡谷基部与水潭两翼，天然散落，严禁叠堆重合）
    [-0.110, -0.095, 0.018],
    [-0.092, -0.130, 0.020],
    [-0.078, -0.068, 0.015],
    [-0.038, -0.072, 0.016],
    [-0.024, -0.115, 0.018],
    [-0.036, -0.148, 0.016],
    // 严格贴合设计图一：风化散石仅自然散落于山脚草甸与林地边缘，瀑布悬崖保持纯粹整洁的石阶建筑体量
    [-0.42, 0.08, 0.024], // 小屋后方山脚石
    [-0.32, 0.02, 0.026], // 左侧山脚林缘坐石
    [-0.22, 0.04, 0.022], // 瀑布左侧山脚基座石
    [0.18, 0.01, 0.024], // 绿色山谷出口山脚平缓草地基石
    [0.25, 0.01, 0.022], // 右峰山脚草地基石
    [0.35, 0.02, 0.022], // 右侧缓坡基座石
    // 峡谷深切沟渠左陡岸卵石 (离水流中心线距离 > 0.045m)
    [-0.078, -0.018, 0.016],
    [-0.058, 0.028, 0.016],
    [-0.038, 0.072, 0.015],
    // 峡谷深切沟渠右陡岸卵石 (离水流中心线距离 > 0.045m)
    [0.028, -0.015, 0.016],
    [0.058, 0.025, 0.016],
    [0.088, 0.068, 0.017],
    // 下游汇水入湖口两侧岸基石
    [0.032, 0.118, 0.018],
    [0.138, 0.108, 0.018],
    [0.062, 0.148, 0.018],
    [0.168, 0.138, 0.019],
    [0.132, 0.178, 0.017],
    [0.228, 0.168, 0.018],
  ]
  for (let i = 0; i < 35; i++) {
    const a = rand() * Math.PI * 2
    const x = LAKE.x + Math.cos(a) * (LAKE.rx + 0.02 + rand() * 0.035)
    const z = LAKE.z + Math.sin(a) * (LAKE.rz + 0.02 + rand() * 0.025)
    if (Math.abs(x) > 0.74 || Math.abs(z) > 0.35) continue
    rocks.push([x, z, 0.006 + rand() * 0.014])
  }
  for (let i = 0; i < 20; i++) {
    const x = (rand() - 0.5) * 1.4, z = (rand() - 0.5) * 0.6
    if (insideWaterChannel(x, z, 0.040)) continue
    if (heightAt(x, z) > 0.22 || slopeAt(x, z) > 0.35) continue // 仅散落于平缓草甸，决不挂在陡峭悬崖上
    rocks.push([x, z, 0.008 + rand() * 0.020])
  }
  for (let j=0;j<94;j++) {
    const a = grove()*Math.PI*2
    const d = 0.96 + grove()*0.09
    const x = LAKE.x + LAKE.rx*d*Math.cos(a), z = LAKE.z + LAKE.rz*d*Math.sin(a)
    if (z<0.535 && z>0.13 && Math.cos(a*7)>-0.42) rocks.push([x,z,0.006+grove()**2*0.023])
  }
  for(let i=rocks.length-1;i>=0;i--) {
    const [x,z]=rocks[i]
    const nearLake = ((x - LAKE.x) / (LAKE.rx + 0.08)) ** 2 + ((z - LAKE.z) / (LAKE.rz + 0.08)) ** 2 < 1.1
    if((z<0.18 && z>-0.16 && insideWaterChannel(x,z,0.021)) || (!nearLake && slopeAt(x,z)>0.92)) rocks.splice(i,1)
  }
  const rockMesh = new THREE.InstancedMesh(rockGeo, mats.rock, rocks.length)
  rocks.forEach(([x, z, size], i) => {
    q.setFromAxisAngle(axis, rand() * Math.PI * 2)
    p.set(x, heightAt(x, z) - size * 0.22, z)
    s.set(size, size, size)
    m.compose(p, q, s)
    rockMesh.setMatrixAt(i, m)
  })
  rockMesh.castShadow = true
  rockMesh.receiveShadow = true
  group.add(rockMesh)

  // 原型图与四季树冠色彩色谱
  const springGreenTones = [
    new THREE.Color('#74B83C'),
    new THREE.Color('#62A430'),
    new THREE.Color('#86CC44'),
    new THREE.Color('#508A2A'),
    new THREE.Color('#6CAE36'),
    new THREE.Color('#90D450'),
  ]
  // 原型图 Image 1 经典标志：林中盛开的粉白高山桃花/樱花 (Sakura Blossom)
  const sakuraTones = [
    new THREE.Color('#F6A8B8'),
    new THREE.Color('#FFBAC6'),
    new THREE.Color('#F8CAD6'),
    new THREE.Color('#EDA0B2'),
  ]
  const summerTones = [
    new THREE.Color('#225E1A'), // 茂密深邃盛夏墨绿
    new THREE.Color('#2C6E24'), // 盛夏树冠苍翠绿
    new THREE.Color('#1B5016'), // 阴翳浓绿
    new THREE.Color('#387C2E'), // 阳光照射盛夏鲜绿
  ]
  // 秋季绝景：层林尽染！包含炽烈枫红、银杏纯金、暖橙与焦糖琥珀
  const autumnTones = [
    new THREE.Color('#D62416'), // 炽烈枫红
    new THREE.Color('#B81A0E'), // 深沉绯红
    new THREE.Color('#E63A1C'), // 耀眼朱砂红
    new THREE.Color('#F5B818'), // 银杏璀璨纯金
    new THREE.Color('#F8C822'), // 灿烂金黄
    new THREE.Color('#E06414'), // 熟透南瓜橙
    new THREE.Color('#EA781A'), // 暖阳柿红橙
    new THREE.Color('#B65416'), // 焦糖琥珀红褐
  ]
  // 冬季：枝头覆雪与晶莹雾凇（纯净雪白，带淡淡冰蓝微光）
  const winterSnowCanopy = [
    new THREE.Color('#EEF4F8'),
    new THREE.Color('#F6FAFC'),
    new THREE.Color('#E0EAF0'),
    new THREE.Color('#D8E4EC'),
  ]

  const pineSpringPalette = [
    new THREE.Color('#2A683E'), // 经典高山云杉深绿
    new THREE.Color('#357A4C'), // 鲜活冷杉嫩梢绿
    new THREE.Color('#225834'), // 阴翳暗松针绿
    new THREE.Color('#408C56'), // 向阳高光冷杉绿
    new THREE.Color('#2D6E42'), // 浓密常青绿
  ]
  const pineSummerPalette = [
    new THREE.Color('#1A4A28'),
    new THREE.Color('#225832'),
    new THREE.Color('#163E20'),
    new THREE.Color('#1E502C'),
  ]
  const pineAutumnPalette = [
    new THREE.Color('#7E621C'), // 金古铜梢头
    new THREE.Color('#8F7224'), // 暖金褐针叶
    new THREE.Color('#6B5618'), // 苍苍秋松
    new THREE.Color('#506028'), // 暗金松绿
  ]
  const pineWinterPalette = [
    new THREE.Color('#224030'), // 冬日寒松深墨绿
    new THREE.Color('#1C3626'),
  ]

  function updateSeason(season) {
    const winter = season === 'winter'
    const autumn = season === 'autumn'
    const summer = season === 'summer'
    const spring = season === 'spring'

    // 1. 松树积雪与野花显示
    snowMesh.visible = windUniforms.snow.value>.08
    flowerMesh.visible = stems.visible = centers.visible = !winter
    // 冬季大雪压顶，草丛与低矮灌木深埋厚雪之下
    meadow.visible = !winter
    shrubMesh.visible = !winter

    // 2. 草地基底色温随季节整体转变
    if (mats.grass) {
      if (spring) mats.grass.color.set('#FFFFFF') // 鲜嫩黄绿春草 (显示原生顶点渐变)
      else if (summer) mats.grass.color.set('#64C848') // 浓郁深润夏草
      else if (autumn) mats.grass.color.set('#D89838') // 100% 灿烂金秋枯草
    }
    if (mats.shrub) {
      if (spring) mats.shrub.color.set('#54883A')
      else if (summer) mats.shrub.color.set('#2E6822')
      else if (autumn) mats.shrub.color.set('#D0681E')
    }

    // 3. 阔叶林树冠色彩戏剧化更迭
    for (let i = 0; i < BN; i++) {
      const v = broadVariants[i]
      let col
      if (spring) {
        // 原型图标志：index 0（小屋左侧）、index 7（草甸中央）、index 10（湖畔草坡）为盛开的粉白山樱花
        const isSakura = (i === 0 || i === 7 || i === 10)
        if (isSakura) {
          const sIdx = Math.floor(v * sakuraTones.length)
          col = sakuraTones[sIdx % sakuraTones.length].clone()
        } else {
          const toneIndex = Math.floor(v * springGreenTones.length)
          col = springGreenTones[toneIndex % springGreenTones.length].clone()
        }
      } else if (summer) {
        const sIdx = Math.floor(v * summerTones.length)
        col = summerTones[sIdx % summerTones.length].clone()
      } else if (autumn) {
        // 层林尽染：不同树冠呈现鲜明的枫红、银杏金黄、蜜橙
        const aIdx = (i * 3 + Math.floor(v * 4)) % autumnTones.length
        col = autumnTones[aIdx].clone()
      } else {
        const wIdx = Math.floor(v * winterSnowCanopy.length)
        col = winterSnowCanopy[wIdx % winterSnowCanopy.length].clone()
      }
      broadCanopyMesh.setColorAt(i, col)
    }
    broadCanopyMesh.instanceColor.needsUpdate = true

    // 4. 高山冷杉针叶色彩
    for (let i = 0; i < PN; i++) {
      let pCol
      if (spring) pCol = pineSpringPalette[i % pineSpringPalette.length]
      else if (summer) pCol = pineSummerPalette[i % pineSummerPalette.length]
      else if (autumn) pCol = pineAutumnPalette[i % pineAutumnPalette.length]
      else pCol = pineWinterPalette[i % pineWinterPalette.length]
      pineMesh.setColorAt(i, pCol)
    }
    pineMesh.instanceColor.needsUpdate = true
  }

  updateSeason('spring')
  function setSnow(amount,wet) {
    windUniforms.snow.value=amount
    windUniforms.wet.value=wet
    snowMesh.visible=amount>.055
  }
  const farPine=pineGeometry(true)
  farPine.trunk.dispose()
  const simpleFlower=new THREE.CircleGeometry(.004,6).rotateX(-Math.PI/2)
  const treeCenter=new THREE.Vector3(0,.35,-.24)
  function updateDetail(camera){
    const eye=camera.position
    for(const tile of meadow.children){
      const distance=eye.distanceTo(tile.boundingSphere.center)
      const near=distance<(tile.geometry===tuftGeo ? .68 : .58)
      tile.geometry=near?tuftGeo:simpleTuft
    }
    const close=eye.distanceTo(treeCenter)<(pineMesh.geometry===pGreenGeo?1.28:1.15)
    pineMesh.geometry=close?pGreenGeo:farPine.green
    snowMesh.geometry=close?pSnowGeo:farPine.snow
    const flowers=eye.length()<(flowerMesh.geometry===flowerGeo?1.32:1.18)
    flowerMesh.geometry=flowers?flowerGeo:simpleFlower
    centers.visible=stems.visible=flowerMesh.visible && flowers
  }
  function dispose(){
    for(const geo of [simpleTuft,tuftGeo,pGreenGeo,pSnowGeo,farPine.green,farPine.snow,simpleFlower,flowerGeo])geo.dispose()
    group.traverse(o=>{if(o.isInstancedMesh)o.dispose()})
  }
  return { group, updateSeason, setSnow, pineMesh, broadCanopyMesh, updateDetail, dispose }
}

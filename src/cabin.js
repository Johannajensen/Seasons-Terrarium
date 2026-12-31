// 山间原木小屋：水平堆叠原木、转角交错榫卯、雪松木瓦双坡屋顶、白框十字窗格与黑色木百叶窗板、石砌烟囱与炊烟、入户石板台阶与雨水桶。
// 严格对标参考图 (media_1794984441540_d85b9858.jpg) 真实高山木屋建筑形制。
import * as THREE from 'three'
import { merge as mergeGeometries } from './kit/geo.js'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { rng, metricUV } from './kit/textures.js'
import { heightAt } from './terrain.js'

export const CABIN = { x: -0.38, z: 0.18, angle: -0.08 }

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

  const random = rng(2871)
  // Bake small pieces into one draw call per finish.
  const wood = [], masonry = [], hardware = [], amber = [], brass = []
  function piece(parts,g,x,y,z,tint) {
    g.translate(x,y,z)
    const c = new THREE.Color(tint)
    const colors = new THREE.BufferAttribute(new Float32Array(g.attributes.position.count*3),3)
    for(let i=0;i<colors.count;i++) colors.setXYZ(i,c.r,c.g,c.b)
    g.setAttribute('color',colors)
    parts.push(g)
  }
  function block(parts,x,y,z,w,h,d,color,r=0.00032) {
    piece(parts,new RoundedBoxGeometry(w,h,d,1,r),x,y,z,color)
  }
  const cedar = ['#a55c32','#b96b39','#bb7543','#94512c','#c27b48']
  const slate = ['#414c51','#526168','#46565e','#65747a','#495961']
  const stone = ['#999081','#867d71','#6d685e','#ac9e88']
  const pick = colors => colors[Math.floor(random()*colors.length)]
  const tierH=H/9
  for(let k=0;k<9;k++) {
    const y=0.012+(k+0.5)*tierH
    for(const sign of [-1,1]) {
      // Recess siding behind trim, with alternating interlocked ends.
      const front = new THREE.CylinderGeometry(tierH*0.52,tierH*0.52,W+(k%2?0.011:0.023),14)
      front.rotateZ(Math.PI/2)
      front.scale(1,1,0.83)
      piece(wood,front,0,y,sign*(D/2-0.0016),pick(cedar))
      const end = new THREE.CylinderGeometry(tierH*0.52,tierH*0.52,D+(k%2?0.022:0.01),14)
      end.rotateX(Math.PI/2)
      piece(wood,end,sign*(W/2-0.002),y,0,pick(cedar))
    }
  }
  const gableRise=roofH*overhangZ/(D/2+overhangZ)
  // 山墙三角区原木填充 (Gable Wall Triangular Sidings)
  for (const sx of [-1, 1]) {
    const tri = new THREE.Shape()
    tri.moveTo(-D / 2, -0.001)
    tri.lineTo(-D / 2, gableRise)
    tri.lineTo(0, roofH)
    tri.lineTo(D / 2, gableRise)
    tri.lineTo(D / 2, -0.001)
    tri.closePath()
    const g = new THREE.ExtrudeGeometry(tri, { depth: 0.006, bevelEnabled: false })
    g.rotateY(Math.PI / 2)
    g.translate(sx * W / 2 - 0.003, roofY, 0)
    metricUV(g, 0.28, { along: 'z' })
    wallGeos.push(g)
  }

  const mergedWallGeo = mergeGeometries(wallGeos)
  const wallMesh = new THREE.Mesh(mergedWallGeo, mats.cabinWall)
  wallMesh.castShadow = true
  wallMesh.receiveShadow = true
  group.add(wallMesh)

  // 3. 双坡雪松木瓦屋顶 (Gabled Cedar Shingle Roof)
  const roofGeos = []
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
    // Staggered overlapping shingles, slightly lifted at the lower lip.
    for(let row=0;row<9;row++) {
      const stagger=(row%2)*0.5
      for(let i=0;i<14+stagger;i++) {
        const left=Math.max(0,i-stagger), right=Math.min(14,i+1-stagger)
        const run=(row+0.50)*slopeLen/9
        const x=((left+right)/28-0.5)*roofW
        const surf=0.0043+random()*0.00045
        const tile=new THREE.BoxGeometry((right-left)*roofW/14-0.00017,0.0016,slopeLen/9+0.0018+random()*0.0009)
        tile.rotateX(rot-side*0.098)
        piece(wood,tile,x,roofY+roofH-run*Math.sin(pitchAngle)+surf*Math.cos(rot),
          side*run*Math.cos(rot)+surf*Math.sin(rot),pick(slate))
      }
    }

  }

  // 屋脊盖板梁 (Ridge Capping Timber)
  const ridgeBeam = new THREE.BoxGeometry(roofW + 0.004, 0.007, 0.010)
  ridgeBeam.translate(0, roofY + roofH + 0.006, 0)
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
  const fascia = new THREE.MeshStandardMaterial({color:0x5f3823,roughness:0.87})
  const roofMesh = new THREE.Mesh(roofGeo, fascia)
  roofMesh.castShadow = true
  roofMesh.receiveShadow = true
  group.add(roofMesh)

  // One continuous drift over both slopes, with a soft ridge, scalloped
  // eaves and a thinner patch beside the warm chimney.
  const cover = new THREE.PlaneGeometry(roofW+.006,D+2*overhangZ+.009,86,70)
  cover.rotateX(-Math.PI/2)
  const coords=cover.attributes.position
  const bare=new Float32Array(coords.count), depth=new Float32Array(coords.count)
  const sm=THREE.MathUtils.smoothstep
  for(let i=0;i<coords.count;i++) {
    const x=coords.getX(i),z=coords.getZ(i)
    const edge=sm(Math.abs(z),.057,.0665)
    const rim=sm(Math.abs(x),.069,.077)
    const roll=Math.sin(312*x+1.4*Math.sin(121*x))+Math.sin(549*x+z*37)*.42
    const bank=.0023*Math.sin(92*x+21*z)+.0013*Math.cos(175*z-42*x)+.00074*Math.sin(325*x-171*z)
    const melt=1-sm(Math.hypot(x+.053,z),.009,.026)
    const zz=z+edge*roll*.0013
    coords.setZ(i,zz)
    const ridge=Math.sqrt(zz*zz+.000028)
    bare[i]=roofY+roofH-ridge*Math.tan(pitchAngle)+.0048-.0025*rim-.0013*edge
    depth[i]=Math.max(.0005,.0115+bank+.0022*edge*roll-.006*melt-.005*rim-.004*edge)
  }
  const roofSnowMesh=new THREE.Mesh(cover,mats.roofSnow)
  roofSnowMesh.name='随风堆积的屋面积雪'
  roofSnowMesh.castShadow=roofSnowMesh.receiveShadow=true
  roofSnowMesh.visible=false
  let previous=-1
  function setSnow(amount) {
    roofSnowMesh.visible=amount>.018
    if(!roofSnowMesh.visible || Math.abs(previous-amount)<.006) return
    previous=amount
    for(let i=0;i<coords.count;i++) coords.setY(i,bare[i]+depth[i]*amount)
    coords.needsUpdate=true
    cover.computeVertexNormals()
    cover.computeBoundingSphere()
  }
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
    glass.translate(facing === 'x' ? cx - 0.002 : cx, cy, facing === 'x' ? cz : cz - Math.sign(cz)*0.0016)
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
    cx: W / 2 + 0.0046, cy: 0.012 + 0.038, cz: 0.0,
    facing: 'x', width: 0.042, height: 0.036, isSixPane: true,
  })

  // 窗 2: 正前入户面窗户 (+Z 侧，门左侧对开窗，对标参考图一入户面特征)
  buildWindow({
    cx: -0.026, cy: 0.012 + 0.038, cz: D / 2 + 0.0038,
    facing: 'z', width: 0.028, height: 0.028, isSixPane: false,
  })

  // 窗 3: 后背通风小窗 (-Z 侧)
  buildWindow({
    cx: -0.015, cy: 0.012 + 0.040, cz: -D / 2 - 0.0038,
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
  stepGeo.translate(doorX, 0.009, doorZ + 0.010)
  const stepMesh = new THREE.Mesh(stepGeo,new THREE.MeshStandardMaterial({color:0x978b77}))
  stepMesh.castShadow = true
  stepMesh.receiveShadow = true
  group.add(stepMesh)

  // 6. 经典雨水收集木桶 (Rustic Rain Barrel at Corner)
  // 严格贴合参考图一：位于正前右转角处的复古雨水收集桶
  const barrelGroup = new THREE.Group()
  barrelGroup.name = '雨水桶'
  const barrelR = 0.009, barrelH = 0.020
  const barrelX = W / 2 + 0.005, barrelZ = D / 2 + 0.005, barrelY = 0.012 + barrelH / 2
  const barrelGeo = new THREE.CylinderGeometry(barrelR * 0.95, barrelR * 0.85, barrelH, 18, 1, true)
  metricUV(barrelGeo, 0.10, { along: 'y' })
  const barrelMesh = new THREE.Mesh(barrelGeo, new THREE.MeshStandardMaterial({color:0x89512b,roughness:0.83}))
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
  const barrelWater = new THREE.Mesh(new THREE.CircleGeometry(barrelR * 0.91, 18), new THREE.MeshStandardMaterial({color:0x325f61,roughness:0.18}))
  barrelWater.rotation.x = -Math.PI / 2
  barrelWater.position.set(barrelX, barrelY + barrelH * 0.46, barrelZ)
  barrelGroup.add(barrelWater)
  const rim=new THREE.TorusGeometry(barrelR*0.932,0.00069,6,20)
  rim.rotateX(Math.PI/2)
  piece(wood,rim,barrelX,barrelY+barrelH*0.5,barrelZ,'#be844d')
  for(let j=0;j<16;j++) {
    const angle=j*Math.PI/8
    const stave=new THREE.BoxGeometry(0.00295,barrelH,0.00058)
    stave.rotateX(0.045)
    stave.rotateY(angle)
    piece(wood,stave,barrelX+0.00815*Math.sin(angle),barrelY,barrelZ+0.00815*Math.cos(angle),pick(cedar))
  }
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
  const capMesh = new THREE.Mesh(capGeo,new THREE.MeshStandardMaterial({color:0x58524c}))
  capMesh.castShadow = true
  group.add(capMesh)

  // 黑色铸铁出烟排口 (Iron Flue Collar)
  const flueGeo = new THREE.CylinderGeometry(0.0055, 0.006, 0.006, 10)
  flueGeo.translate(chimX, capY + capH / 2 + 0.003, chimZ)
  const flueMesh = new THREE.Mesh(flueGeo, mats.ironHardware)
  group.add(flueMesh)

  // 8. 袅袅炊烟微粒链 (Soft Natural Curling Smoke Plume)
  // Gable braces, attic light and trim.
  for (const sign of [-1,1]) {
    const x=sign*(W/2+0.004)
    block(wood,x,roofY+0.002,0,0.004,0.005,D+0.004,'#653719')
    for(let j=-6;j<=6;j++) {
      const h=roofH-0.006-Math.abs(j)*0.005
      block(wood,x,roofY+0.003+h/2,j*0.0065,0.0024,h,0.0062,pick(cedar))
    }
    const trim=new THREE.TorusGeometry(0.0075,0.00135,7,24)
    trim.rotateY(Math.PI/2)
    piece(brass,trim,x+sign*0.0027,roofY+0.020,0,'#e3bd81')
    const port=new THREE.CylinderGeometry(0.0074,0.0074,0.001,24)
    port.rotateZ(Math.PI/2)
    piece(amber,port,x+sign*0.0024,roofY+0.020,0,'#ffe3a2')
    block(hardware,x+sign*0.0033,roofY+0.02,0,0.001,0.014,0.001,'#60371f')
    block(hardware,x+sign*0.0033,roofY+0.02,0,0.001,0.001,0.014,'#60371f')
    for(let j=0;j<13;j++) block(masonry,(j-6)*0.0106,0.004,sign*0.055,0.01035,0.015,0.005,pick(stone),0.0012)
    for(let j=0;j<10;j++) block(masonry,sign*0.07,0.004,(j-4.5)*0.0107,0.005,0.015,0.0104,pick(stone),0.001)
  }
  for(let k=0;k<5;k++) for(let j=0;j<2;j++) for(const sign of [-1,1]) {
    const y=chimH-0.004-k*0.008
    block(masonry,chimX+(j-0.5)*0.013,y,sign*0.012,0.0129,0.0078,0.004,pick(stone),0.0009)
    block(masonry,chimX+sign*0.012,y,(j-0.5)*0.011,0.004,0.0078,0.0108,pick(stone),0.0009)
  }
  for(let i=-2;i<=2;i++) block(wood,doorX+i*0.00465,doorY,doorZ+0.003,0.00445,doorH,0.0015,'#325451')
  for(const k of [-1,1]) block(hardware,doorX-0.006,doorY+k*0.014,doorZ+0.004,0.011,0.002,0.001,'#322a23')
  piece(brass,new THREE.SphereGeometry(0.00155,10,7),doorX+0.008,doorY,doorZ+0.005,'#ffbc53')
  block(masonry,doorX,0.003,doorZ+0.024,0.041,0.008,0.013,'#a4957a',0.0015)
  // A brass porch lantern and a small stack of split firewood.
  const lx=0.042, ly=0.052, lz=0.052
  block(hardware,lx,ly+0.008,lz-0.004,0.002,0.002,0.012,'#3b2922')
  block(amber,lx,ly,lz,0.0055,0.008,0.0055,'#ffd585')
  for(const k of [-1,1]) block(brass,lx,ly+k*0.0046,lz,0.008,0.0016,0.008,'#aa7436')
  piece(hardware,new THREE.CylinderGeometry(0.001,0.006,0.004,4),lx,ly+0.006,lz,'#41352d')
  for(let row=0;row<3;row++) for(let j=0;j<6-row;j++) {
    const z=(j-(5-row)/2)*0.0064,y=0.015+row*0.0056
    const log=new THREE.CylinderGeometry(0.0032,0.0031,0.014,8)
    log.rotateZ(Math.PI/2)
    piece(wood,log,0.068,y,z,'#613a23')
    const cut=new THREE.CircleGeometry(0.00265,9)
    cut.rotateY(Math.PI/2)
    piece(wood,cut,0.0751,y,z,pick(cedar))
  }
  for(const [parts,label,metal] of [[wood,'木瓦与原木',0],[masonry,'石砌饰面',0],[hardware,'铸铁五金',0.35],[brass,'黄铜细部',0.52],[amber,'门廊灯与阁窗',0]]) {
    const mat = new THREE.MeshStandardMaterial({vertexColors:true,metalness:metal,roughness:0.75-metal*0.65})
    if(parts===wood) {
      mat.onBeforeCompile=shader=>{
        shader.vertexShader='varying vec3 vTimber;\n'+shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vTimber=position;')
        shader.fragmentShader='varying vec3 vTimber;\n'+shader.fragmentShader.replace('#include <color_fragment>',`
          #include <color_fragment>
          vec3 pt=vTimber*1000.;
          float axis=abs(pt.x)>55.?pt.z:pt.x;
          float grain=pt.y*5.1+sin(axis*.19)+0.48*sin(axis*.55+pt.y);
          float cedarTone=.94+.057*sin(grain)+.048*sin(grain*2.4)+.05*sin(grain*.16);
          float shaleTone=.92+.045*sin(pt.x*1.1+sin(pt.z*.35))+.045*sin(pt.z*1.3+sin(pt.x*.25));
          diffuseColor.rgb *= diffuseColor.b>diffuseColor.r ? shaleTone : cedarTone;
        `)
      }
    }
    if(parts===amber) {mat.emissive.set('#ff981e');mat.emissiveIntensity=2.6}
    const mesh=new THREE.Mesh(mergeGeometries(parts),mat)
    mesh.name=label
    mesh.receiveShadow=true
    mesh.castShadow=parts!==amber
    group.add(mesh)
  }
  const smokes = []
  const smokeOrigin = new THREE.Vector3(chimX, capY + capH / 2 + 0.008, chimZ)
  const SMOKE_COUNT = 24
  for (let i = 0; i < SMOKE_COUNT; i++) {
    const sp = new THREE.Sprite(mats.smoke.clone())
    sp.renderOrder=5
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
      sp.position.y += life * 0.17
      sp.position.x += life * life * 0.065 + Math.sin(t * 0.75 + i) * 0.007 * life
      sp.position.z += life * life * 0.045 + Math.cos(t * 0.60 + i * 1.8) * 0.008 * life
      const size = 0.014 + life * 0.085
      sp.scale.set(size, size, 1)
      sp.material.opacity = 0.56 * (1.0 - life) * Math.min(1.0, life * 7.0 + 0.15)
    }
  }
  updateSmoke(2.5)

  function updateSeason(season) {
    if(previous<0 && season==='winter') setSnow(.66)
  }
  updateSeason('spring')

  return { group, updateSeason, updateSmoke, setSnow }
}

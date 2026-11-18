// 高山飞鸟群：流线型飞鸟生物模型、多段柔韧铰接双翼（翼展波状起伏）、金喙与高山燕鸥羽色、优美编队翱翔与气流滑翔。
import * as THREE from 'three'

export function createBirds() {
  const group = new THREE.Group()
  group.name = '高山飞鸟群'

  // 羽毛 PBR 材质：丝滑微反光纯白腹羽 + 浅灰银翼
  const bodyFeatherMat = new THREE.MeshStandardMaterial({
    name: '飞鸟 · 腹背白羽',
    color: '#FAFCFF',
    roughness: 0.38,
    metalness: 0.02,
    side: THREE.DoubleSide,
  })

  // 初级飞羽翼尖暗灰飞梢材质（如高山燕鸥与鹰隼）
  const wingTipMat = new THREE.MeshStandardMaterial({
    name: '飞鸟 · 飞羽尖梢',
    color: '#6A7684',
    roughness: 0.42,
    metalness: 0.05,
    side: THREE.DoubleSide,
  })

  // 鸟喙材质：暖金琥珀色
  const beakMat = new THREE.MeshStandardMaterial({
    name: '飞鸟 · 琥珀喙',
    color: '#E89626',
    roughness: 0.28,
    metalness: 0.12,
  })

  // 眼睛材质：黑曜石圆点
  const eyeMat = new THREE.MeshBasicMaterial({
    name: '飞鸟 · 眼睛',
    color: '#141414',
  })

  const birdCount = 7
  const birds = []

  // 编队相对偏移（紧凑优雅的小微型 V 字队形）
  const formationOffsets = [
    [0.00, 0.00, 0.00],
    [-0.012, -0.003, -0.010],
    [0.013, -0.002, -0.009],
    [-0.024, -0.005, -0.020],
    [0.025, -0.004, -0.019],
    [-0.035, -0.006, -0.030],
    [0.036, -0.005, -0.028],
  ]

  for (let i = 0; i < birdCount; i++) {
    const birdRoot = new THREE.Group()
    birdRoot.name = `飞鸟 ${i + 1}`

    // 1. 躯干与头部（流畅的多段空气动力学生物梭体）
    const bodyGroup = new THREE.Group()

    // 饱满胸腹部
    const chestGeo = new THREE.SphereGeometry(0.0035, 7, 6)
    chestGeo.scale(0.85, 0.95, 1.85)
    const chest = new THREE.Mesh(chestGeo, bodyFeatherMat)
    chest.castShadow = true
    bodyGroup.add(chest)

    // 锥形收拢后背与尾根
    const rearGeo = new THREE.ConeGeometry(0.0030, 0.012, 6)
    rearGeo.rotateX(-Math.PI / 2)
    rearGeo.translate(0, 0, -0.008)
    const rear = new THREE.Mesh(rearGeo, bodyFeatherMat)
    bodyGroup.add(rear)

    // 优雅小巧的鸟头
    const headGeo = new THREE.SphereGeometry(0.0022, 6, 5)
    const head = new THREE.Mesh(headGeo, bodyFeatherMat)
    head.position.set(0, 0.0015, 0.007)
    bodyGroup.add(head)

    // 金黄锐利鸟喙
    const beakGeo = new THREE.ConeGeometry(0.0010, 0.0045, 5)
    beakGeo.rotateX(Math.PI / 2)
    const beak = new THREE.Mesh(beakGeo, beakMat)
    beak.position.set(0, 0.0012, 0.0105)
    bodyGroup.add(beak)

    // 左右黑曜石眼睛
    for (const side of [-1, 1]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.00045, 4, 4), eyeMat)
      eye.position.set(side * 0.0016, 0.0022, 0.0076)
      bodyGroup.add(eye)
    }

    // 展开的分叉燕尾 (Notched Forked Tail)
    const tailGeo = new THREE.BufferGeometry()
    const tVerts = new Float32Array([
      -0.0018, 0.0004, -0.012,
      0.0018, 0.0004, -0.012,
      0.0, -0.0002, -0.019,
      // 左叉尖
      -0.0035, 0.0006, -0.023,
      -0.0018, 0.0004, -0.012,
      0.0, -0.0002, -0.019,
      // 右叉尖
      0.0, -0.0002, -0.019,
      0.0018, 0.0004, -0.012,
      0.0035, 0.0006, -0.023,
    ])
    tailGeo.setAttribute('position', new THREE.BufferAttribute(tVerts, 3))
    tailGeo.computeVertexNormals()
    const tail = new THREE.Mesh(tailGeo, bodyFeatherMat)
    bodyGroup.add(tail)

    birdRoot.add(bodyGroup)

    // 2. 双段柔韧铰接双翼系统 (Inner Arm + Outer Primary Wing)
    // 左翼
    const leftInnerPivot = new THREE.Group()
    leftInnerPivot.position.set(-0.0022, 0.0018, 0.002)

    // 内翼曲面片
    const lInnerGeo = new THREE.BufferGeometry()
    const lInVerts = new Float32Array([
      0, 0, 0.003,
      -0.013, 0.0015, 0.001,
      0, 0, -0.004,
      -0.013, 0.0015, 0.001,
      -0.012, 0.0005, -0.005,
      0, 0, -0.004,
    ])
    lInnerGeo.setAttribute('position', new THREE.BufferAttribute(lInVerts, 3))
    lInnerGeo.computeVertexNormals()
    const lInnerMesh = new THREE.Mesh(lInnerGeo, bodyFeatherMat)
    leftInnerPivot.add(lInnerMesh)

    // 左外翼与翼尖（铰接在内翼末端）
    const leftOuterPivot = new THREE.Group()
    leftOuterPivot.position.set(-0.013, 0.0015, 0.001)

    const lOutGeo = new THREE.BufferGeometry()
    const lOutVerts = new Float32Array([
      0, 0, 0.000,
      -0.018, 0.0022, -0.003,
      0, -0.001, -0.006,
      // 飞羽尖梢
      -0.018, 0.0022, -0.003,
      -0.022, 0.0032, -0.007,
      0, -0.001, -0.006,
    ])
    lOutGeo.setAttribute('position', new THREE.BufferAttribute(lOutVerts, 3))
    lOutGeo.computeVertexNormals()
    const lOutMesh = new THREE.Mesh(lOutGeo, wingTipMat)
    leftOuterPivot.add(lOutMesh)
    leftInnerPivot.add(leftOuterPivot)
    birdRoot.add(leftInnerPivot)

    // 右翼
    const rightInnerPivot = new THREE.Group()
    rightInnerPivot.position.set(0.0022, 0.0018, 0.002)

    const rInnerGeo = new THREE.BufferGeometry()
    const rInVerts = new Float32Array([
      0, 0, 0.003,
      0, 0, -0.004,
      0.013, 0.0015, 0.001,
      0.013, 0.0015, 0.001,
      0, 0, -0.004,
      0.012, 0.0005, -0.005,
    ])
    rInnerGeo.setAttribute('position', new THREE.BufferAttribute(rInVerts, 3))
    rInnerGeo.computeVertexNormals()
    const rInnerMesh = new THREE.Mesh(rInnerGeo, bodyFeatherMat)
    rightInnerPivot.add(rInnerMesh)

    const rightOuterPivot = new THREE.Group()
    rightOuterPivot.position.set(0.013, 0.0015, 0.001)

    const rOutGeo = new THREE.BufferGeometry()
    const rOutVerts = new Float32Array([
      0, 0, 0.000,
      0, -0.001, -0.006,
      0.018, 0.0022, -0.003,
      // 飞羽尖梢
      0.018, 0.0022, -0.003,
      0, -0.001, -0.006,
      0.022, 0.0032, -0.007,
    ])
    rOutGeo.setAttribute('position', new THREE.BufferAttribute(rOutVerts, 3))
    rOutGeo.computeVertexNormals()
    const rOutMesh = new THREE.Mesh(rOutGeo, wingTipMat)
    rightOuterPivot.add(rOutMesh)
    rightInnerPivot.add(rightOuterPivot)
    birdRoot.add(rightInnerPivot)

    // 个体尺寸：小巧空灵的高山飞鸟（约原有尺寸 1/4，符合微缩生态箱真实比例）
    const scale = 0.28 + (i % 3) * 0.03
    birdRoot.scale.setScalar(scale)

    group.add(birdRoot)
    birds.push({
      root: birdRoot,
      leftInner: leftInnerPivot,
      leftOuter: leftOuterPivot,
      rightInner: rightInnerPivot,
      rightOuter: rightOuterPivot,
      offset: formationOffsets[i],
      phase: i * 0.73,
      flapSpeed: 11.5 + (i % 3) * 1.2,
    })
  }

  // 优雅的高空盘旋巡游航线（盘旋于高山与云海之间）
  const PATH = {
    cx: 0.05, cz: -0.16, cy: 0.72,
    rx: 0.42, rz: 0.26, ry: 0.042,
    speed: 0.22,
  }

  function getPathPoint(u, out = new THREE.Vector3()) {
    const angle = u * Math.PI * 2
    const x = PATH.cx + Math.cos(angle) * PATH.rx
    const z = PATH.cz + Math.sin(angle) * PATH.rz
    const y = PATH.cy + Math.sin(angle * 2.0) * PATH.ry
    return out.set(x, y, z)
  }

  const p0 = new THREE.Vector3()
  const p1 = new THREE.Vector3()
  const dir = new THREE.Vector3()

  function update(elapsed) {
    const leaderU = (elapsed * PATH.speed * 0.16) % 1.0
    getPathPoint(leaderU, p0)
    getPathPoint(leaderU + 0.01, p1)
    dir.subVectors(p1, p0).normalize()

    // 编队朝向
    const leaderYaw = Math.atan2(-dir.z, dir.x) + Math.PI / 2
    // 转弯横滚倾斜角 (Banking Curve)
    const turnCurvature = Math.sin(leaderU * Math.PI * 2)
    const bankAngle = turnCurvature * 0.28

    for (const b of birds) {
      const u = leaderU
      getPathPoint(u, p0)
      getPathPoint(u + 0.01, p1)
      dir.subVectors(p1, p0).normalize()

      const cosY = Math.cos(leaderYaw), sinY = Math.sin(leaderYaw)
      const ox = b.offset[0] * cosY - b.offset[2] * sinY
      const oz = b.offset[0] * sinY + b.offset[2] * cosY
      const oy = b.offset[1] + Math.sin(elapsed * 2.2 + b.phase) * 0.007

      b.root.position.set(p0.x + ox, p0.y + oy, p0.z + oz)
      b.root.rotation.set(0, leaderYaw, bankAngle)

      // 真实自然扑翼与气流滑翔规律（扑击 1.3 秒，展翼迎风滑翔 2.2 秒）
      const flapCycle = (elapsed * 0.55 + b.phase * 0.35) % 3.6
      let innerFlap = 0
      let outerFlap = 0
      if (flapCycle < 1.4) {
        // 振翅阶段：内翼主升降，外翼带微相位滞后，形成逼真羽翼波浪柔韧感
        const t = elapsed * b.flapSpeed + b.phase
        innerFlap = Math.sin(t) * 0.52
        outerFlap = Math.sin(t - 0.45) * 0.36
      } else {
        // 迎风滑翔阶段：双翼微上扬 V 字空气动力学微升力，伴随微小气流颠簸
        innerFlap = -0.06 + Math.sin(elapsed * 1.8 + b.phase) * 0.03
        outerFlap = -0.04 + Math.sin(elapsed * 2.4 + b.phase) * 0.02
      }

      b.leftInner.rotation.z = innerFlap
      b.leftOuter.rotation.z = outerFlap
      b.rightInner.rotation.z = -innerFlap
      b.rightOuter.rotation.z = -outerFlap
    }
  }

  return { group, update }
}

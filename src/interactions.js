// 画布交互工具：手势默认模式（支持任意模式下点击水面产生动态同心波纹与折射倒影）、风、云、雾。
import * as THREE from 'three'
import { GROUND, LAKE, RIVER_CURVE, riverHalfWidthAt } from './terrain.js'

export function createToolInteractions({
  canvas, camera, controls, signal, terrain, water, clouds, mist, climate, windUniforms, vehicle, onVehicleClick,
}) {
  const raycaster = new THREE.Raycaster()
  const ndc = new THREE.Vector2()
  const cloudPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -0.86)
  const groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -GROUND)
  const hit = new THREE.Vector3()
  let tool = 'hand'
  let lastRippleAt = 0
  let lastRipplePoint = new THREE.Vector3(99, 0, 99)

  let downPos = new THREE.Vector2()
  let downTime = 0
  let pressed=null
  let activeCloud = null
  let pendingWind=null
  const dragPlane = new THREE.Plane()
  const camDir = new THREE.Vector3()
  const vehiclePos = new THREE.Vector3()

  function isVehicleHit() {
    if (!vehicle) return false
    const direct = raycaster.intersectObject(vehicle, true)
    vehicle.getWorldPosition(vehiclePos)
    const vanDist = camera.position.distanceTo(vehiclePos)
    const hitRadius = Math.max(0.02, vanDist * 0.018)
    if (direct.length === 0 && raycaster.ray.distanceSqToPoint(vehiclePos) > hitRadius * hitRadius) return false
    const targetDist = direct.length > 0 ? direct[0].distance : vanDist
    const terrainHits = raycaster.intersectObject(terrain, false)
    return !terrainHits.length || terrainHits[0].distance >= targetDist - 0.025
  }

  function locate(event, cloud = false) {
    const rect = canvas.getBoundingClientRect()
    if (!rect.width || !rect.height) return null
    ndc.set(((event.clientX - rect.left) / rect.width) * 2 - 1,
      -((event.clientY - rect.top) / rect.height) * 2 + 1)
    raycaster.setFromCamera(ndc, camera)
    if (cloud) return raycaster.ray.intersectPlane(cloudPlane, hit)
    const hits = raycaster.intersectObjects([terrain, water.group], true)
    if (hits.length) return hit.copy(hits[0].point)
    return raycaster.ray.intersectPlane(groundPlane, hit)
  }

  function inside(p) {
    p.x = THREE.MathUtils.clamp(p.x, -0.72, 0.72)
    p.z = THREE.MathUtils.clamp(p.z, -0.32, 0.32)
    return p
  }

  function isWaterHit(point, hits = []) {
    if(water.isSurface)return water.isSurface(hits[0])
    if (hits.some(h => h.object?.name && /水|河|湖|潭/.test(h.object.name))) return true
    if (!point) return false
    // 1. 湖泊区域判断
    const el = ((point.x - LAKE.x) / (LAKE.rx + 0.035)) ** 2 + ((point.z - LAKE.z) / (LAKE.rz + 0.035)) ** 2
    if (el <= 1.15 && Math.abs(point.y - LAKE.level) < 0.09) return true
    // 2. 瀑布跌水深潭判断
    if (Math.hypot(point.x - (-0.055), point.z - (-0.088)) < 0.075) return true
    // 3. 河流深切沟渠全线判断
    for (let i = 0; i <= 40; i++) {
      const pt = RIVER_CURVE.getPoint(i / 40)
      const halfW = riverHalfWidthAt(pt.z)
      if (Math.hypot(point.x - pt.x, point.z - pt.z) < halfW + 0.030) return true
    }
    return false
  }

  function gustAt(p) {
    inside(p)
    climate.gust = Math.min(1.35, climate.gust + 0.5)
    windUniforms.gust.value.set(p.x, p.z, 0.42, climate.gust)
    const now = performance.now()
    if (now - lastRippleAt > 85 && p.distanceToSquared(lastRipplePoint) > 0.00012) {
      water.addRipple(p.x, p.z, 0.85 + Math.min(0.5, climate.gust * 0.3))
      lastRippleAt = now
      lastRipplePoint.copy(p)
    }
  }

  function onPointerMove(event) {
    if (activeCloud) {
      const rect = canvas.getBoundingClientRect()
      if (rect.width && rect.height) {
        ndc.set(((event.clientX - rect.left) / rect.width) * 2 - 1,
          -((event.clientY - rect.top) / rect.height) * 2 + 1)
        raycaster.setFromCamera(ndc, camera)
        const planeHit = new THREE.Vector3()
        if (raycaster.ray.intersectPlane(dragPlane, planeHit)) {
          clouds.dragPinch(activeCloud, planeHit, camera)
        }
      }
      return
    }

    if (tool === 'hand') {
      const rect = canvas.getBoundingClientRect()
      if (rect.width && rect.height) {
        ndc.set(((event.clientX - rect.left) / rect.width) * 2 - 1,
          -((event.clientY - rect.top) / rect.height) * 2 + 1)
        raycaster.setFromCamera(ndc, camera)
        const cloudMeshes = typeof clouds.getCloudMeshes === 'function' ? clouds.getCloudMeshes() : []
        const cloudHits = raycaster.intersectObjects(cloudMeshes, false)
        if (cloudHits.length > 0) {
          canvas.style.cursor = 'grab'
          return
        } else if (isVehicleHit()) {
          canvas.style.cursor = 'pointer'
          return
        } else if (controls.enabled) {
          canvas.style.cursor = 'default'
        }
      }
    }

    if (tool !== 'wind') return
    pendingWind=event
  }

  function onPointerDown(event) {
    if (event.button !== 0) return
    pressed=event.pointerId
    downPos.set(event.clientX, event.clientY)
    downTime = performance.now()

    const rect = canvas.getBoundingClientRect()
    if (rect.width && rect.height) {
      ndc.set(((event.clientX - rect.left) / rect.width) * 2 - 1,
        -((event.clientY - rect.top) / rect.height) * 2 + 1)
      raycaster.setFromCamera(ndc, camera)

      // 优先检测是否揪中云朵（支持揪角与拖拽）
      const cloudMeshes = typeof clouds.getCloudMeshes === 'function' ? clouds.getCloudMeshes() : []
      const cloudHits = raycaster.intersectObjects(cloudMeshes, false)
      if (cloudHits.length > 0) {
        const hit = cloudHits[0]
        const cloudObj = clouds.findCloudByMesh(hit.object)
        if (cloudObj) {
          activeCloud = cloudObj
          controls.enabled = false // 暂停控制器，专注拖拽云朵！
          canvas.style.cursor = 'grabbing'
          try { canvas.setPointerCapture(event.pointerId) } catch {}

          // 计算接触点在云朵局部归一化坐标 [-0.5, 0.5]
          const localHit = hit.object.worldToLocal(hit.point.clone())
          localHit.x /= 1.3
          localHit.y /= 0.72
          localHit.z /= 1.05

          camera.getWorldDirection(camDir)
          // 采用高度水平面（或极端视角的正对视线平面），拖拽100%直接跟手，绝无Y轴挤压卡死
          if (Math.abs(camDir.y) > 0.12) {
            dragPlane.set(new THREE.Vector3(0, 1, 0), -hit.point.y)
          } else {
            dragPlane.setFromNormalAndCoplanarPoint(camDir.negate(), hit.point)
          }
          clouds.startPinch(cloudObj, localHit, hit.point)
          return
        }
      }
    }

    if (tool === 'cloudy') {
      const p = locate(event, true)
      if (p) { event.preventDefault(); canvas.focus({ preventScroll: true }); clouds.addCloud(p.x, p.z) }
    } else if (tool === 'mist') {
      const p = locate(event, false)
      if (p) { event.preventDefault(); canvas.focus({ preventScroll: true }); mist.addMist(p.x, p.z, p.y) }
    }
  }

  function onPointerUp(event) {
    if(pressed!==event.pointerId)return
    pressed=null
    if (event.button !== 0 && activeCloud === null) return

    if (activeCloud) {
      try { canvas.releasePointerCapture(event.pointerId) } catch {}
      clouds.releasePinch(activeCloud)
      activeCloud = null
      controls.enabled = tool === 'hand'
      canvas.style.cursor = tool === 'hand' ? 'default' : 'crosshair'
      return
    }

    const dist = Math.hypot(event.clientX - downPos.x, event.clientY - downPos.y)
    const duration = performance.now() - downTime

    // 正常观察模式或任意模式下的轻触点击（非拖拽视角）：立即激发水面逼真物理扩散同心波纹与折射倒影
    if (dist < 10 && duration < 450) {
      const rect = canvas.getBoundingClientRect()
      if (rect.width && rect.height) {
        ndc.set(((event.clientX - rect.left) / rect.width) * 2 - 1,
          -((event.clientY - rect.top) / rect.height) * 2 + 1)
        raycaster.setFromCamera(ndc, camera)
        if (tool === 'hand' && onVehicleClick && isVehicleHit()) {
          onVehicleClick()
          return
        }
        const hits = raycaster.intersectObjects([water.group, terrain], true)
        if (hits.length > 0) {
          const p = hits[0].point
          if (isWaterHit(p, hits)) {
            water.addRipple(p.x, p.z, 2.4)
          }
        }
      }
    }
  }

  function setTool(next) {
    pendingWind=null
    tool = next
    controls.enabled = tool === 'hand'
    canvas.dataset.tool = tool
    canvas.style.cursor = tool === 'hand' ? 'grab' : 'crosshair'
  }

  function update(dt) {
    // Trackpads can deliver several moves between two displayed frames.
    if(pendingWind){
      const point=locate(pendingWind)
      pendingWind=null
      if(point)gustAt(point)
    }
    climate.gust = Math.max(0, climate.gust - dt * 0.48)
    windUniforms.gust.value.w = climate.gust
  }

  canvas.addEventListener('pointermove', onPointerMove, { signal })
  canvas.addEventListener('pointerdown', onPointerDown, { signal })
  window.addEventListener('pointerup', onPointerUp, { signal, capture:true })
  signal.addEventListener('abort', () => { canvas.style.cursor = '' }, { once: true })
  setTool('hand')
  return { setTool, update }
}

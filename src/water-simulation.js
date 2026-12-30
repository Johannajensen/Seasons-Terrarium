// 高精交互式高度场水面：参考 evanw/webgl-water 的 addDrop、波动方程离散积分、邻域平均干涉与法线更新。
// CPU 80×80 网格 + RGBA8 纹理，高敏无缝双缓冲模拟；R/G 为 X/Z 斜率，B 为波高。
import * as THREE from 'three'

export function createWaterField({ x, z, rx, rz, size = 80 }) {
  const count = size * size
  const data = new Uint8Array(count * 4)
  let height = new Float32Array(count)
  let velocity = new Float32Array(count)
  let nextHeight = new Float32Array(count)
  let nextVelocity = new Float32Array(count)
  let accumulator = 0
  let drops = 0
  const surface = new Float32Array(count)
  let clock = 0, strength = 0.12
  // Wind waves and the interactive solver feed both the mesh and buoyancy.
  function sample(px,pz) {
    const u = THREE.MathUtils.clamp(((px-x)/(2*rx)+0.5)*size-0.5,0,size-1.001)
    const v = THREE.MathUtils.clamp(((pz-z)/(2*rz)+0.5)*size-0.5,0,size-1.001)
    const i = Math.floor(u)+size*Math.floor(v), f = u%1
    const lerp = THREE.MathUtils.lerp
    return lerp(lerp(surface[i],surface[i+1],f),lerp(surface[i+size],surface[i+size+1],f),v%1)*0.016
  }

  const texture = new THREE.DataTexture(data, size, size, THREE.RGBAFormat, THREE.UnsignedByteType)
  texture.name = '湖面 · 动态高度场'
  texture.minFilter = texture.magFilter = THREE.LinearFilter
  texture.wrapS = texture.wrapT = THREE.ClampToEdgeWrapping
  texture.generateMipmaps = false
  texture.colorSpace = THREE.NoColorSpace

  function updateTexture() {
    const amp = 0.041 + 0.077*strength
    for(let row=0;row<size;row++) for(let col=0;col<size;col++) {
      const i=row*size+col
      const a=((col+0.5)/size-0.5)*2*rx, b=((row+0.5)/size-0.5)*2*rz
      const swell = Math.sin(32*a+13*b-2.36*clock)
                  + 0.63*Math.sin(17*a-46*b-3.07*clock+1.36)
                  + 0.29*Math.sin(76*a+52*b-4.29*clock)
      surface[i]=THREE.MathUtils.clamp(height[i]+amp*swell,-.45,.45)
    }
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
      const i = y * size + x
      const xl = Math.max(0, x - 1), xr = Math.min(size - 1, x + 1)
      const yt = Math.max(0, y - 1), yb = Math.min(size - 1, y + 1)
      const sx = (surface[y * size + xr] - surface[y * size + xl]) * 1.42
      const sz = (surface[yb * size + x] - surface[yt * size + x]) * 1.42
      const o = i * 4
      data[o] = Math.max(0, Math.min(255, Math.round((THREE.MathUtils.clamp(sx, -1, 1) * 0.5 + 0.5) * 255)))
      data[o + 1] = Math.max(0, Math.min(255, Math.round((THREE.MathUtils.clamp(sz, -1, 1) * 0.5 + 0.5) * 255)))
      data[o + 2] = Math.max(0, Math.min(255, Math.round((THREE.MathUtils.clamp(surface[i], -0.45, 0.45) + 0.5) * 255)))
      data[o + 3] = 255
    }
    texture.needsUpdate = true
  }

  function addDrop(worldX, worldZ, strength = 1, rain = false) {
    const u = (worldX - x) / (rx * 2) + 0.5
    const v = (worldZ - z) / (rz * 2) + 0.5
    const ellipse = ((worldX - x) / rx) ** 2 + ((worldZ - z) / rz) ** 2
    if (ellipse > 1.05 || u < 0 || u > 1 || v < 0 || v > 1) return false
    const cx = u * (size - 1), cy = v * (size - 1)
    const radius = rain ? 1.62 : 3.6 + Math.min(2.5, strength * 1.5)
    const minX = Math.max(1, Math.floor(cx - radius)), maxX = Math.min(size - 2, Math.ceil(cx + radius))
    const minY = Math.max(1, Math.floor(cy - radius)), maxY = Math.min(size - 2, Math.ceil(cy + radius))
    for (let py = minY; py <= maxY; py++) for (let px = minX; px <= maxX; px++) {
      const d = Math.hypot(px - cx, py - cy) / radius
      if (d >= 1) continue
      // 余弦平滑水滴，避免尖锐高频
      const drop = (0.5 - Math.cos((1 - d) * Math.PI) * 0.5) * 0.085 * strength
      const i=py*size+px
      if (rain) velocity[i]-=drop
      else height[i]=Math.min(0.42,height[i]+drop)
    }
    drops++
    // Batch all impacts into the single texture upload at the end of the frame.
    return true
  }

  function step() {
    for (let y = 1; y < size - 1; y++) for (let x = 1; x < size - 1; x++) {
      const i = y * size + x
      const average = (height[i - 1] + height[i + 1] + height[i - size] + height[i + size]) * 0.25
      const v = (velocity[i] + (average - height[i]) * 0.32) * 0.988
      nextVelocity[i] = v
      nextHeight[i] = THREE.MathUtils.clamp(height[i] + v * 0.88, -0.42, 0.42)
    }
    ;[height, nextHeight] = [nextHeight, height]
    ;[velocity, nextVelocity] = [nextVelocity, velocity]
    nextHeight.fill(0)
    nextVelocity.fill(0)
  }

  function update(dt,wind=0.12) {
    strength=THREE.MathUtils.damp(strength,Math.min(wind,1),2,dt)
    clock+=dt
    accumulator += Math.min(dt, 0.06)
    let steps = 0
    while (accumulator >= 1 / 30 && steps < 2) {
      step()
      accumulator -= 1 / 30
      steps++
    }
    updateTexture()
  }

  updateTexture()
  return {
    texture, addDrop, update, sample,
    get dropCount() { return drops },
    dispose() { texture.dispose() },
  }
}

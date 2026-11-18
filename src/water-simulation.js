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

  const texture = new THREE.DataTexture(data, size, size, THREE.RGBAFormat, THREE.UnsignedByteType)
  texture.name = '湖面 · 动态高度场'
  texture.minFilter = texture.magFilter = THREE.LinearFilter
  texture.wrapS = texture.wrapT = THREE.ClampToEdgeWrapping
  texture.generateMipmaps = false
  texture.colorSpace = THREE.NoColorSpace

  function updateTexture() {
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
      const i = y * size + x
      const xl = Math.max(0, x - 1), xr = Math.min(size - 1, x + 1)
      const yt = Math.max(0, y - 1), yb = Math.min(size - 1, y + 1)
      const sx = (height[y * size + xr] - height[y * size + xl]) * 6.0
      const sz = (height[yb * size + x] - height[yt * size + x]) * 6.0
      const o = i * 4
      data[o] = Math.max(0, Math.min(255, Math.round((THREE.MathUtils.clamp(sx, -1, 1) * 0.5 + 0.5) * 255)))
      data[o + 1] = Math.max(0, Math.min(255, Math.round((THREE.MathUtils.clamp(sz, -1, 1) * 0.5 + 0.5) * 255)))
      data[o + 2] = Math.max(0, Math.min(255, Math.round((THREE.MathUtils.clamp(height[i], -0.45, 0.45) + 0.5) * 255)))
      data[o + 3] = 255
    }
    texture.needsUpdate = true
  }

  function addDrop(worldX, worldZ, strength = 1) {
    const u = (worldX - x) / (rx * 2) + 0.5
    const v = (worldZ - z) / (rz * 2) + 0.5
    const ellipse = ((worldX - x) / rx) ** 2 + ((worldZ - z) / rz) ** 2
    if (ellipse > 1.05 || u < 0 || u > 1 || v < 0 || v > 1) return false
    const cx = u * (size - 1), cy = v * (size - 1)
    const radius = 3.6 + Math.min(2.5, strength * 1.5)
    const minX = Math.max(1, Math.floor(cx - radius)), maxX = Math.min(size - 2, Math.ceil(cx + radius))
    const minY = Math.max(1, Math.floor(cy - radius)), maxY = Math.min(size - 2, Math.ceil(cy + radius))
    for (let py = minY; py <= maxY; py++) for (let px = minX; px <= maxX; px++) {
      const d = Math.hypot(px - cx, py - cy) / radius
      if (d >= 1) continue
      // 余弦平滑水滴，避免尖锐高频
      const drop = (0.5 - Math.cos((1 - d) * Math.PI) * 0.5) * 0.085 * strength
      height[py * size + px] = Math.min(0.42, height[py * size + px] + drop)
    }
    drops++
    updateTexture()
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

  function update(dt) {
    accumulator += Math.min(dt, 0.06)
    let steps = 0
    while (accumulator >= 1 / 30 && steps < 2) {
      step()
      accumulator -= 1 / 30
      steps++
    }
    if (steps) updateTexture()
  }

  updateTexture()
  return {
    texture, addDrop, update,
    get dropCount() { return drops },
    dispose() { texture.dispose() },
  }
}

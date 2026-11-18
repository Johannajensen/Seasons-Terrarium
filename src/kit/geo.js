// 统一合并几何：索引与非索引混合时 mergeGeometries 会返回 null，先统一为非索引。
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

export function merge(geos) {
  return mergeGeometries(geos.map((g) => (g.index ? g.toNonIndexed() : g)))
}

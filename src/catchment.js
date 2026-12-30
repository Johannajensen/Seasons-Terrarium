import * as THREE from 'three'
import { LAKE, RIVER_CURVE, riverHalfWidthAt } from './terrain.js'

// Sample the same elevation grid that is rendered. Keep a second layer for
// intercepted precipitation so branches never create rings on the water.
export function createCatchment(landscape,cabin,vegetation,water) {
  const geo=landscape.mesh.geometry
  const {widthSegments:n,heightSegments:m,width:w,height:h}=geo.parameters
  const stride=n+1
  const y=geo.attributes.position
  const heights=new Float32Array(y.count)
  const liquid=new Uint8Array(y.count)
  const canopy=new Float32Array(y.count)
  function index(x,z) {
    return Math.round((z/h+.5)*m)*stride+Math.round((x/w+.5)*n)
  }
  for(let i=0;i<y.count;i++) {
    const x=y.getX(i),z=y.getZ(i)
    heights[i]=y.getY(i)
    if(z<=LAKE.front && ((x-LAKE.x)/LAKE.rx)**2+((z-LAKE.z)/LAKE.rz)**2<1 && heights[i]<LAKE.level) {
      heights[i]=LAKE.level
      liquid[i]=1
    }
  }
  function stamp(x,z,r,fn) {
    const a=Math.max(0,Math.floor(((x-r)/w+.5)*n)), b=Math.min(n,Math.ceil(((x+r)/w+.5)*n))
    const c=Math.max(0,Math.floor(((z-r)/h+.5)*m)), d=Math.min(m,Math.ceil(((z+r)/h+.5)*m))
    for(let row=c;row<=d;row++) for(let col=a;col<=b;col++){
      const i=row*stride+col
      const f=Math.hypot(y.getX(i)-x,y.getZ(i)-z)/r
      if(f<1) fn(i,f)
    }
  }
  for(let k=0;k<=128;k++) {
    const p=RIVER_CURVE.getPoint(k/128)
    stamp(p.x,p.z,riverHalfWidthAt(p.z)+.008,i=>{
      if(!liquid[i] && heights[i]<p.y){heights[i]=p.y;liquid[i]=2}
    })
  }
  const matrix=new THREE.Matrix4(), scale=new THREE.Vector3(), center=new THREE.Vector3()
  for(const [mesh,pine] of [[vegetation.pineMesh,true],[vegetation.broadCanopyMesh,false]]) {
    for(let i=0;i<mesh.count;i++) {
      mesh.getMatrixAt(i,matrix)
      center.setFromMatrixPosition(matrix)
      scale.setFromMatrixScale(matrix)
      stamp(center.x,center.z,scale.x*(pine?.2:.088),(j,f)=>{
        const top=pine?.78-.62*f:.15+.117*Math.sqrt(1-f*f)
        canopy[j]=Math.max(canopy[j],center.y+scale.y*top)
      })
    }
  }
  const roof=cabin.group
  const inv=1/roof.scale.x, co=Math.cos(roof.rotation.y), si=Math.sin(roof.rotation.y)
  let snow=0, frozen=false
  return {
    setWeather(depth,ice){snow=depth; frozen=ice},
    // Positive means solid, negative means open water.
    hit(x,z) {
      const i=index(x,z)
      const dx=x-roof.position.x, dz=z-roof.position.z
      if(Math.abs(dx)<.08 && Math.abs(dz)<.08) {
        const u=(dx*co-dz*si)*inv,v=(dz*co+dx*si)*inv
        if(Math.abs(u)<.076 && Math.abs(v)<.065) {
          const chimney=Math.abs(u+.053)<.013 && Math.abs(v)<.013
          return roof.position.y+roof.scale.y*(chimney?.16:.132-.774*Math.abs(v)+snow*.009)
        }
      }
      if(canopy[i]>heights[i]) return canopy[i]
      if(!liquid[i] || frozen) return heights[i]
      if(liquid[i]===1) return -(LAKE.level+water.sampleWave(x,z))
      return -heights[i]
    }
  }
}

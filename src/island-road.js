import * as T from 'three'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js'

const V=(x,y,z)=>new T.Vector3(x,y,z)
const route=new T.CatmullRomCurve3([
  [-.647,.023],[-.574,.23],[-.401,.307],[-.223,.278],[-.08,.226],
  [.058,.247],[.202,.315],[.341,.269],[.397,.158],[.342,.044],
  [.259,-.072],[.232,-.23],[.108,-.334],[-.082,-.317],[-.252,-.264],
  [-.465,-.308],[-.604,-.208]
].map(([x,z])=>V(x,.275+.018*Math.sin(6*x)-.048*z,z)),true)
route.arcLengthDivisions=1024
const loop=route.getLength()
const scale=.436
const wrap=u=>u-Math.floor(u)

// The road surface, bridge, markings and moving vehicles share one arc-length parameter.
function lane(u,offset=0,dy=0){
  const a=wrap(u)
  const p=route.getPointAt(a), tangent=route.getTangentAt(a)
  const s=scale*offset/Math.hypot(tangent.x,tangent.z)
  p.x-=tangent.z*s
  p.z+=tangent.x*s
  p.y+=scale*dy
  return p
}
const segments=route.getSpacedPoints(144).slice(0,-1).map((p,i,all)=>{
  const delta=all[(i+1)%all.length].clone().sub(p)
  return {p,delta,inv:1/(delta.x**2+delta.z**2)}
})

// Signed horizontal distance to the centreline. Positive is the ocean side.
export function survey(x,z){
  let best=Infinity,side=1,y=0
  for(const {p,delta,inv} of segments){
    const dx=x-p.x,dz=z-p.z
    const f=T.MathUtils.clamp((dx*delta.x+dz*delta.z)*inv,0,1)
    const d=(dx-delta.x*f)**2+(dz-delta.z*f)**2
    if(d<best){
      best=d
      y=p.y+delta.y*f
      side=delta.x*dz-delta.z*dx>0?1:-1
    }
  }
  return {offset:side*Math.sqrt(best),y}
}

export function islandRoad(parent,w){
  const {make,box,tube,beam}=w
  const positions=[],rgb=[]
  const road=new T.BufferGeometry()
  const trim='#efe8cc',steel='#8c999d',asphalt='#465263'
  function face(a,b,c,d,color){
    const col=new T.Color(color)
    for(const p of [a,b,c,a,c,d]){
      positions.push(p.x,p.y,p.z)
      rgb.push(col.r,col.g,col.b)
    }
  }
  const steps=432
  for(let i=0;i<steps;i++){
    const u=i/steps,v=(i+1)/steps
    function strip(x1,x2,h1,h2,color){
      face(lane(u,x1,h1),lane(u,x2,h2),lane(v,x2,h2),lane(v,x1,h1),color)
    }
    strip(-.051,.051,0,0,asphalt)
    strip(.052,-.052,-.016,-.016,'#565a5d')
    const p=lane(u)
    const crossing=p.z>.25&&Math.abs(p.x+.37)<.012
    if(crossing){
      for(let j=-3;j<=3;j++)strip(j*.011-.003,j*.011+.003,.00052,.00052,trim)
    }else if(i%4<2)strip(-.00155,.00155,.00048,.00048,'#eee0b9')
    for(const s of [-1,1]){
      strip(s*.041-.0012,s*.041+.0012,.00044,.00044,trim)
      strip(s*.046,s*.052,.0002,.0002,'#b1ae9d')
      strip(s*.052,s*.052,.0002,-.016,'#9b9483')
    }
    const bridge=p.x>-.225&&p.x<.093&&p.z>.165
    const gap=p.z>.25&&p.x<-.349&&p.x>-.39
    if(bridge&&i%12===0){
      const yaw=Math.atan2(route.getTangentAt(u).x,route.getTangentAt(u).z)
      make(box,p.x,p.y-.085,p.z,.034,.165,.015,'#aaa99b',0,yaw)
      make(box,p.x,p.y-.012,p.z,.045,.011,.018,'#dcd1b7',0,yaw)
      make(box,p.x,.156,p.z,.039,.018,.021,'#807c6f',0,yaw)
    }
    for(const s of bridge?[-1,1]:[1]){
      if(gap)continue
      const r=.049*s
      strip(r-.0017,r+.0017,.018,.018,trim)
      strip(r-.0017,r-.0017,.012,.018,steel)
      strip(r+.0017,r+.0017,.012,.018,'#e2e4d8')
      if(i%5===0){
        const a=lane(u,r,.009)
        make(box,a.x,a.y,a.z,.002,.009,.002,steel)
        if(i%10===0)make(box,a.x,a.y+.0048,a.z,.002,.0016,.002,'#ff9635')
      }
    }
  }
  road.setAttribute('position',new T.Float32BufferAttribute(positions,3))
  road.setAttribute('color',new T.Float32BufferAttribute(rgb,3))
  road.computeVertexNormals()
  const material=new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide,roughness:.92})
  const mesh=new T.Mesh(road,material)
  mesh.receiveShadow=true
  mesh.castShadow=false
  mesh.name='海风环线 · 跨湾桥'
  parent.add(mesh)

  // Black and gold bend signs facing approaching traffic.
  for(const u of [.38,.399,.418,.55,.571,.905,.924]){
    const p=lane(u,.055,.041)
    const yaw=Math.atan2(route.getTangentAt(u).x,route.getTangentAt(u).z)-.25
    make(tube,p.x,p.y-.011,p.z,.00076,.023,.00076,steel)
    make(box,p.x,p.y,p.z,.011,.01,.001,'#ffc52c',0,yaw)
    for(const s of [-1,1]){
      const a=V(-.003,.003*s,-.00077).applyAxisAngle(V(0,1,0),yaw).add(p)
      const b=V(.001,0,-.00077).applyAxisAngle(V(0,1,0),yaw).add(p)
      beam(a,b,.001,'#172d35')
    }
  }
  const van=createCamper()
  van.scale.setScalar(scale)
  parent.add(van)
  let progress=0
  function update(t,wet,snow){
    progress=wrap(.166+t*.043/loop)
    van.position.copy(lane(progress,.021,.00085))
    const heading=lane(progress+.014/loop,.021).sub(lane(progress-.014/loop,.021))
    van.lookAt(heading.add(van.position))
    material.color.setScalar(1-.32*wet)
    material.roughness=.92-.58*wet
    material.emissive.setScalar(snow*.13)
  }
  function follow(camera,target){
    const eye=lane(progress-.113/loop,.027,.15)
    const gaze=lane(progress+.018/loop,.022,.032)
    camera.position.copy(eye)
    target.copy(gaze)
  }
  return {update,follow,vehicle:van}
}

function createCamper(){
  const van=new T.Group()
  van.name='橘子号 · 环岛巴士'
  const cream='#fff4cd',orange='#ff6418',glass='#1d4658',tire='#18222d'
  const materials=new Map()
  const add=(geo,x,y,z,color)=>{
    if(!materials.has(color))materials.set(color,new T.MeshStandardMaterial({
      color,roughness:color===glass?.2:.67,
      emissive:color==='#ffffdf'?'#fff6ad':color==='#f6220b'?'#f5220b':'#000000'
    }))
    const mesh=new T.Mesh(geo,materials.get(color))
    mesh.position.set(x,y,z)
    van.add(mesh)
    return mesh
  }
  const part=(x,y,z,w,h,d,c,r=0)=>add(r?new RoundedBoxGeometry(w,h,d,2,r):new T.BoxGeometry(w,h,d),x,y,z,c)
  part(0,.007,0,.026,.006,.06,tire)
  part(0,.016,0,.034,.019,.073,orange,.004)
  part(0,.029,0,.033,.015,.071,cream,.003)
  part(0,.038,0,.035,.005,.072,cream,.0024)
  part(0,.041,0,.029,.003,.051,orange,.0012)
  for(const s of [-1,1]){
    part(0,.009,s*.036,.035,.004,.004,cream,.001)
    part(0,.029,s*.035,.027,.01,.002,glass,.001)
    part(s*.011,.016,.036,.006,.005,.002,'#ffffdf',.001)
    part(s*.013,.016,-.036,.003,.006,.002,'#f6220b',.001)
    part(s*.009,.045,0,.0017,.006,.045,'#634735')
    part(0,.047,s*.019,.028,.0015,.002,'#674c32')
    for(let j=0;j<4;j++)part(s*.0164,.029,(j-1.5)*.016,.001,.01,.0135,glass,.00045)
    for(const z of [-.022,.022]){
      add(new T.CylinderGeometry(.0075,.0075,.005,14),s*.015,.0075,z,tire).rotation.z=Math.PI/2
      add(new T.CylinderGeometry(.004,.004,.0054,12),s*.015,.0075,z,cream).rotation.z=Math.PI/2
    }
  }
  const board=add(new T.SphereGeometry(1,14,8),0,.05,0,'#44d2c6')
  board.scale.set(.011,.002,.036)
  // A pair of fabric straps over the longboard and a contrasting centre stringer.
  part(0,.05195,0,.0014,.00065,.066,cream)
  for(const z of [-.017,.017]){
    part(0,.052,z,.021,.0011,.0016,'#634735')
    for(const s of [-1,1])part(s*.01,.05,z,.001,.004,.0016,'#634735')
  }
  part(0,.029,.0363,.0015,.01,.0017,cream)
  part(0,.014,-.0368,.011,.004,.001,cream)
  for(let i=0;i<4;i++)part(.003-i*.002,.014,-.0374,.001,.002,.00035,glass)
  for(const s of [-1,1]){
    part(s*.017,.026,.028,.007,.0013,.0013,cream)
    part(s*.0205,.028,.028,.003,.005,.002,glass)
  }
  // Bake the camper details once. Only the parent transform changes while driving.
  for(const material of materials.values()){
    const parts=van.children.filter(o=>o.material===material)
    if(parts.length<=1)continue
    const geometries=parts.map(o=>{
      o.updateMatrix()
      const geometry=o.geometry.index?o.geometry.toNonIndexed():o.geometry
      geometry.applyMatrix4(o.matrix)
      van.remove(o)
      o.geometry.dispose()
      return geometry
    })
    van.add(new T.Mesh(mergeGeometries(geometries),material))
  }
  const shadow=new T.Mesh(new T.CircleGeometry(1,20),new T.MeshBasicMaterial({
    color:'#091829',transparent:true,opacity:.52,depthWrite:false
  }))
  shadow.rotation.x=-Math.PI/2
  shadow.scale.set(.021,.044,1)
  shadow.position.y=.00055
  van.add(shadow)
  return van
}

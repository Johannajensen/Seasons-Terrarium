import * as T from 'three'
import {merge} from './kit/geo.js'
import {LAKE} from './terrain.js'

const {sin,cos,PI,abs}=Math
const {clamp,damp,lerp}=T.MathUtils
const V=T.Vector3
const up=new V(0,1,0)
function paint(parts,g,color,x=0,y=0,z=0) {
  g.translate(x,y,z)
  const attr=new T.BufferAttribute(new Float32Array(g.attributes.position.count*3),3)
  const shade=new T.Color()
  for(let i=0;i<attr.count;i++) {
    shade.set(typeof color==='function'?color(g.attributes.position,i):color)
    attr.setXYZ(i,shade.r,shade.g,shade.b)
  }
  g.setAttribute('color',attr)
  parts.push(g)
}
function batch(parts,parent,name,params={}) {
  const mesh=new T.Mesh(merge(parts),new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide,...params}))
  mesh.name=name
  parent.add(mesh)
  return mesh
}
function tube(points,r) {
  return new T.TubeGeometry(new T.CatmullRomCurve3(points),Math.max(12,points.length),r,7)
}
function rod(a,b,r) {
  const d=b.clone().sub(a)
  return new T.CylinderGeometry(r,r,a.distanceTo(b),10)
    .applyQuaternion(new T.Quaternion().setFromUnitVectors(up,d.normalize()))
    .translate(...a.clone().lerp(b,.5).toArray())
}

function makeBoat(parent,field,stake) {
  const hull=new T.Group()
  hull.name='船体主容器'
  parent.add(hull)
  const timber=[],fittings=[]
  const plank=['#743727','#9b4932','#ba6037','#f2c487','#23625e']
  // Keel to gunwale, with flared sides, a narrow bow and raised ends.
  function section(u,v,side) {
    const beam=.017*Math.pow(Math.max(0,1-u*u),.67)*(1-.15*u)+.00042
    return new V(.043*u,-.005+.015*v+.0055*u*u,side*beam*(.59+.41*v))
  }
  for(const side of [-1,1]) {
    for(let row=0;row<5;row++) {
      const g=new T.PlaneGeometry(1,1,36,1)
      const p=g.attributes.position
      for(let i=0;i<p.count;i++) {
        const v=(row+(i<37?1:0))/5
        const q=section((i%37)/18-1,v,side)
        p.setXYZ(i,q.x,q.y,q.z+(i<37?0:side*.00042))
      }
      g.computeVertexNormals()
      paint(timber,g,plank[row])
    }
    for(const v of [0,1]) {
      const line=Array.from({length:37},(_,i)=>section(i/18-1,v,side))
      paint(timber,tube(line,v?.0013:.00076),v?'#efb577':'#61341f')
    }
    for(const u of [-.72,-.52,-.22,0,.22,.52,.72]) {
      paint(timber,rod(section(u,.16,side),section(u,.98,side),.00069),'#85421e')
      const q=section(u,1,side)
      paint(fittings,new T.SphereGeometry(.00047,7,5),'#ffdb86',q.x,q.y+.00114,q.z)
    }
  }
  for(let j=-4;j<=4;j++) {
    const floor=new T.PlaneGeometry(1,1,32,1)
    const p=floor.attributes.position
    for(let k=0;k<p.count;k++) {
      const u=((k%33)/16-1)*.985
      const q=section(u,.49,1)
      p.setXYZ(k,q.x,q.y,(j+(k<33?-.482:.482))*q.z/4.52)
    }
    floor.computeVertexNormals()
    paint(timber,floor,j%2?'#bd814e':'#ab6538')
  }
  for(const u of [-.56,-.02,.54]) {
    paint(timber,new T.BoxGeometry(.007,.0017,section(u,.82,1).z*2),'#e4a86c',.043*u,.0086+u*u*.005,0)
  }
  for(const side of [-1,1]) {
    const z=side*.007
    paint(timber,rod(new V(-.029,.012,z),new V(.023,.012,z*.63),.00086),'#91502a')
    paint(timber,new T.SphereGeometry(1,14,6).scale(.008,.00068,.00245),'#e4b677',.026,.012,z*.6)
    paint(fittings,new T.TorusGeometry(.0015,.00038,6,12).rotateY(PI/2),'#cc994e',0,.0116,side*.017)
  }
  paint(fittings,new T.TorusGeometry(.0017,.00044,6,16),'#dba458',.043,.014,0)
  for(let j=0;j<3;j++) paint(timber,new T.TorusGeometry(.003+j*.00064,.00034,5,22).rotateX(PI/2),'#e5c391',-.011,.0039,.001)
  const wood=batch(timber,hull,'木舟 · 弧形搭接船板与木桨',{roughness:.68})
  wood.castShadow=true
  wood.material.onBeforeCompile=shader=>{
    shader.vertexShader='varying vec3 board;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nboard=position;')
    shader.fragmentShader='varying vec3 board;\n'+shader.fragmentShader.replace('#include <color_fragment>',`
      #include <color_fragment>
      vec3 p=board*1000.;
      float grain=(p.z+p.y)*12.+sin(p.x*.42+p.z)+sin(p.x*.82)*.26;
      diffuseColor.rgb *= .94+.052*sin(grain)+.04*sin(grain*.43+p.x*.15);
    `)
  }
  batch(fittings,hull,'木舟 · 铜扣与桨架',{metalness:.46,roughness:.38})
  const bow=new V(),middle=new V()
  const line=new T.BufferGeometry()
  const points=new T.BufferAttribute(new Float32Array(17*3),3)
  line.setAttribute('position',points)
  const cable=new T.Line(line,new T.LineBasicMaterial({color:0xe0bd8c}))
  cable.frustumCulled=false
  parent.add(cable)
  let yaw=2.86, pitch=0, roll=0, heave=0
  const elevation=field.sample
  function update(t,dt,wind) {
    const sway=.072*sin(.53*t)+.035*sin(.94*t+1.3)
    yaw=damp(yaw,2.86+sway*(1+wind),1.4,dt)
    const c=cos(yaw),s=sin(yaw)
    const x=.091-.047*c+.0013*sin(t*.73), z=.375+.047*s
    const fore=elevation(x+.034*c,z-.034*s), aft=elevation(x-.034*c,z+.034*s)
    const port=elevation(x-.014*s,z-.014*c), star=elevation(x+.014*s,z+.014*c)
    heave=damp(heave,(fore+aft+port+star)*.25,7,dt)
    pitch=damp(pitch,clamp((fore-aft)/.068,-.115,.115),6,dt)
    roll=damp(roll,clamp((port-star)/.028,-.145,.145),5.1,dt)
    hull.position.set(x,LAKE.level+heave,z)
    hull.rotation.set(roll,yaw,pitch,'YXZ')
    bow.set(.043,.014,0).applyQuaternion(hull.quaternion).add(hull.position)
    const sag=Math.sqrt(Math.max(0,.027**2-bow.distanceToSquared(stake)))*.4
    for(let i=0;i<=16;i++) {
      const f=i/16
      middle.lerpVectors(bow,stake,f)
      points.setXYZ(i,middle.x,middle.y-sag*4*f*(1-f),middle.z)
    }
    points.needsUpdate=true
  }
  update(0,1,.12)
  return update
}

function createFish(parent,i) {
  const parts=[], koi=i%3!==1
  const body=new T.SphereGeometry(1,30,16)
  const pos=body.attributes.position
  for(let j=0;j<pos.count;j++) {
    const u=pos.getX(j), taper=.8+.35*u
    pos.setXYZ(j,u*.012+.002,pos.getY(j)*.0048*taper,pos.getZ(j)*.0039*taper)
  }
  body.computeVertexNormals()
  paint(parts,body,(p,j)=>{
    const x=p.getX(j)*1000,z=p.getZ(j)*1000,y=p.getY(j)*1000
    const stripe=sin(x*.88+z*.64+i*2)+.64*cos(x*.47-z*1.1+i)
    if(y< -1.6) return '#ffefd1'
    if(!koi) return stripe>1.15?'#253839':y>1.1?'#3e8584':'#cdc987'
    if(stripe<-.85 && i%2===0) return '#342924'
    return stripe>.12||x>9?'#ff641c':i%2?'#ffce48':'#fff1d4'
  })
  const finColor=koi?'#fc994e':'#7eaa92'
  for(const side of [-1,1]) {
    const fin=new T.SphereGeometry(1,10,5).scale(.004,.00032,.0015).rotateY(side*.76)
    paint(parts,fin,finColor,.002,-.0007,side*.0041)
    paint(parts,new T.SphereGeometry(.00091,8,6),'#ffc359',.009,.0012,side*.00287)
    paint(parts,new T.SphereGeometry(.00066,8,6),'#131b27',.0093,.00152,side*.00316)
    const lobe=new T.SphereGeometry(1,10,5).scale(.00595,.00182,.00086).rotateZ(-side*.43)
    paint(parts,lobe,finColor,-.013,side*.00194,0)
  }
  paint(parts,new T.SphereGeometry(1,10,6).scale(.0044,.0018,.00042),finColor,.0004,.00342,0)
  paint(parts,new T.SphereGeometry(1,12,6).scale(.0039,.00145,.00121),finColor,-.0096,0,0)
  const mesh=batch(parts,parent,koi?'锦鲤':'溪鳟',{roughness:.45})
  mesh.scale.setScalar(.86+.065*(i%5))
  const wave=new T.Vector3(i,1,0)
  mesh.material.onBeforeCompile=shader=>{
    shader.uniforms.swim={value:wave}
    shader.vertexShader='uniform vec3 swim;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      float u=clamp((.013-position.x)/.031,0.,1.);
      float bend=u*u*(.0056*swim.y*sin(swim.x-5.4*u)+.0032*swim.z);
      transformed.z+=bend;
      transformed.x+=.4*abs(bend)*u;
      transformed.y+=.0007*sin(swim.x+.6)*smoothstep(.003,.005,abs(position.z));
    `)
  }
  const a=i*2.39996
  mesh.position.set(.258+.094*cos(a),.127,.385+.076*sin(a))
  return {mesh,wave,angle:a+1.57,speed:.028,turn:0,phase:a,base:.021+.004*(i%4)}
}

function school(parent) {
  const fish=Array.from({length:8},(_,i)=>createFish(parent,i))
  let disturbance=null
  function update(t,dt) {
    if(disturbance) disturbance.age+=dt
    for(const f of fish) {
      const p=f.mesh.position, phase=f.phase
      const dx=(p.x-.269)/.167,dz=(p.z-.378)/.113
      const distance=Math.hypot(dx,dz)
      const sprint=Math.max(0,sin(t*1.46+phase+.65*sin(t*.81+phase)))**3
      const forwardX=cos(f.angle), forwardZ=sin(f.angle)
      let brake=1
      let ax=.6*sin(t*.74+phase)+.28*sin(t*1.81+phase)
      let az=.68*cos(t*.55+phase)
      for(const other of fish) {
        if(other===f) continue
        const v=other.mesh.position,x=v.x-p.x,z=v.z-p.z,d=Math.hypot(x,z)||.0001
        // Look ahead and veer before a head-on meeting. The trailing
        // swimmer yields more when another fish crosses its path.
        const vx=other.speed*cos(other.angle)-forwardX*f.speed
        const vz=other.speed*sin(other.angle)-forwardZ*f.speed
        const eta=clamp(-(x*vx+z*vz)/(vx*vx+vz*vz+.00001),0,.65)
        const a=x+vx*eta,b=z+vz*eta
        const space=Math.hypot(a,b)
        if(space<.032 && x*forwardX+z*forwardZ>0) {
          const side=forwardX*b-forwardZ*a>=0?-1:1
          const avoid=1-T.MathUtils.smoothstep(space,.006,.032)
          ax-=forwardZ*side*avoid*2.7
          az+=forwardX*side*avoid*2.7
          brake=Math.min(brake,.32+.68*(1-avoid))
        }
        if(d<.043) {
          const repulsion=(1-d/.043)*4
          ax-=repulsion*x/d
          az-=repulsion*z/d
        } else if(d<.084) {
          ax+=.16*cos(other.angle)+x
          az+=.16*sin(other.angle)+z
        }
      }
      const edge=T.MathUtils.smoothstep(distance,.51,.94)
      ax-=dx*edge*4.5
      az-=dz*edge*6
      let escape=0
      if(disturbance) {
        const x=p.x-disturbance.x,z=p.z-disturbance.z
        escape=Math.exp(-disturbance.age*2.6-Math.hypot(x,z)*10)
        ax+=x*escape*95
        az+=z*escape*95
      }
      const cross=forwardX*az-forwardZ*ax
      const targetTurn=Math.atan2(cross,.61+ax*forwardX+az*forwardZ)
      f.turn=damp(f.turn,clamp(targetTurn*1.7,-2.9,2.9),6,dt)
      f.angle+=f.turn*dt
      f.speed=damp(f.speed,(f.base+.037*sprint+.085*escape)*(1-.17*edge)*brake,brake<1?8:3.4,dt)
      p.x+=cos(f.angle)*dt*f.speed
      p.z+=sin(f.angle)*dt*f.speed
      const depth=.021+.005*sin(t*.83+phase)+.003*cos(phase*3)+.009*escape
      const y=LAKE.level-depth
      const pitch=clamp((y-p.y)*36,-.18,.18)
      p.y=damp(p.y,y,3,dt)
      f.mesh.rotation.set(-.13*f.turn,-f.angle,pitch,'YXZ')
      f.wave.x+=dt*(4.2+f.speed*180)
      f.wave.y=damp(f.wave.y,.31+.8*sprint+escape+.08*abs(f.turn),5,dt)
      f.wave.z=f.turn*.37
    }
    for(let i=0;i<fish.length;i++) for(let j=0;j<i;j++) {
      const p=fish[i].mesh.position,q=fish[j].mesh.position
      const dx=p.x-q.x,dz=p.z-q.z,d=Math.hypot(dx,dz)
      if(d<.021 && d>0 && abs(p.y-q.y)<.01) {
        const push=(.021-d)*.5/d
        p.x+=dx*push; p.z+=dz*push
        q.x-=dx*push; q.z-=dz*push
      }
    }
  }
  update(0,0)
  return {update,startle(x,z){disturbance={x,z,age:0}}}
}

function makeLilies(parent,field,spots) {
  const pads=spots.map(({x,z,r,rot,hasFlower},i)=>{
    const parts=[]
    const blade=new T.PlaneGeometry(1,1,64,6)
    const p=blade.attributes.position
    const greens=['#739d3b','#438457','#578a32','#89a93b']
    const base=new T.Color(greens[i%4])
    for(let k=0;k<p.count;k++) {
      const a=.16+(k%65)/64*(2*PI-.32), radius=Math.floor(k/65)/6
      const edge=r*radius*.81*(1+.047*sin(a*9+i)+.038*cos(a*6))
      p.setXYZ(k,edge*cos(a),radius**3*(.00091+.00047*sin(a*5+i)),edge*sin(a)*.92)
    }
    blade.computeVertexNormals()
    paint(parts,blade,(_,k)=>base.clone().multiplyScalar((k%4===0?1.28:.92)*(.65+.069*Math.floor(k/65))))
    if(hasFlower) {
      for(let tier=0;tier<3;tier++) for(let petal=0;petal<10-tier*2;petal++) {
        const angle=petal*2*PI/(10-tier*2)+tier*.37
        const len=.0088-.0015*tier
        const g=new T.PlaneGeometry(1,1,5,9)
        const v=g.attributes.position
        for(let j=0;j<v.count;j++) {
          const u=Math.floor(j/6)/9,w=(j%6)/2.5-1
          v.setXYZ(j,len*u,.0017*u*u+.00054*w*w,w*.0023*sin(PI*u)**.78)
        }
        g.rotateZ(.16+.29*tier)
        g.rotateY(angle)
        g.computeVertexNormals()
        paint(parts,g,(_,j)=>new T.Color('#fff0dd').lerp(new T.Color('#f04481'),(Math.floor(j/6)/9)**1.4),0,.00075,0)
      }
      for(let n=0;n<13;n++) {
        const angle=2.4*n, span=Math.sqrt(n)*.00039
        paint(parts,new T.SphereGeometry(.00049,6,4),'#ffb200',span*cos(angle),.0034-.00007*n,span*sin(angle))
      }
    }
    const mesh=batch(parts,parent,'睡莲 · 叶脉与花冠',{roughness:.57})
    mesh.castShadow=true
    return {mesh,x,z,r,rot}
  })
  return (t,dt)=>{
    for(const {mesh,x,z,r,rot} of pads) {
      const px=x+.0016*sin(t*.86+rot),pz=z+.0013*cos(t*.73+rot)
      const h=field.sample(px,pz)
      const dx=(field.sample(px+r,pz)-field.sample(px-r,pz))/(2*r)
      const dz=(field.sample(px,pz+r)-field.sample(px,pz-r))/(2*r)
      mesh.position.set(px,LAKE.level+.00068+h,pz)
      mesh.rotation.set(damp(mesh.rotation.x,-dz,8,dt),rot+.065*sin(t*.55+rot),damp(mesh.rotation.z,dx,8,dt),'XZY')
    }
  }
}

export function createLakeLife(parent,field,stake,spots) {
  function group(name) {
    const node=new T.Group()
    node.name=name
    parent.add(node)
    return node
  }
  const boat=makeBoat(group('湖面小木舟'),field,stake)
  const fish=school(group('湖中游鱼'))
  const lilies=makeLilies(group('湖面睡莲群'),field,spots)
  lilies(0,1)
  return {
    startle:fish.startle,
    update(t,dt,wind) {
      boat(t,dt,wind)
      fish.update(t,dt)
      lilies(t,dt)
    },
  }
}

import * as T from 'three'
import { createSea, level } from './coast-water.js'
import { buildLand, garden, height, houseX, houseZ, deck, houseScale, lightScale, lightX, lightZ, distanceToSea } from './island-land.js'
import { islandRoad } from './island-road.js'

const smooth=T.MathUtils.smoothstep
const tau=Math.PI*2

// Group all fixed pieces by geometry and material, including tiles and window trim.
function workshop(group,glow){
  const stone=new T.MeshStandardMaterial({roughness:.9,flatShading:true})
  const leaves=new T.MeshStandardMaterial({roughness:.88,flatShading:false})
  leaves.onBeforeCompile=shader=>{
    shader.vertexShader='varying vec3 vLeafWorld;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      #ifdef USE_INSTANCING
        vLeafWorld=(modelMatrix*instanceMatrix*vec4(transformed,1.)).xyz;
      #else
        vLeafWorld=(modelMatrix*vec4(transformed,1.)).xyz;
      #endif
    `)
    shader.fragmentShader='varying vec3 vLeafWorld;\n'+shader.fragmentShader.replace('#include <color_fragment>',`
      #include <color_fragment>
      vec3 lp=vLeafWorld*165.;
      float mottle=.5+.5*(sin(lp.x+sin(lp.z*1.3))*.5+cos(lp.y*1.4+sin(lp.x*.8))*.5);
      diffuseColor.rgb*=mix(.80,1.16,mottle);
    `)
  }
  leaves.customProgramCacheKey=()=>'coast-foliage-mottle-v1'
  const tiles=stone.clone()
  const box=new T.BoxGeometry(), pebble=new T.DodecahedronGeometry(1,0), ball=new T.IcosahedronGeometry(1,1)
  const tube=new T.CylinderGeometry(1,1,1,12), taper=new T.CylinderGeometry(.74,1,1,24)
  const objects=new Map(),pose=new T.Object3D()
  function make(geo,x,y,z,w,h,d,c,rx=0,ry=0,rz=0,mat=stone){
    if(c==='glass'){mat=glow;c='#ffffff'}
    const key=geo.id+'-'+mat.id
    if(!objects.has(key))objects.set(key,{geo,mat,items:[]})
    pose.position.set(x,y,z)
    pose.rotation.set(rx,ry,rz,'YXZ')
    pose.scale.set(w,h,d)
    pose.updateMatrix()
    objects.get(key).items.push([pose.matrix.clone(),new T.Color(c)])
  }
  function beam(a,b,r,c){
    const axis=new T.Vector3().subVectors(b,a)
    const p=a.clone().lerp(b,.5)
    const angle=new T.Euler().setFromQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0,1,0),axis.normalize()),'YXZ')
    make(tube,p.x,p.y,p.z,r,a.distanceTo(b),r,c,angle.x,angle.y,angle.z)
  }
  function finish(){
    for(const {geo,mat,items} of objects.values()){
      const batch=new T.InstancedMesh(geo,mat,items.length)
      items.forEach(([matrix,color],i)=>{batch.setMatrixAt(i,matrix);batch.setColorAt(i,color)})
      batch.castShadow=mat!==glow
      batch.receiveShadow=mat!==glow
      group.add(batch)
    }
  }
  return {make,box,pebble,ball,tube,taper,leaves,tiles,beam,finish,stone}
}

function villa(w,rand){
  const {make,box,tube,ball,pebble,tiles,leaves}=w
  const lime='#fff5db',slate='#225375',blue='#227da1',red='#cc542d',wood='#98532b'
  function block(x,y,z,a,b,c,t,rx=0,ry=0){make(box,x+houseX,y+deck,z+houseZ,a,b,c,t,rx,ry)}
  function roof(x,y,z,width,depth){
    const slope=.43
    for(const side of [-1,1]){
      const run=depth*.5,rise=run*Math.tan(slope)
      block(x,y+rise*.5,z+side*run*.5,width,.011,run/Math.cos(slope),red,side*slope)
      for(let i=0;i<23;i++){
        const u=x-width*.49+width*.98*i/22
        const hue=['#c7502d','#e3703e','#d05e34','#c44829'][Math.floor(rand()*4)]
        make(tube,houseX+u,deck+y+rise*.5+.005,houseZ+z+side*run*.5,width/48,run/Math.cos(slope),width/48,hue,Math.PI/2+side*slope,0,0,tiles)
      }
      for(let i=0;i<10;i++){
        const s=(i+.5)*.1
        block(x,y+rise*s-.004,z,width-.027,.009,2*run*(1-s),lime)
      }
    }
    make(tube,houseX+x,deck+y+depth*.5*Math.tan(slope)+.006,houseZ+z,.007,width+.004,.007,red,0,0,Math.PI/2,tiles)
  }
  function window(x,y,z,side=false){
    function part(u,v,d,a,b,c,color){
      block(x+(side?d:u),y+v,z+(side?u:d),side?c:a,b,side?a:c,color)
    }
    part(0,0,.002,.049,.069,.007,slate)
    part(0,0,.006,.037,.058,.003,'glass')
    part(0,0,.009,.003,.06,.003,lime)
    part(0,.004,.009,.042,.003,.003,lime)
    part(0,-.036,.006,.062,.006,.017,lime)
    for(const s of [-1,1]){
      part(.035*s,0,.005,.016,.064,.005,blue)
      for(let i=-2;i<3;i++)part(.035*s,i*.011,.009,.016,.002,.003,slate)
    }
  }
  block(0,-.039,.04,.406,.098,.3,'#c49f78')
  block(0,.009,.04,.408,.01,.302,'#efd2aa')
  block(-.035,.108,-.023,.248,.201,.16,lime)
  roof(-.035,.211,-.023,.289,.199)
  block(.11,.066,.027,.136,.12,.144,'#ffebc7')
  roof(.11,.13,.027,.163,.176)
  block(-.119,.241,-.06,.034,.088,.033,lime)
  block(-.119,.287,-.06,.044,.01,.043,red)
  for(const x of [-.105,.024]){
    window(x,.163,.057)
    block(x,.162,-.106,.049,.062,.008,slate)
    block(x,.162,-.111,.039,.052,.004,'glass')
    block(x,.162,-.114,.004,.058,.003,lime)
    block(x,.162,-.114,.041,.004,.003,lime)
  }
  window(-.108,.071,.057)
  window(.11,.072,.099)
  window(.178,.071,.027,true)
  window(.089,.165,-.022,true)
  block(.003,.068,.062,.06,.107,.012,slate)
  block(.003,.067,.07,.049,.096,.006,blue)
  for(let i=-2;i<=2;i++)block(.003+i*.009,.065,.074,.001,.091,.002,slate)
  block(.02,.062,.077,.006,.006,.006,'#ffbf46')
  for(const x of [-.157,.048])block(x,.064,.158,.01,.103,.01,wood)
  for(const z of [.074,.153])block(-.054,.114,z,.232,.011,.01,wood)
  for(let i=0;i<10;i++)block(-.163+i*.024,.122,.115,.01,.009,.108,wood)
  for(let i=0;i<178;i++){
    const u=rand(),v=rand()
    const x=-.16+.21*u,z=.15-.078*v*v
    const y=.133+.007*Math.sin(u*11)-.103*(u<.11?rand()**3:0)
    const color=rand()>.49?'#487331':rand()>.46?'#e02966':'#ff628a'
    make(pebble,houseX+x,deck+y,houseZ+z,.007+rand()*.009,.009,.011,color,rand(),rand(),0,leaves)
  }
  // A table for two, with an enamel cup and a saucer.
  const at=(x,y,z,r,h,c)=>make(tube,houseX+x,deck+y,houseZ+z,r,h,r,c)
  at(-.066,.057,.128,.028,.004,wood)
  at(-.066,.034,.128,.004,.043,slate)
  at(-.066,.016,.128,.015,.003,slate)
  at(-.059,.060,.121,.007,.001,lime)
  at(-.059,.064,.121,.0042,.008,blue)
  at(-.059,.068,.121,.0032,.001,wood)
  for(const side of [-1,1]){
    const x=-.066+.049*side
    for(const dx of [-.012,.012])for(const dz of [-.012,.012])block(x+dx,.028,.128+dz,.003,.03,.003,slate)
    block(x,.041,.128,.032,.004,.032,blue)
    block(x+side*.015,.058,.128,.003,.036,.032,blue)
  }
  for(const x of [-.155,.049]){
    block(x,.03,.181,.029,.031,.028,'#b44d2e')
    make(ball,houseX+x,deck+.052,houseZ+.181,.019,.02,.019,'#689a43')
  }
}

function beacon(w){
  const {make,tube,taper,box}=w
  const x=lightX,z=lightZ,y=height(x,z)
  const red='#dd3e29',rail='#243849'
  const pillar=(dy,r,h,c)=>make(tube,x,y+dy,z,r,h,r,c)
  pillar(-.042,.078,.091,'#b7a58f')
  pillar(.006,.081,.012,'#e2c490')
  make(taper,x,y+.14,z,.058,.27,.058,'#fff9e5')
  pillar(.171,.0525,.059,red)
  pillar(.277,.061,.013,rail)
  pillar(.286,.061,.006,'#ffffff')
  pillar(.318,.034,.056,'glass')
  pillar(.351,.046,.01,rail)
  make(new T.ConeGeometry(.047,.037,20),x,y+.373,z,1,1,1,red)
  pillar(.402,.003,.03,rail)
  for(let i=0;i<12;i++){
    const a=tau*i/12,s=Math.sin(a),c=Math.cos(a)
    make(tube,x+.057*s,y+.305,z+.057*c,.0014,.034,.0014,rail)
    make(box,x+.056*s,y+.321,z+.056*c,.031,.0025,.003,rail,0,a)
    if(i%2===0)make(tube,x+.035*s,y+.318,z+.035*c,.0023,.065,.0023,rail)
  }
  for(const h of [.106,.237])make(box,x,y+h,z+.057-.06*h,.015,.027,.009,rail)
  make(box,x,y+.04,z+.057,.029,.058,.008,'#166085')
}

function sailboat(){
  const group=new T.Group()
  group.name='白帆'
  const w=workshop(group)
  const {make,tube,box,beam}=w
  const V=(x,y,z)=>new T.Vector3(x,y,z)
  const hull=new T.Shape()
  hull.moveTo(-.084,-.023)
  hull.bezierCurveTo(-.044,-.042,.04,-.031,.088,0)
  hull.bezierCurveTo(.04,.031,-.044,.042,-.084,.023)
  hull.lineTo(-.084,-.023)
  function layer(y,depth,color,scale=1){
    const geo=new T.ExtrudeGeometry(hull,{depth,bevelEnabled:false,curveSegments:18})
    make(geo,0,y,0,scale,scale,1,color,-Math.PI/2)
  }
  layer(-.016,.031,'#fff7e2')
  layer(.007,.005,'#144e72',1.012)
  layer(.015,.003,'#995530',1.018)
  layer(.018,.001,'#db9962',.933)
  make(box,-.017,.027,0,.046,.017,.036,'#fff4dc')
  make(box,-.017,.037,0,.05,.003,.04,'#fdf4da')
  for(const s of [-1,1])for(const x of [-.031,-.017,-.003]){
    make(tube,x,.029,s*.018,.004,.002,.004,'#174965',Math.PI/2)
  }
  make(box,-.059,.022,0,.011,.008,.043,'#ebc293')
  make(box,-.032,.045,0,.086,.003,.003,'#844624')
  make(tube,.011,.107,0,.002,.187,.002,'#754525')
  make(box,-.006,.197,0,.034,.013,.002,'#eb472d')
  for(const s of [-1,1]){
    const x=s<0?-.081:.083,h=s<0?.186:.157
    beam(V(.011,h,0),V(x,.019,0),.00068,'#674735')
    const geo=new T.PlaneGeometry(1,1,9,16)
    const pos=geo.attributes.position,colors=[]
    for(let i=0;i<pos.count;i++){
      const u=i%10/9,v=Math.floor(i/10)/16
      pos.setXYZ(i,.011+s*.005+(x-.011)*v*u*.89,h-(h-.045)*v,.018*Math.sin(u*Math.PI)*v+.01*u*v)
      const c=new T.Color(s<0&&v>.77&&v<.91?'#ec6638':'#fff8da')
      colors.push(c.r,c.g,c.b)
    }
    geo.setAttribute('color',new T.Float32BufferAttribute(colors,3))
    geo.computeVertexNormals()
    group.add(new T.Mesh(geo,new T.MeshStandardMaterial({side:T.DoubleSide,vertexColors:true})))
  }
  w.finish()
  return group
}

export const coastViews={
  home:['北岸远眺',[-.333,1.098,1.98],[.124,.378,-.15]],
  drive:['跟车兜风',[.18,.443,.57],[.07,.288,.238]],
  bend:['沿海弯道',[.682,.514,.604],[.183,.259,.198]],
  bridge:['跨湾桥',[-.339,.365,.456],[.036,.265,.203]],
  cabin:['山坡小屋',[-.24,.502,.425],[-.37,.402,.136]],
  terrace:['从家看海',[-.293,.474,.18],[.29,.304,.268]],
  light:['灯塔',[.371,.438,.474],[.177,.379,.166]],
  boat:['白帆',[.907,.242,.351],[.705,.186,.091]],
  top:['环线俯瞰',[.12,1.792,.58],[-.06,.27,-.06]]
}
export function createCoast(mats){
  let seed=4613
  const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
  const group=new T.Group()
  group.name='马德拉北岸 · 环岛公路'
  const {mesh,ground,hit}=buildLand(group,rand)
  const w=workshop(group,mats.windowGlow)
  // Keep detail in close-ups while giving the landscape visual priority.
  function scaledDetails(x,y,z,k){
    return {...w,make:(g,a,b,c,sx,sy,sz,...args)=>w.make(g,x+(a-x)*k,y+(b-y)*k,z+(c-z)*k,sx*k,sy*k,sz*k,...args)}
  }
  villa(scaledDetails(houseX,deck,houseZ,houseScale),rand)
  beacon(scaledDetails(lightX,height(lightX,lightZ),lightZ,lightScale))
  const villageLights=garden(w,rand)
  const drive=islandRoad(group,w)
  w.finish()
  const lantern=new T.Sprite(new T.SpriteMaterial({
    transparent:true,depthTest:true,depthWrite:false,blending:T.AdditiveBlending
  }))
  const disc=document.createElement('canvas')
  disc.width=disc.height=128
  const ctx=disc.getContext('2d'),halo=ctx.createRadialGradient(64,64,0,64,64,64)
  halo.addColorStop(0,'#fffccc')
  halo.addColorStop(.23,'#ffba51a0')
  halo.addColorStop(1,'#ffac2900')
  ctx.fillStyle=halo
  ctx.fillRect(0,0,128,128)
  lantern.material.map=new T.CanvasTexture(disc)
  lantern.scale.set(.107,.088,1)
  lantern.position.set(lightX,height(lightX,lightZ)+.319*lightScale,lightZ+.042*lightScale)
  group.add(lantern)
  const boat=sailboat()
  boat.scale.setScalar(.435)
  group.add(boat)
  const water=createSea(boat,distanceToSea)
  const cabin={group:new T.Group()}
  cabin.group.position.set(houseX,deck+.019*houseScale,houseZ+.003*houseScale)
  cabin.group.scale.setScalar(1.66*houseScale)
  const catchment={
    hit(x,z){
      const u=(x-houseX)/houseScale,v=(z-houseZ)/houseScale
      if(Math.abs(u+.035)<.145&&Math.abs(v+.023)<.1)return deck+houseScale*(.26-.46*Math.abs(v+.023))
      if(Math.abs(u-.11)<.08&&Math.abs(v-.027)<.09)return deck+houseScale*(.173-.46*Math.abs(v-.027))
      return hit(x,z)
    }
  }
  const vegetation={
    group:new T.Group(),
    updateSeason(season){
      w.leaves.color.set(({summer:'#dbffea',spring:'#f5ffdf',autumn:'#ffbf73',winter:'#d5e8ff'})[season]||'#ffffff')
    },
    setSnow(depth,wet){
      w.tiles.color.setScalar(1-.19*wet)
      w.tiles.emissive.setScalar(depth*1.56)
      w.leaves.emissive.setScalar(depth*.49)
      ground.emissive.setScalar(depth*.66)
      ground.color.setScalar(1-.29*wet)
    }
  }
  function update(t,wet,snow){
    drive.update(t,wet,snow)
    const glow=smooth(mats.windowGlow.emissiveIntensity,.6,3)
    villageLights.emissiveIntensity=glow*2.16
    lantern.visible=glow>.004
    lantern.material.opacity=glow*(.38+.62*Math.pow(.5+.5*Math.cos(1.42*t),9))
  }
  return {landscape:{mesh,group,update,follow:drive.follow,vehicle:drive.vehicle},cabin,vegetation,water,catchment}
}

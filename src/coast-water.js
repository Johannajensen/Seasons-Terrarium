import * as T from 'three'

export const level=.148
const surf=`
  uniform float t,wind;
  float swell(vec2 p){
    return (.0028+.002*wind)*(sin(36.*p.x+9.*p.y+t*1.71)+.52*sin(55.*p.x-23.*p.y+t*2.22)+.24*sin(31.*p.y+82.*p.x+t*2.85));
  }
`

// Hardware interpolation of a small repeatable noise tile keeps the open sea cheap.
function rippleTexture(){
  let seed=7001
  const data=new Uint8Array(256*256)
  for(let i=0;i<data.length;i++){
    seed=(Math.imul(seed,1664525)+1013904223)>>>0
    data[i]=seed>>>24
  }
  const map=new T.DataTexture(data,256,256,T.RedFormat)
  map.magFilter=map.minFilter=T.LinearFilter
  map.wrapS=map.wrapT=T.RepeatWrapping
  map.needsUpdate=true
  return map
}
export function createSea(boat,distanceToSea) {
  const group=new T.Group()
  group.name='潮汐 · 浅湾'
  const rings=Array.from({length:5},()=>new T.Vector4(0,0,-10,0))
  const ripple=rippleTexture()
  const uniforms={tile:{value:ripple},t:{value:0},wind:{value:0},light:{value:new T.Vector4()},rings:{value:rings},
    skiff:{value:new T.Vector2()},veranda:{value:0}}
  const vertexShader=surf+`
    attribute float distanceInlet;
    varying vec3 p;
    varying float d;
    varying vec4 clip;
    void main(){
      d=distanceInlet;
      p=position;
      p.y+=swell(p.xz)*smoothstep(0.,.14,p.y);
      clip=gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
    }`
  const fragmentShader=`
    varying vec3 p;
    varying float d;
    varying vec4 clip;
    uniform float t,wind,veranda;
    uniform vec2 skiff;
    uniform vec4 light,rings[5];
    uniform sampler2D tile;
    float noise(vec2 q){return texture2D(tile,q/256.).r;}
    void main(){
      float horizon=clip.y/clip.w-.165*veranda;
      float sky=(1.-smoothstep(.68,.92,viewMatrix[1][2]))*smoothstep(.025,.226,horizon);
      float fade=max(sky*smoothstep(.035,.27,d),smoothstep(1.86,3.6,length(p.xz)));
      if(fade>.998)discard;
      float day=light.x,dusk=light.y,overcast=light.z;
      vec2 q=p.xz;
      float m=noise(q*vec2(12.,18.)+vec2(t*.33,t*.15));
      float n=noise(q*vec2(51.,112.)+vec2(t*.65,-t*.34)+m);
      float f=noise(q*vec2(117.,261.)+vec2(-t*.7,t*.35)+n);
      float depth=max(0.,d+.08*(m-.5)+.09*sin(9.*q.y+2.*q.x));
      vec3 sea=mix(vec3(.29,.65,.695),vec3(.045,.458,.612),smoothstep(.0,.132,depth));
      sea=mix(sea,vec3(.052,.262,.45),smoothstep(.064,.395,depth));
      sea+=vec3(.041,.068,.066)*(m+n*.57-.74);
      if(d<.28){
        float strand=d+.012*(n-.5)+.007*(f-.5)+.014*sin(27.*q.y+t)+.016*sin(1.73*t+q.y*11.);
        float wash=1.-smoothstep(.001,.014,abs(strand-.004));
        float breaker=abs(fract(strand*7.1+t*.18+.18*m)-.5);
        wash+=.47*(1.-smoothstep(.01,.051,breaker))*(1.-smoothstep(.04,.29,d))*smoothstep(.22,.58,n);
        wash+=.52*(1.-smoothstep(.005,.049,strand))*smoothstep(.39,.73,f);
        float caustic=1.-smoothstep(.014,.076,abs(.42*m+.58*n+.14*f-.59));
        sea+=vec3(.11,.17,.118)*caustic*(1.-smoothstep(.035,.25,d));
        sea=mix(sea,vec3(.945,1.,.982),clamp(wash,0.,.96));
      }
      vec2 b=(q-skiff)*vec2(17.,36.);
      sea*=1.-.54*(1.-smoothstep(.32,1.,length(b)));
      if(t-rings[0].z<2.||t-rings[1].z<2.||t-rings[2].z<2.||t-rings[3].z<2.||t-rings[4].z<2.){
        for(int i=0;i<5;i++){
          float age=t-rings[i].z;
          if(age<2.){
            float r=length(q-rings[i].xy)-age*.085;
            sea+=rings[i].w*(1.-age*.5)*exp(-abs(r)*170.)*(.31+.22*cos(r*800.));
          }
        }
      }
      float trail=exp(-abs(q.x-.56+.065*sin(6.*q.y)+.2*(n-.5))*8.);
      float glint=smoothstep(.666,.823,f*.46+n*.44+m*.22);
      float mirror=trail*(.34*n+.65*glint+.17*f)*(1.-overcast);
      sea+=glint*(.084+trail*.312)*(1.-overcast);
      sea=mix(sea,vec3(.93,.52,.38),dusk*.36);
      sea+=vec3(1.,.63,.25)*dusk*mirror;
      sea+=vec3(1.15,1.,.95)*(1.-day)*mirror*1.56;

      sea=mix(sea,vec3(.38,.53,.61)*(.52+.62*sea.g),overcast*.63);
      sea*=mix(vec3(.24,.334,.416),vec3(1.),day);
      vec3 haze=mix(vec3(.062,.152,.253),vec3(.69,.833,.863),day)+dusk*vec3(.295,.054,-.138);
      sea=mix(sea,haze,smoothstep(.21,.94,d)*(.12+.26*sky));
      gl_FragColor=vec4(sea,1.-fade);
    }`
  // Dense near the winding shore, sparse beyond the breakers.
  const grid=new T.PlaneGeometry(1,1,126,96)
  const pos=grid.attributes.position,dist=new Float32Array(pos.count)
  const span=(v,edge)=>v*.016+Math.sign(v)*Math.max(0,Math.abs(v)-edge)**2*.092
  for(let i=0;i<pos.count;i++){
    const x=span(i%127-63,52),z=span(Math.floor(i/127)-48,37)
    pos.setXYZ(i,x,level,z)
    dist[i]=distanceToSea(x,z)
  }
  grid.setAttribute('distanceInlet',new T.BufferAttribute(dist,1))
  const surface=new T.Mesh(grid,new T.ShaderMaterial({
    vertexShader,fragmentShader,uniforms,transparent:true
  }))
  surface.name='海水'
  surface.renderOrder=-4
  group.add(surface)
  let cursor=0
  return {
    group,
    dispose(){ripple.dispose()},
    setView(id){uniforms.veranda.value=id==='terrace'||id==='drive'?1:0},
    isSurface:hit=>hit?.object.name==='海水',
    addRipple(x,z,power){
      if(distanceToSea(x,z)>=-.01)rings[cursor++%rings.length].set(x,z,uniforms.t.value,power*.52)
    },
    rainImpact(){group.userData.rainImpacts=(group.userData.rainImpacts||0)+1},
    setSky({day,twilight,night},cover){uniforms.light.value.set(day,twilight,cover,night)},
    update(t,wind){
      uniforms.t.value=t
      uniforms.wind.value=wind
      const x=.704+.057*Math.sin(t*.133),z=.081+.064*Math.sin(t*.17)
      boat.position.set(x,level+.003*Math.sin(36*x+9*z+t*1.71),z)
      boat.rotation.set(.048*Math.sin(t*1.28),.34+.12*Math.sin(t*.18),.027*Math.cos(t*1.71),'YXZ')
      uniforms.skiff.value.set(x,z)
    }
  }
}

import * as THREE from 'three'
import { heightAt, LAKE } from './terrain.js'

const smooth = THREE.MathUtils.smoothstep
const tau = Math.PI * 2
export function solarTime(hour) {
  const phase = (hour - 6) * tau / 24
  const elevation = Math.sin(phase)
  const day = smooth(elevation,-.19,.24)
  const twilight = Math.exp(-((elevation-.035)**2)/.033)
  const night = 1-smooth(elevation,-.36,.015)
  const moon = new THREE.Vector3(.25+.38*Math.cos(phase),.48-.425*elevation,-.535)
  return {phase,elevation,day,twilight,night,moon}
}

// A miniature sky behind the ridgeline. Clouds pass in front of both discs.
export function createNight(cabin) {
  const group = new THREE.Group()
  group.name = '山野 · 昼夜'
  const uniforms = {
    moment:{value:0}, moon:{value:new THREE.Vector3()}, solar:{value:new THREE.Vector2()},
    light:{value:new THREE.Vector4()}, visibility:{value:1}, bugs:{value:0}
  }
  // One screen-sized sky beyond the terrain, independent of the platform edges.
  const dome=new THREE.PlaneGeometry(2,2)
  uniforms.flash={value:0}
  const sky = new THREE.Mesh(dome,new THREE.ShaderMaterial({
    depthTest:false,depthWrite:false,uniforms,
    vertexShader:`
      varying vec2 pos;

      void main(){

        float aspect=projectionMatrix[1][1]/projectionMatrix[0][0];
        pos=vec2((uv.x-.5)*aspect*1.9,.377+(uv.y-.5)*1.9);
        gl_Position=vec4(position.xy,1.,1.);
      }`,
    fragmentShader:`
      varying vec2 pos;

      uniform float flash;
      uniform vec4 light;
      uniform float moment,visibility;
      uniform vec3 moon;
      uniform vec2 solar;
      float hash(vec2 p){
        vec3 s=fract(p.xyx*vec3(.1031,.1030,.0973));
        s+=dot(s,s.yzx+33.33);
        return fract((s.x+s.y)*s.z);
      }
      float noise(vec2 p){
        vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
        return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);
      }
      vec3 stars(vec2 p){
        vec2 cell=floor(p);
        float s=hash(cell);
        vec2 offset=vec2(hash(cell+13.),hash(cell+53.))*.74+.13;
        vec2 d=fract(p)-offset;
        float radius=.01+.047*pow(s,6.);
        float px=max(fwidth(p.x),fwidth(p.y));
        float point=1.-smoothstep(.0,max(radius,px*1.08),length(d));
        float flicker=.84+.16*sin(moment*(.7+1.6*s)+offset.y*64.);
        return mix(vec3(.56,.76,1.),vec3(1.,.93,.76),offset.x)*flicker*
          smoothstep(.45,.86,s)*(point*min(1.,radius*1.7/px)+.22*exp(-length(d)*22.));
      }
      void main(){

        float n=light.x, dusk=light.y, rise=light.z;
        float h=smoothstep(.32,1.34,pos.y);
        vec3 col=mix(vec3(.105,.235,.367),vec3(.016,.036,.114),h);
        float haze=noise(pos*vec2(3.,29.)+moment*.006)*.65+noise(pos*vec2(10.,58.))*.35;
        float band=exp(-pow(abs(pos.y-.52+.052*(haze-.5))*4.1,2.));
        float distanceSun=length(pos-solar);
        float glow=exp(-distanceSun*3.8);
        vec3 apricot=mix(vec3(1.,.36,.17),vec3(1.,.61,.36),rise);
        col=mix(col,mix(vec3(.27,.25,.49),apricot,clamp(.50*band+.81*glow+.32*(haze-.5),0.,1.)),dusk);
        col+=visibility*n*smoothstep(.35,.74,pos.y)*(stars(pos*23.)+stars(pos*37.+8.)*.58);
        vec2 q=(pos-moon.xy)/.052;
        float r=length(q);
        float lum=.91+.09*noise(q*4.)-.11*smoothstep(.44,.73,noise(q*2.)*.6+noise(q*8.)*.4);
        float disc=1.-smoothstep(.96,1.02,r);
        col+=n*visibility*vec3(.62,.79,1.)*(.30*exp(-r*.62)+.34*exp(-abs(r-1.)*3.5));
        col=mix(col,vec3(.96,.98,1.)*lum,n*visibility*disc);
        col+=visibility*dusk*(apricot*.39*exp(-distanceSun*9.)+vec3(1.,.87,.58)*(1.-smoothstep(.038,.042,distanceSun)));
        float day=light.w;
        vec3 blue=mix(vec3(.83,.9,.87),vec3(.24,.51,.72),h);
        blue=mix(vec3(.55,.65,.73),blue,visibility);
        col=mix(col,blue,day*(1.-dusk));
        // Distant, desaturated peaks dissolve into valley mist.
        float a=pos.x+.4*viewMatrix[0][2];
        float ridge=.53+.26*noise(vec2(a*3.,8.))+.07*noise(vec2(a*13.,6.))+.023*noise(vec2(a*72.,9.));
        float farHill=(1.-smoothstep(ridge-.008,ridge+.008,pos.y))*smoothstep(.34,.69,pos.y);
        float nearRidge=.37+.24*noise(vec2(a*4.,17.))+.06*noise(vec2(a*22.,1.));
        float nearHill=(1.-smoothstep(nearRidge-.006,nearRidge+.006,pos.y))*smoothstep(.18,.52,pos.y);
        vec3 hill=mix(vec3(.028,.081,.15),vec3(.26,.47,.55),day);
        col=mix(col,hill,.15*farHill+.21*nearHill);
        vec3 valley=mix(vec3(.046,.102,.157),vec3(.47,.62,.65),day);
        valley+=dusk*vec3(.14,.04,.024);
        col=mix(valley,col,smoothstep(-.35,.48,pos.y));
        col+=flash*.085;
        gl_FragColor=vec4(col,1.);
      }`
  }))
  sky.frustumCulled=false
  sky.renderOrder=-1000
  sky.name='山野 · 天际'
  group.add(sky)

  // Each insect has a resting place, a short wandering flight and a pulse.
  const geo=new THREE.BufferGeometry(), xyz=[], seeds=[]
  let state=791
  const rand=()=>((state=Math.imul(state,1664525)+1013904223>>>0)/4294967296)
  for(let i=0;i<76;i++){
    const x=rand()*1.42-.71, z=rand()*.5-.04
    xyz.push(x,Math.max(LAKE.level,heightAt(x,z))+.028+rand()**2*.102,z)
    seeds.push(rand()*tau,rand(),rand())
  }
  geo.setAttribute('position',new THREE.Float32BufferAttribute(xyz,3))
  geo.setAttribute('seed',new THREE.Float32BufferAttribute(seeds,3))
  const fireflies=new THREE.Points(geo,new THREE.ShaderMaterial({
    uniforms,transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,
    vertexShader:`
      #include <common>
      #include <logdepthbuf_pars_vertex>
      attribute vec3 seed;
      uniform float moment, bugs;
      varying float pulse;
      void main(){
        float t=moment*(.51+seed.y*.47)+seed.x*11.;
        vec3 p=position+vec3(.035*sin(t)+.014*cos(t*2.36),.017*sin(t*1.74)+.009*cos(t*.41),.029*cos(t*.83));
        vec4 v=modelViewMatrix*vec4(p,1.);
        gl_Position=projectionMatrix*v;
        gl_PointSize=clamp((27.+seed.z*17.)/max(.09,-v.z),6.,72.);
        pulse=bugs*pow(.5+.5*sin(t*2.6+sin(t*.67)),3.)*smoothstep(.05,.24,-v.z);
        #include <logdepthbuf_vertex>
      }`,
    fragmentShader:`
      #include <logdepthbuf_pars_fragment>
      varying float pulse;
      void main(){
        #include <logdepthbuf_fragment>
        float r=length(gl_PointCoord-.5)*2.;
        vec3 col=vec3(.74,1.,.18)*.54*exp(-r*4.8)+vec3(1.,1.,.66)*exp(-r*r*132.);
        gl_FragColor=vec4(col,pulse*(1.-smoothstep(.75,1.,r)));
      }`
  }))
  fireflies.renderOrder=6
  group.add(fireflies)
  const lamps=[]
  const haloUniform={value:0}
  for(const [x,y,z,size] of [[-.026,.05,.053,.109],[.07,.05,0,.128],[.042,.052,.059,.051],[.068,.097,0,.038]]){
    const halo=new THREE.Mesh(new THREE.PlaneGeometry(size,size),new THREE.ShaderMaterial({
      uniforms:{strength:haloUniform},transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,
      vertexShader:`
        #include <common>
        #include <logdepthbuf_pars_vertex>
        varying vec2 v;
        void main(){
          v=uv*2.-1.;
          vec4 anchor=modelViewMatrix*vec4(0.,0.,0.,1.);
          anchor.xy+=position.xy*length(modelMatrix[0].xyz);
          gl_Position=projectionMatrix*anchor;
          #include <logdepthbuf_vertex>
        }`,
      fragmentShader:`
        #include <logdepthbuf_pars_fragment>
        varying vec2 v;
        uniform float strength;
        void main(){
          #include <logdepthbuf_fragment>
          float r=length(v);
          gl_FragColor=vec4(1.,.46,.085,strength*exp(-4.4*r)*(1.-smoothstep(.65,1.,r)));
        }`
    }))
    halo.position.set(x,y,z)
    halo.renderOrder=5
    cabin.group.add(halo)
  }
  for(const [x,y,z,power] of [[-.026,.05,.064,.0012],[.081,.05,0,.0016],[.042,.052,.064,.00069]]){
    const lamp=new THREE.PointLight('#ff9e46',0,.109,2)
    lamp.position.set(x,y,z)
    cabin.group.add(lamp)
    lamps.push({lamp,power})
  }
  function update(clock,elapsed,cover,season,wet,flash=0) {
    const {moon,phase,night,day,twilight,elevation}=clock
    uniforms.moment.value=elapsed
    uniforms.moon.value.copy(moon)
    uniforms.solar.value.set(-.625*Math.cos(phase),.612+elevation*.83)
    uniforms.light.value.set(night,twilight,Math.cos(phase)>0?1:0,day)
    uniforms.visibility.value=(1-cover)**1.4
    uniforms.flash.value=flash
    uniforms.bugs.value=night*(season==='winter'?0:season==='summer'?1:.78)*(1-wet)*(1-cover)**2
    fireflies.visible=uniforms.bugs.value>.005
    const flame=(1-day+.48*twilight)*(1+.04*Math.sin(elapsed*4.2)+.02*Math.cos(elapsed*7.7))
    for(const {lamp,power} of lamps) lamp.intensity=power*flame*5.3
    haloUniform.value=.55*flame
  }
  return {group,sky,update}
}

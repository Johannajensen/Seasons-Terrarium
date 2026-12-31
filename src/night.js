import * as THREE from 'three'
import { heightAt, LAKE } from './terrain.js'

const smooth = THREE.MathUtils.smoothstep
const tau = Math.PI * 2
export function solarTime(hour, season = 'spring', world = 'valley') {
  const phase = (hour - 6) * tau / 24
  let elevation = Math.sin(phase)
  if (world === 'faroe') {
    // 62°N Faroe photoperiod: ~20h white-night summer, ~5.5h low winter sun
    const decl = { summer: 0.44, spring: 0.06, autumn: -0.06, winter: -0.44 }[season] ?? 0
    elevation = Math.sin(phase) * 0.72 + decl
  }
  const day = smooth(elevation, world === 'faroe' && season === 'summer' ? -0.24 : -0.19, 0.24)
  const twilight = Math.exp(-((elevation - .035) ** 2) / .033)
  const night = 1 - smooth(elevation, -.36, .015)
  const moon = new THREE.Vector3(.25 + .38 * Math.cos(phase), .48 - .425 * elevation, -.535)
  return { phase, elevation, day, twilight, night, moon }
}

// A miniature sky behind the ridgeline. Clouds pass in front of both discs.
export function createNight(cabin, world = 'valley') {
  const coast = world === 'coast'
  const faroe = world === 'faroe'
  const bay = coast || faroe
  const group = new THREE.Group()
  group.name = '山野 · 昼夜'
  const uniforms = {
    moment: { value: 0 }, moon: { value: new THREE.Vector3(0, 0, -1) }, solar: { value: new THREE.Vector3(0, 0, -1) },
    light: { value: new THREE.Vector4() }, visibility: { value: 1 }, bugs: { value: 0 }, aurora: { value: 0 }
  }
  // True 3D world-space sky dome so distant peaks, stars, sun & moon track camera pitch, yaw & zoom naturally.
  const dome = new THREE.PlaneGeometry(2, 2)
  uniforms.flash = { value: 0 }
  uniforms.veranda = { value: 0 }
  const defines = faroe ? { FAROE: 1, BAY: 1 } : coast ? { BAY: 1 } : {}
  const sky = new THREE.Mesh(dome, new THREE.ShaderMaterial({
    depthTest: false, depthWrite: false, uniforms, defines,
    vertexShader: `
      varying vec3 vWorldRay;
      void main(){
        vec3 viewRay=vec3(position.x/projectionMatrix[0][0],position.y/projectionMatrix[1][1],-1.);
        vWorldRay=viewRay*mat3(viewMatrix);
        gl_Position=vec4(position.xy,1.,1.);
      }`,
    fragmentShader: `
      varying vec3 vWorldRay;

      uniform float flash,veranda,aurora;
      uniform vec4 light;
      uniform float moment,visibility;
      uniform vec3 moon,solar;
      float hash(vec2 p){
        vec3 s=fract(p.xyx*vec3(.1031,.1030,.0973));
        s+=dot(s,s.yzx+33.33);
        return fract((s.x+s.y)*s.z);
      }
      vec3 hash33(vec3 p){
        p=fract(p*vec3(.1031,.1030,.0973));
        p+=dot(p,p.yxz+33.33);
        return fract((p.xxy+p.yxx)*p.zyx);
      }
      float noise(vec2 p){
        vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
        return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);
      }
      // Seamless 360-degree horizon ridge noise sampled on the XZ unit circle.
      float ringFbm(vec2 ring, float scale, vec2 seed){
        float n1=noise(ring*scale+seed);
        float n2=noise(ring*(scale*2.4)+seed*1.7);
        float n3=noise(ring*(scale*5.2)+seed*2.9);
        return n1*.60+n2*.28+n3*.12;
      }
      vec3 stars(vec3 dir, float scale){
        vec3 p=dir*scale;
        vec3 cell=floor(p);
        vec3 f=fract(p);
        vec3 h=hash33(cell);
        vec3 offset=.16+.68*hash33(cell+17.3);
        float d=length(f-offset);
        float px=max(length(fwidth(p)),.015);
        float radius=.022+.055*pow(h.x,6.);
        float point=1.-smoothstep(.0,max(radius,px*1.15),d);
        float flicker=.84+.16*sin(moment*(.7+1.6*h.y)+h.z*64.);
        return mix(vec3(.56,.76,1.),vec3(1.,.93,.76),h.z)*flicker*
          smoothstep(.48,.88,h.x)*(point*min(1.,radius*1.4/px)+.18*exp(-d*14.));
      }
      void main(){
        vec3 dir=normalize(vWorldRay);
        float elev=asin(clamp(dir.y,-1.,1.))+veranda*.09;
        vec2 ring=normalize(dir.xz+vec2(1e-5));

        float n=light.x, dusk=light.y, rise=light.z;
        float h=smoothstep(-.18,.56,elev);
        vec3 col=mix(vec3(.105,.235,.367),vec3(.016,.036,.114),h);
        if(dusk>.001){
          float haze=noise(vec2(atan(dir.x,dir.z)*2.5,elev*18.)+moment*.004)*.65+noise(ring*6.+elev*28.)*.35;
          float band=exp(-pow(abs(elev-.02+.03*(haze-.5))*5.8,2.));
          float distanceSun=length(dir-normalize(solar));
          float glow=exp(-distanceSun*3.4);
          vec3 apricot=mix(vec3(1.,.36,.17),vec3(1.,.61,.36),rise);
          col=mix(col,mix(vec3(.27,.25,.49),apricot,clamp(.50*band+.81*glow+.28*(haze-.5),0.,1.)),dusk);
          col+=visibility*dusk*(apricot*.38*exp(-distanceSun*7.5)+vec3(1.,.87,.58)*(1.-smoothstep(.026,.031,distanceSun)));
        }
        if(n>.001 && visibility>.001){
          col+=visibility*n*smoothstep(-.16,.14,elev)*(stars(dir,26.)+stars(dir+.31,42.)*.55);
          #ifdef FAROE
          if(aurora>.01 && elev>-.08){
            float az=atan(dir.x,-dir.z);
            float sweep=sin(az*2.6+moment*.15+sin(az*5.5-moment*.09)*.5);
            float cur1=exp(-pow((elev-.045-.042*sweep)*14.,2.));
            float cur2=exp(-pow((elev-.115+.036*cos(az*3.8-moment*.12))*11.,2.));
            float rays=.55+.45*noise(vec2(az*24.+moment*.25,elev*7.));
            float mask=smoothstep(-.06,.02,elev)*(1.-smoothstep(.24,.52,elev))*smoothstep(2.4,.2,abs(az));
            vec3 emerald=mix(vec3(.14,.98,.62),vec3(.58,.32,.98),smoothstep(.04,.22,elev));
            col+=emerald*(cur1*.92+cur2*.65)*rays*mask*aurora*n*visibility*1.05;
          }
          #endif
          vec3 mDir=normalize(moon);
          vec3 mRight=normalize(cross(vec3(0.,1.,0.),mDir));
          vec3 mUp=cross(mDir,mRight);
          vec2 q=vec2(dot(dir,mRight),dot(dir,mUp))/.034;
          float facing=step(0.,dot(dir,mDir));
          float r=length(q);
          float lum=.91+.09*noise(q*4.)-.11*smoothstep(.44,.73,noise(q*2.)*.6+noise(q*8.)*.4);
          float disc=(1.-smoothstep(.94,1.02,r))*facing;
          float moonGlow=(.26*exp(-r*.58)+.28*exp(-abs(r-1.)*3.2))*facing;
          col+=n*visibility*vec3(.62,.79,1.)*moonGlow;
          col=mix(col,vec3(.96,.98,1.)*lum,n*visibility*disc);
        }
        float day=light.w;
        vec3 blue=mix(vec3(.82,.89,.87),vec3(.24,.51,.72),h);
        blue=mix(vec3(.55,.65,.73),blue,visibility);
        col=mix(col,blue,day*(1.-dusk));
        #ifdef FAROE
        float horizon=-.158;
        float az=atan(ring.x,ring.y);
        // Discrete tilted basalt neighbor islands (Kunoy / Kalsoy / Streymoy) separated by North Atlantic sound channels.
        float isl1=exp(-pow((az+.92)/.42,2.))*(.078+.038*sin(az*5.5+1.2))*smoothstep(-.62,-.45,az);
        float isl2=exp(-pow((az-2.05)/.48,2.))*(.095+.042*noise(ring*5.))*smoothstep(.55,.82,abs(az-2.05)*1.4);
        float isl3=exp(-pow((az+2.35)/.36,2.))*(.084+.032*abs(noise(ring*8.+3.)));
        float farIslands=max(isl2,isl3)*(.82+.18*ringFbm(ring,4.2,vec2(3.1,7.4)));
        float nearIsland=(exp(-pow((az-2.62)/.24,2.))+exp(-pow((az+1.45)/.26,2.)))*.072*(.75+.25*noise(ring*11.+2.1));
        vec3 isleFarCol=mix(vec3(.036,.095,.18),vec3(.42,.58,.68),day)+dusk*vec3(.24,.06,-.03);
        vec3 isleNearCol=mix(vec3(.038,.098,.185),vec3(.25,.42,.52),day)+dusk*vec3(.22,.05,-.04);
        col=mix(col,isleFarCol,.58*(1.-smoothstep(horizon+farIslands-.003,horizon+farIslands+.003,elev)));
        col=mix(col,isleNearCol,.76*(1.-smoothstep(horizon+nearIsland-.0025,horizon+nearIsland+.0025,elev)));
        vec3 tide=mix(vec3(.022,.068,.14),vec3(.12,.38,.54),day)+dusk*vec3(.20,.05,.02);
        float band=smoothstep(-.46,-.14,elev);
        tide=mix(tide,col,band*.50);
        col=mix(tide,col,smoothstep(horizon-.008,horizon+.004,elev));
        #elif defined(BAY)
        float horizon=-.165;
        float coastMask=smoothstep(.12,.72,abs(ring.x));
        float headFar=(.055*ringFbm(ring,2.6,vec2(6.5,2.1))+.022*abs(noise(ring*13.+17.)))*coastMask;
        float headMid=(.042*ringFbm(ring,3.4,vec2(11.3,5.4))+.018*abs(noise(ring*19.+4.)))*smoothstep(.18,.80,abs(ring.x));
        float headNear=(.030*ringFbm(ring,4.2,vec2(17.1,9.7))+.014*abs(noise(ring*26.+9.)))*smoothstep(.24,.88,abs(ring.x));
        vec3 mistyFar=mix(vec3(.042,.11,.20),vec3(.48,.71,.81),day)+dusk*vec3(.36,.06,-.04);
        vec3 mistyMid=mix(vec3(.045,.115,.21),vec3(.35,.63,.73),day)+dusk*vec3(.35,.045,-.055);
        vec3 mistyNear=mix(vec3(.048,.12,.22),vec3(.24,.54,.63),day)+dusk*vec3(.33,.035,-.065);
        col=mix(col,mistyFar,.38*(1.-smoothstep(horizon+headFar-.004,horizon+headFar+.004,elev)));
        col=mix(col,mistyMid,.54*(1.-smoothstep(horizon+headMid-.004,horizon+headMid+.004,elev)));
        col=mix(col,mistyNear,.72*(1.-smoothstep(horizon+headNear-.003,horizon+headNear+.003,elev)));
        vec3 tide=mix(vec3(.026,.078,.158),vec3(.14,.46,.62),day);
        tide+=dusk*vec3(.28,.055,.020);
        float band=smoothstep(-.46,-.14,elev);
        tide=mix(tide,col,band*.48);
        col=mix(tide,col,smoothstep(horizon-.008,horizon+.004,elev));
        #else
        // Distant 360-degree alpine horizon peaks anchored in world space, dissolving softly into valley mist.
        float farBase=ringFbm(ring,2.4,vec2(3.1,8.2));
        float farRidge=-.135+.135*pow(farBase,1.25)+.022*noise(ring*11.+vec2(6.,2.));
        float farHill=(1.-smoothstep(farRidge-.010,farRidge+.010,elev))*smoothstep(-.25,-.06,elev);
        float nearBase=ringFbm(ring,3.4,vec2(14.7,1.9));
        float nearRidge=-.185+.120*pow(nearBase,1.3)+.018*noise(ring*14.+vec2(1.,9.));
        float nearHill=(1.-smoothstep(nearRidge-.008,nearRidge+.008,elev))*smoothstep(-.30,-.11,elev);
        vec3 hill=mix(vec3(.032,.085,.15),vec3(.31,.49,.56),day);
        hill+=dusk*vec3(.12,.045,.03);
        col=mix(col,hill,.18*farHill+.22*nearHill);
        vec3 valley=mix(vec3(.042,.095,.148),vec3(.50,.64,.67),day);
        valley+=dusk*vec3(.13,.04,.024);
        col=mix(valley,col,smoothstep(-.42,-.04,elev));
        #endif
        col+=flash*.085;
        gl_FragColor=vec4(col,1.);
      }`
  }))
  sky.frustumCulled = false
  sky.renderOrder = -1000
  sky.name = '山野 · 天际'
  group.add(sky)

  // Each insect has a resting place, a short wandering flight and a pulse.
  const geo = new THREE.BufferGeometry(), xyz = [], seeds = []
  let state = 791
  const rand = () => ((state = Math.imul(state, 1664525) + 1013904223 >>> 0) / 4294967296)
  for (let i = 0; i < (bay ? 0 : 76); i++) {
    const x = rand() * 1.42 - .71, z = rand() * .5 - .04
    xyz.push(x, Math.max(LAKE.level, heightAt(x, z)) + .028 + rand() ** 2 * .102, z)
    seeds.push(rand() * tau, rand(), rand())
  }
  geo.setAttribute('position', new THREE.Float32BufferAttribute(xyz, 3))
  geo.setAttribute('seed', new THREE.Float32BufferAttribute(seeds, 3))
  const fireflies = new THREE.Points(geo, new THREE.ShaderMaterial({
    uniforms, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: `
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
    fragmentShader: `
      #include <logdepthbuf_pars_fragment>
      varying float pulse;
      void main(){
        #include <logdepthbuf_fragment>
        float r=length(gl_PointCoord-.5)*2.;
        vec3 col=vec3(.74,1.,.18)*.54*exp(-r*4.8)+vec3(1.,1.,.66)*exp(-r*r*132.);
        gl_FragColor=vec4(col,pulse*(1.-smoothstep(.75,1.,r)));
      }`
  }))
  fireflies.renderOrder = 6
  group.add(fireflies)
  const lamps = []
  const haloUniform = { value: 0 }
  for (const [x, y, z, size] of [[-.026, .05, .053, .109], [.07, .05, 0, .128], [.042, .052, .059, .051], [.068, .097, 0, .038]]) {
    const halo = new THREE.Mesh(new THREE.PlaneGeometry(size, size), new THREE.ShaderMaterial({
      uniforms: { strength: haloUniform }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: `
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
      fragmentShader: `
        #include <logdepthbuf_pars_fragment>
        varying vec2 v;
        uniform float strength;
        void main(){
          #include <logdepthbuf_fragment>
          float r=length(v);
          gl_FragColor=vec4(1.,.46,.085,strength*exp(-4.4*r)*(1.-smoothstep(.65,1.,r)));
        }`
    }))
    halo.position.set(x, y, z)
    halo.renderOrder = 5
    cabin.group.add(halo)
  }
  for (const [x, y, z, power] of [[-.026, .05, .064, .0012], [.081, .05, 0, .0016], [.042, .052, .064, .00069]]) {
    const lamp = new THREE.PointLight('#ff9e46', 0, .109, 2)
    lamp.position.set(x, y, z)
    cabin.group.add(lamp)
    lamps.push({ lamp, power })
  }
  function update(clock, elapsed, cover, season, wet, flash = 0) {
    const { phase, night, day, twilight, elevation } = clock
    uniforms.moment.value = elapsed
    const mx = bay ? .48 + .20 * Math.cos(phase) : -.12 + .32 * Math.cos(phase)
    uniforms.moon.value.set(mx, -.075 - .05 * elevation, -1).normalize()
    uniforms.solar.value.set(-.85 * Math.cos(phase), -.02 + elevation * .36, -.8).normalize()
    uniforms.light.value.set(night, twilight, Math.cos(phase) > 0 ? 1 : 0, day)
    uniforms.visibility.value = (1 - cover) ** 1.4
    uniforms.flash.value = flash
    uniforms.aurora.value = faroe && season !== 'summer' ? 1 : 0
    uniforms.bugs.value = night * (season === 'winter' ? 0 : season === 'summer' ? 1 : .78) * (1 - wet) * (1 - cover) ** 2
    fireflies.visible = !bay && uniforms.bugs.value > .005
    const flame = (1 - day + .48 * twilight) * (1 + .04 * Math.sin(elapsed * 4.2) + .02 * Math.cos(elapsed * 7.7))
    for (const { lamp, power } of lamps) lamp.intensity = power * flame * 5.3
    haloUniform.value = .55 * flame
  }
  return { group, sky, update, setView(id) { uniforms.veranda.value = bay && (id === 'terrace' || id === 'drive' || id === 'kallur' || id === 'arch') ? 1 : 0 } }
}

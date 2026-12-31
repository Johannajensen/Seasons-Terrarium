import * as T from 'three'

export const level = 0.148
export const waterfallX = -0.155
export const waterfallZ = 0.212

const swellGlsl = `
  uniform float t, wind;
  float swell(vec2 p){
    float amp = .0038 + .0042 * wind;
    return amp * (
      sin(32.*p.x + 11.*p.y + t*1.95) +
      .56*sin(51.*p.x - 27.*p.y + t*2.48) +
      .28*sin(29.*p.y + 78.*p.x + t*3.15)
    );
  }
`

function rippleTexture() {
  let seed = 8317
  const data = new Uint8Array(256 * 256)
  for (let i = 0; i < data.length; i++) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    data[i] = seed >>> 24
  }
  const map = new T.DataTexture(data, 256, 256, T.RedFormat)
  map.magFilter = map.minFilter = T.LinearFilter
  map.wrapS = map.wrapT = T.RepeatWrapping
  map.needsUpdate = true
  return map
}

export function createFaroeSea(distanceToSea, stackDistance) {
  const group = new T.Group()
  group.name = '法罗海域 · 北大西洋涌浪'
  const rings = Array.from({ length: 6 }, () => new T.Vector4(0, 0, -10, 0))
  const ripple = rippleTexture()
  const uniforms = {
    tile: { value: ripple },
    t: { value: 0 },
    wind: { value: 0.25 },
    light: { value: new T.Vector4() },
    rings: { value: rings },
    veranda: { value: 0 },
    plunge: { value: new T.Vector2(waterfallX, waterfallZ + 0.042) },
  }

  const vertexShader = swellGlsl + `
    attribute float distanceInlet;
    varying vec3 p;
    varying float d;
    varying vec4 clip;
    void main(){
      d = distanceInlet;
      p = position;
      p.y += swell(p.xz) * smoothstep(0., .12, d);
      clip = gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.);
    }`

  const fragmentShader = `
    varying vec3 p;
    varying float d;
    varying vec4 clip;
    uniform float t, wind, veranda;
    uniform vec2 plunge;
    uniform vec4 light, rings[6];
    uniform sampler2D tile;
    float noise(vec2 q){ return texture2D(tile, q / 256.).r; }
    void main(){
      float horizon = clip.y / clip.w - .155 * veranda;
      float sky = (1. - smoothstep(.68, .92, viewMatrix[1][2])) * smoothstep(.025, .23, horizon);
      float fade = max(sky * smoothstep(.04, .28, d), smoothstep(2.05, 3.85, length(p.xz)));
      if(fade > .998) discard;
      float day = light.x, dusk = light.y, overcast = light.z;
      vec2 q = p.xz;
      float m = noise(q * vec2(14., 20.) + vec2(t * .42, t * .21));
      float n = noise(q * vec2(56., 118.) + vec2(t * .82, -t * .44) + m);
      float f = noise(q * vec2(126., 270.) + vec2(-t * .85, t * .45) + n);

      // Deep cold North Atlantic steel-indigo transitioning to crisp subpolar turquoise-teal near reefs.
      float depth = max(0., d + .075 * (m - .5) + .08 * sin(10. * q.y + 3. * q.x));
      vec3 sea = mix(vec3(.13, .45, .52), vec3(.032, .29, .45), smoothstep(0., .11, depth));
      sea = mix(sea, vec3(.025, .145, .295), smoothstep(.055, .36, depth));
      sea += vec3(.026, .048, .058) * (m + n * .55 - .72);

      // White Atlantic surf breakers and sweeping tidal foam currents around cliffs & stacks.
      float stormBoost = clamp(wind * .55, 0., .75);
      if(d < .36){
        float strand = d + .013 * (n - .5) + .008 * (f - .5) + .016 * sin(26. * q.y + t * 1.2) + .018 * sin(1.9 * t + q.y * 11.);
        float wash = (1. - smoothstep(.001, .016, abs(strand - .005))) * (.88 + .35 * stormBoost);
        float breaker = abs(fract(strand * 6.8 + t * (.22 + .08 * stormBoost) + .22 * m) - .5);
        wash += (.52 + .26 * stormBoost) * (1. - smoothstep(.01, .055, breaker)) * (1. - smoothstep(.03, .32, d)) * smoothstep(.20, .56, n);
        wash += (.58 + .25 * stormBoost) * (1. - smoothstep(.005, .052, strand)) * smoothstep(.35, .71, f);
        // Subtle open-ocean whitecaps under Atlantic gales
        float whitecap = smoothstep(.78 - .14 * stormBoost, .92 - .10 * stormBoost, f * .55 + n * .45) * stormBoost * smoothstep(.06, .30, d);
        wash += whitecap * .62;
        sea = mix(sea, vec3(.93, .98, .99), clamp(wash, 0., .97));
      } else if(stormBoost > .15){
        float whitecap = smoothstep(.82 - .12 * stormBoost, .94 - .08 * stormBoost, f * .56 + n * .44) * stormBoost;
        sea = mix(sea, vec3(.90, .96, .98), clamp(whitecap * .58, 0., .85));
      }

      // Churning plunge pool foam under Múlafossur cliff waterfall.
      float pd = length(q - plunge);
      float plungeWash = exp(-pd * 32.) * (.62 + .38 * sin(t * 9.5 + pd * 80.)) + exp(-pd * 14.) * .38 * smoothstep(.28, .66, n);
      sea = mix(sea, vec3(.94, .98, 1.), clamp(plungeWash, 0., .95));

      // Interactive water ripples from clicks or rain.
      if(t - rings[0].z < 2.2 || t - rings[1].z < 2.2 || t - rings[2].z < 2.2 || t - rings[3].z < 2.2 || t - rings[4].z < 2.2 || t - rings[5].z < 2.2){
        for(int i = 0; i < 6; i++){
          float age = t - rings[i].z;
          if(age < 2.2){
            float r = length(q - rings[i].xy) - age * .09;
            sea += rings[i].w * (1. - age * .45) * exp(-abs(r) * 165.) * (.32 + .22 * cos(r * 780.));
          }
        }
      }

      // Subpolar specular glint & cold dusk reflection
      float trail = exp(-abs(q.x - .35 + .07 * sin(5. * q.y) + .22 * (n - .5)) * 6.5);
      float glint = smoothstep(.69, .84, f * .45 + n * .44 + m * .22);
      float mirror = trail * (.30 * n + .62 * glint + .16 * f) * (1. - overcast);
      sea += glint * (.07 + trail * .28) * (1. - overcast);
      sea = mix(sea, vec3(.78, .48, .42), dusk * .32);
      sea += vec3(1., .65, .32) * dusk * mirror;
      sea += vec3(1.05, .98, .96) * (1. - day) * mirror * 1.45;

      // Overcast slate mood & North Atlantic haze
      sea = mix(sea, vec3(.32, .44, .52) * (.50 + .62 * sea.g), overcast * .70);
      sea *= mix(vec3(.22, .32, .42), vec3(1.), day);
      vec3 haze = mix(vec3(.055, .13, .22), vec3(.66, .77, .82), day) + dusk * vec3(.22, .055, -.08);
      sea = mix(sea, haze, smoothstep(.22, .98, d) * (.15 + .28 * sky));
      gl_FragColor = vec4(sea, 1. - fade);
    }`

  const grid = new T.PlaneGeometry(1, 1, 136, 108)
  const pos = grid.attributes.position
  const dist = new Float32Array(pos.count)
  const span = (v, edge) => v * .016 + Math.sign(v) * Math.max(0, Math.abs(v) - edge) ** 2 * .092
  for (let i = 0; i < pos.count; i++) {
    const x = span(i % 137 - 68, 56), z = span(Math.floor(i / 137) - 54, 42)
    pos.setXYZ(i, x, level, z)
    dist[i] = Math.min(distanceToSea(x, z), stackDistance(x, z))
  }
  grid.setAttribute('distanceInlet', new T.BufferAttribute(dist, 1))
  const surface = new T.Mesh(grid, new T.ShaderMaterial({
    vertexShader, fragmentShader, uniforms, transparent: true,
  }))
  surface.name = '法罗海水'
  surface.renderOrder = -4
  group.add(surface)

  // ---- Múlafossur Cliff Waterfall & Stream Ribbon + Wind-Blown Spray ----
  const streamGeo = new T.PlaneGeometry(0.026, 0.24, 6, 20)
  streamGeo.rotateX(-Math.PI / 2)
  const fallGeo = new T.PlaneGeometry(0.032, 0.178, 10, 22)
  const wfUniforms = {
    t: { value: 0 },
    wind: { value: 0.25 },
    wet: { value: 0 },
    light: uniforms.light,
  }
  const fallMat = new T.ShaderMaterial({
    uniforms: wfUniforms,
    transparent: true,
    depthWrite: false,
    side: T.DoubleSide,
    vertexShader: `
      uniform float t, wind;
      varying vec2 vUv;
      void main(){
        vUv = uv;
        vec3 p = position;
        float drop = 1. - uv.y;
        // Smooth lip crest curving right from the cliff brow down into North Atlantic surf + gale drift
        float arc = sin(drop * 1.48) * .058 - .022 * (1. - drop);
        float sprayDrift = (wind * .055) * pow(drop, 1.45) * (1. + .22 * sin(t * 5.2 + drop * 9.));
        p.z += arc;
        p.x += sprayDrift;
        p.x *= 1. + drop * (.42 + wind * .48);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.);
      }`,
    fragmentShader: `
      uniform float t, wind, wet;
      uniform vec4 light;
      varying vec2 vUv;
      float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float noise(vec2 p){
        vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f);
        return mix(mix(hash(i), hash(i+vec2(1,0)), f.x), mix(hash(i+vec2(0,1)), hash(i+1.), f.x), f.y);
      }
      void main(){
        float drop = 1. - vUv.y;
        float n1 = noise(vec2(vUv.x * 11., vUv.y * 10. + t * 3.8));
        float n2 = noise(vec2(vUv.x * 23., vUv.y * 22. + t * 6.5));
        float streak = .52 * n1 + .48 * n2;
        float edge = 1. - smoothstep(.24, .50, abs(vUv.x - .5));
        float topBlend = smoothstep(0., .03, drop);
        float disperse = mix(1., .68, clamp(wind * .55, 0., .65) * drop);
        float mist = smoothstep(.62, 1., drop) * (.35 + .35 * wind);
        float alpha = edge * topBlend * (smoothstep(.26, .78, streak + .25 * (1. - drop)) * disperse + mist * .45);
        alpha *= (.78 + .22 * wet);
        alpha = clamp(alpha, 0., .92);
        if(alpha < .02) discard;
        float day = light.x, dusk = light.y;
        vec3 col = mix(vec3(.68, .80, .88), vec3(.95, .98, 1.), .45 + .55 * streak);
        col *= mix(.34, 1., day);
        col = mix(col, vec3(1., .76, .62), dusk * .38);
        gl_FragColor = vec4(col, alpha);
      }`,
  })
  const fallMesh = new T.Mesh(fallGeo, fallMat)
  fallMesh.position.set(waterfallX, level + 0.088, waterfallZ + 0.015)
  fallMesh.renderOrder = 3
  fallMesh.name = '穆拉福斯瀑布'
  group.add(fallMesh)

  const sprayRing = new T.Mesh(new T.PlaneGeometry(0.16, 0.16).rotateX(-Math.PI / 2), new T.ShaderMaterial({
    uniforms: wfUniforms,
    transparent: true,
    depthWrite: false,
    vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`,
    fragmentShader: `
      uniform float t, wind, wet;
      uniform vec4 light;
      varying vec2 vUv;
      float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float noise(vec2 p){
        vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f);
        return mix(mix(hash(i), hash(i+vec2(1,0)), f.x), mix(hash(i+vec2(0,1)), hash(i+1.), f.x), f.y);
      }
      void main(){
        vec2 q = vUv - .5;
        float r = length(q * vec2(1., 1.25));
        float n = noise(vUv * 8. + vec2(-t * .65, t * .9));
        float a = smoothstep(.52, .05, r) * smoothstep(.24, .75, n + (1. - r) * .35) * (.55 + .25 * wet + .18 * wind);
        if(a < .02) discard;
        vec3 col = mix(vec3(.42, .56, .66), vec3(.94, .98, 1.), light.x);
        gl_FragColor = vec4(col, a);
      }`,
  }))
  sprayRing.position.set(waterfallX, level + 0.012, waterfallZ + 0.056)
  sprayRing.renderOrder = 4
  group.add(sprayRing)

  let cursor = 0
  return {
    group,
    streamGeo,
    dispose() { ripple.dispose() },
    setView(id) { uniforms.veranda.value = id === 'kallur' || id === 'arch' ? 1 : 0 },
    isSurface: hit => hit?.object.name === '法罗海水',
    addRipple(x, z, power) {
      if (Math.min(distanceToSea(x, z), stackDistance(x, z)) >= -.01) {
        rings[cursor++ % rings.length].set(x, z, uniforms.t.value, power * .52)
      }
    },
    rainImpact() { group.userData.rainImpacts = (group.userData.rainImpacts || 0) + 1 },
    updateSeason() {},
    setSky({ day, twilight, night }, cover) {
      uniforms.light.value.set(day, twilight, cover, night)
    },
    update(t, wind, wet = 0) {
      uniforms.t.value = t
      uniforms.wind.value = wind
      wfUniforms.t.value = t
      wfUniforms.wind.value = wind
      wfUniforms.wet.value = wet
      sprayRing.position.x = waterfallX + wind * .022
    },
  }
}

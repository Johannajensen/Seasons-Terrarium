import { PCFShadowMap, WebGLRenderer } from 'three'
import { createScene } from './scene.js'

// The public viewer owns one scene and one canvas. The authoring UI stays
// available through the edit3d-mode switch in index.html.
export function startViewer(container) {
  const quality=new URLSearchParams(location.search).get('quality')
  const adaptive=quality!=='detail' && quality!=='light'
  const budgets=[720000,1080000,1620000,2600000]
  const steps=[12,15,18,26]
  let level=quality==='detail'?3:quality==='light'?0:2
  const renderer=new WebGLRenderer({antialias:quality!=='light'})
  renderer.shadowMap.enabled=true
  renderer.shadowMap.type=PCFShadowMap
  const canvas=renderer.domElement
  canvas.style.cssText='display:block;width:100%;height:100%;touch-action:none'
  canvas.tabIndex=0
  container.style.position='relative'
  container.append(canvas)
  const controller=new AbortController()
  const {signal}=controller
  let world,play,session
  function unmount(){
    session.abort()
    play.dispose()
    world.dispose()
    renderer.renderLists.dispose()
  }
  function mount(name,initial){
    session=new AbortController()
    world=createScene({world:name,onWorld:switchWorld,initial})
    play=world.play({canvas,container,signal:session.signal})
  }
  let switching=false
  async function switchWorld(name,initial){
    if(switching)return
    switching=true
    const label=document.createElement('div')
    label.textContent=name==='coast'?'前往马德拉岛…':name==='faroe'?'前往法罗群岛…':'前往山湖…'
    label.setAttribute('role','status')
    label.style.cssText='position:absolute;inset:0;display:grid;place-items:center;z-index:40;background:#14242caa;color:#fff8e9;letter-spacing:.18em'
    container.append(label)
    await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))
    if(signal.aborted){label.remove();return}
    const url=new URL(location.href)
    url.searchParams.set('world',name)
    url.searchParams.delete('view')
    for(const [key,value] of Object.entries(initial))url.searchParams.set(key,value)
    // file: URLs may disallow replaceState. Navigation still works offline.
    try{ history.replaceState(null,'',url) }catch{}
    unmount()
    mount(name,initial)
    canvas.style.cursor='default'
    resize()
    resume()
    label.remove()
    switching=false
  }
  const selected=new URLSearchParams(location.search).get('world')||document.body.dataset.entryWorld
  mount(selected==='coast'||selected==='faroe'?selected:'valley')
  let lastDpr=0
  function resize(){
    const w=Math.max(1,container.clientWidth)
    const h=Math.max(1,container.clientHeight)
    lastDpr=window.devicePixelRatio||1
    const scale=Math.min(lastDpr,1.75,Math.sqrt(budgets[level]/(w*h)))
    if(renderer.getPixelRatio()!==scale || canvas.width!==Math.floor(w*scale) || canvas.height!==Math.floor(h*scale))
      renderer.setDrawingBufferSize(w,h,scale)
    world.camera.aspect=w/h
    world.camera.updateProjectionMatrix()
  }
  const observer=new ResizeObserver(resize)
  observer.observe(container)
  resize()

  let activity=performance.now(), last=0, due=0, request=0
  let frames=0,period=0,cooldown=.65
  function wake(){
    const now=performance.now()
    if(now-activity>15000){due=0;frames=period=0}
    activity=now
  }
  for(const event of ['pointerdown','pointermove','wheel','keydown','input']){
    container.addEventListener(event,wake,{signal,passive:true})
  }
  function tune(dt,idle){
    if(!adaptive)return
    if(cooldown>0){cooldown-=dt;return}
    frames++
    period+=dt
    if(period<1.4 || frames<14)return
    const fps=frames/period
    let next=level
    if(fps<(idle?24:33))next=Math.max(0,level-1)
    else if(!idle && fps>55)next=Math.min(2,level+1)
    if(next!==level){
      cooldown=next<level ? .55 : 4
      level=next
      resize()
    }
    frames=period=0
  }
  // Optional, read-only diagnostics for comparing machines. Measure the
  // real elapsed time, not the simulation step (which is clamped).
  const meter=document.createElement('output')
  meter.hidden=true
  meter.style.cssText='position:absolute;left:12px;top:20%;padding:6px 9px;background:#101c24d9;color:#fff;border-radius:8px;font:12px monospace;pointer-events:none;z-index:30'
  container.append(meter)
  let sampleStart=0,samples=0
  window.addEventListener('keydown',e=>{
    if(e.code!=='KeyP'||e.repeat||e.ctrlKey||e.altKey||e.metaKey||e.target.isContentEditable)return
    meter.hidden=!meter.hidden
    meter.textContent='测量帧率…'
    sampleStart=performance.now()
    samples=0
  },{signal})
  function render(now){
    if(now<due-1){request=requestAnimationFrame(render);return}
    const idle=now-activity>15000
    const interval=1000/(idle?30:60)
    due=now-Math.max(0,Math.min(now-due,interval*.5))+interval
    const dt=last?Math.max(0,Math.min(.1,(now-last)/1000)):1/60
    last=now
    if(lastDpr!==window.devicePixelRatio)resize()
    tune(dt,idle)
    play.update(dt,steps[level])
    renderer.render(world.scene,world.camera)
    request=requestAnimationFrame(render)
    if(!meter.hidden){
      samples++
      if(now-sampleStart>=1000){
        const fps=Math.round(samples*1000/(now-sampleStart))
        meter.textContent=`${fps} FPS · ${canvas.width} × ${canvas.height} · ${idle?'静置':adaptive?'自动':level===0?'流畅':'精细'}`
        sampleStart=now
        samples=0
      }
    }
  }
  function resume(){
    cancelAnimationFrame(request)
    last=due=0
    samples=0
    sampleStart=performance.now()
    frames=period=0
    if(!document.hidden && !renderer.getContext().isContextLost()){
      wake()
      request=requestAnimationFrame(render)
    }
  }
  document.addEventListener('visibilitychange',resume,{signal})
  canvas.addEventListener('webglcontextlost',()=>cancelAnimationFrame(request),{signal})
  canvas.addEventListener('webglcontextrestored',()=>{
    world.scene.traverse(o=>{if(o.shadow)o.shadow.needsUpdate=true})
    resume()
  },{signal})
  resume()
  return ()=>{
    cancelAnimationFrame(request)
    observer.disconnect()
    controller.abort()
    unmount()
    renderer.dispose()
    canvas.remove()
    meter.remove()
  }
}

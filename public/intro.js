/* Original landscape drawn once at display resolution. Only the lights animate. */
(() => {
  const intro=document.getElementById('sky-intro')
  const canvas=intro.querySelector('canvas')
  const ctx=canvas.getContext('2d')
  function paint(){
    const w=innerWidth,h=innerHeight,d=Math.min(devicePixelRatio,2)
    canvas.width=w*d
    canvas.height=h*d
    ctx.scale(w*d,h*d)
    let seed=786
    const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
    function fill(stops,y=0){
      const g=ctx.createLinearGradient(0,y,0,1)
      for(const [at,c] of stops)g.addColorStop(at,c)
      ctx.fillStyle=g
      ctx.fillRect(0,y,1,1-y)
    }
    function glow(x,y,r,c){
      ctx.save()
      ctx.translate(x,y)
      ctx.scale(h/w,1)
      const g=ctx.createRadialGradient(0,0,0,0,0,r)
      g.addColorStop(0,c)
      g.addColorStop(1,'transparent')
      ctx.fillStyle=g
      ctx.fillRect(-r,-r,2*r,2*r)
      ctx.restore()
    }
    fill([[0,'#050e24'],[.32,'#132d53'],[.56,'#35597b'],[.69,'#9f8ea4'],[.765,'#f4be9a'],[1,'#2b334e']])
    glow(.5,.31,.44,'#56bfc444')
    glow(.13,.45,.35,'#9168c137')
    for(let i=0;i<w*.55;i++){
      const x=rand(),y=rand()*.69,s=(.3+rand()**4*1.35)/h
      ctx.fillStyle='rgba(218,244,255,'+(.15+.72*rand())+')'
      ctx.beginPath();ctx.ellipse(x,y,s*h/w,s,0,0,7);ctx.fill()
      if(i%19===0)glow(x,y,.012,'#b8eaff57')
    }
    const water=.774
    fill([[0,'#a6949b'],[.09,'#597491'],[.47,'#183858'],[1,'#09172d']],water)
    for(let i=0;i<790;i++){
      const x=rand(), y=rand(), span=rand()*.043
      ctx.fillStyle='rgba(129,195,221,'+rand()*.32+')'
      ctx.fillRect(x,water+.226*y,span,.0005+.001*rand())
      if(i%4===0){
        ctx.fillStyle='rgba(255,206,143,'+rand()*.55*(1-y)+')'
        ctx.fillRect(.5+(rand()-.5)*(.085+y*.19)-span/2,water+.226*y,span,.0012)
      }
    }
    function pine(x,y,size){
      ctx.save();ctx.translate(x,y);ctx.scale(size*h/w,size)
      ctx.beginPath();ctx.moveTo(0,-1)
      for(const sign of [1,-1]){
        for(let j=1;j<=9;j++){
          const k=sign===1?j:10-j
          ctx.lineTo(sign*(.013*k+.018*rand()),-.97+.095*k)
          ctx.lineTo(sign*.007*k,-1+.095*k)
        }
        if(sign===1){ctx.lineTo(.012,.02);ctx.lineTo(-.012,.02)}
      }
      ctx.fill();ctx.restore()
    }
    const layers=['#576487','#354e71','#223c5c','#112c46','#091f34','#051325']
    layers.forEach((color,k)=>{
      const baseline=water+.007*k, y=[]
      const steps=Math.ceil(w/2)
      let rough=0
      for(let i=0;i<=steps;i++){
        const x=i/steps, edge=Math.abs(x-.5)*2
        rough=rough*.9+(rand()-.5)*.008
        const ridge=.265+.075*Math.sin(16*x+k*3)+.035*Math.cos(44*x+k)+.022*Math.sin(81*x+5*k)-k*.022+rough
        y.push(.735+.037*k-ridge*edge**.8)
      }
      ctx.fillStyle=color
      ctx.save();ctx.beginPath();ctx.rect(0,0,1,baseline);ctx.clip()
      ctx.beginPath();ctx.moveTo(0,baseline)
      for(let i=0;i<=steps;i++)ctx.lineTo(i/steps,y[i])
      ctx.lineTo(1,baseline);ctx.closePath();ctx.fill()
      if(k>=2)for(let i=0;i<steps;i++){
        const size=.008+rand()**2*.007*(k-1)**2
        if(y[i]<baseline-.004)pine(i/steps,y[i]+.004,size*Math.min(1,(baseline-y[i])*22))
      }
      ctx.restore()
      if(k<4){
        const g=ctx.createLinearGradient(0,.6,0,baseline)
        g.addColorStop(0,'#9fbfd100');g.addColorStop(1,'#b0cede65')
        ctx.fillStyle=g;ctx.fillRect(0,.6,1,baseline-.6)
      }
    })
    for(const side of [0,1]){
      ctx.fillStyle='#040f20'
      ctx.beginPath();ctx.moveTo(side,.77)
      for(let i=0;i<=100;i++){
        const u=i/100
        ctx.lineTo(Math.abs(side-.4*u),.77+.26*u+.012*Math.sin(u*19+side)+rand()*.012)
      }
      ctx.lineTo(side,1.06);ctx.fill()
      for(let i=0;i<80;i++){
        const t=rand(),x=Math.abs(side-t*.25)
        pine(x,.82+t*.157,.015+rand()**1.8*.38*(1-t))
      }
    }
    fill([[0,'#030a1700'],[.76,'#030a1700'],[1,'#030a17ca']])
  }
  paint()
  addEventListener('resize',paint)
  const sparks=intro.querySelector('.sparks')
  for(let i=0;i<44;i++){
    const el=document.createElement('i')
    el.style.cssText='left:'+Math.random()*100+'%;top:'+Math.random()*93+'%;animation-delay:-'+Math.random()*6+'s'
    sparks.append(el)
  }
  let finished=false
  window.finishIntro=async error=>{
    if(finished)return
    if(error){
      intro.querySelector('.status').textContent='场景未能启动，请刷新重试'
      intro.classList.add('failed')
      return
    }
    finished=true
    await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))
    intro.classList.add('ready')
    await new Promise(resolve=>setTimeout(resolve,Math.max(350,3100-performance.now())))
    intro.classList.add('out')
    document.getElementById('app').inert=false
    removeEventListener('resize',paint)
    setTimeout(()=>intro.remove(),850)
    delete window.finishIntro
  }
  addEventListener('error',e=>{
    if(e.target?.matches?.('script[type="module"]'))window.finishIntro?.(true)
  },true)
})()

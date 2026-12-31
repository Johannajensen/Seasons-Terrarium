const ICONS = {
  play: '<svg viewBox="0 0 24 24"><polygon points="6,4 20,12 6,20" fill="currentColor"/></svg>',
  hand: '<svg viewBox="0 0 24 24"><path d="M8 11V5.5a1.5 1.5 0 0 1 3 0V10m0-5.5a1.5 1.5 0 0 1 3 0V10m0-4a1.5 1.5 0 0 1 3 0v5m0-3a1.5 1.5 0 0 1 3 0v6c0 4-2.5 7-6.5 7H12c-2.5 0-4-1.4-5.2-3.2L3.5 13a1.7 1.7 0 0 1 2.6-2.1L8 13"/></svg>',
  wind: '<svg viewBox="0 0 24 24"><path d="M3 8h11a3 3 0 1 0-3-3M3 12h15a3 3 0 1 1-3 3M3 16h7a2.5 2.5 0 1 1-2.5 2.5"/></svg>',
  cloudy: '<svg viewBox="0 0 24 24"><path d="M6.5 18a4.5 4.5 0 1 1 .6-8.96A5.5 5.5 0 0 1 17.7 7.6 4.2 4.2 0 0 1 17 18Z"/></svg>',
  mist: '<svg viewBox="0 0 24 24"><path d="M3 9h18M3 14h18M5 19h14M7 5h10"/></svg>',
  reset: '<svg viewBox="0 0 24 24"><path d="M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7"/></svg>',
  soundOn: '<svg viewBox="0 0 24 24"><path d="M4 9v6h4l5 4V5L8 9H4ZM16 8a6 6 0 0 1 0 8M19 5a10 10 0 0 1 0 14"/></svg>',
  soundOff: '<svg viewBox="0 0 24 24"><path d="M4 9v6h4l5 4V5L8 9H4ZM17 9l5 6m0-6-5 6"/></svg>',
  fullscreen: '<svg viewBox="0 0 24 24"><path d="M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5"/></svg>',
  hide: '<svg viewBox="0 0 24 24"><path d="M2 12s3.5-6 10-6 10 6 10 6-3.5 6-10 6S2 12 2 12Z"/><circle cx="12" cy="12" r="2.6"/></svg>',
}

const paths = {
  drive:'M4 11 6 5h12l2 6M3 11h18v7H3Zm3 3h2m8 0h2M5 18v2m14-2v2',
  coast:'M2 17q2 2 5 0t5 0 5 0 5 0M4 13h9V3Zm12-7v7h5Z',
  faroe:'M2 18q3 2 6 0t6 0 6 0M3 16l4-10 4 4 3-6 5 12',
  valley:'M2 19 9 5l7 14Zm11-6 4-6 6 12h-4M6 11l3 1 2-2',
  spring:'M4 20 16 8M7 17C0 6 14 6 20 3c1 10-2 19-13 14Z',
  moon:'M20.8 14.2A9.2 9.2 0 0 1 9.8 3.1a9.2 9.2 0 1 0 11 11.1Z',
  clear:'M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5M17 12a5 5 0 1 1-10 0 5 5 0 0 1 10 0',
  autumn:'M12 22v-6M5 18l1-3-4-5 5 1-1-6 4 3 2-6 2 6 4-3-1 6 5-1-4 5 1 3-7-1Z',
  snow:'M12 2v20M9 4l3 3 3-3M9 20l3-3 3 3M3 7l18 10M3 17 21 7M4 11l3-2-1-4m12 14-1-4 3-2M4 13l3 2-1 4M18 5l-1 4 3 2',
  rain:'M6 15a4 4 0 1 1 1-8 5.5 5.5 0 0 1 10.5 1A3.5 3.5 0 0 1 18 15M9 15l-2 5m7-5-2 5m6-2-1 3',
  up:'M6 15l6-6 6 6', pause:'M9 6v12m6-12v12',
  view:'M3 8V4h5m8 0h5v4m0 8v4h-5M8 20H3v-4M16 12a4 4 0 1 1-8 0 4 4 0 0 1 8 0',
}
for (const [key,d] of Object.entries(paths)) ICONS[key] = '<svg viewBox="0 0 24 24"><path d="'+d+'"/></svg>'
const seasons = [
  ['spring','春','spring',18,'#cce5a4'], ['summer','夏','clear',28,'#f7d787'],
  ['autumn','秋','autumn',14,'#ffbb84'], ['winter','冬','snow',-2,'#b5def7'],
]
const weather = [
  ['clear','晴朗',0], ['wind','微风',-1], ['cloudy','多云',-2], ['rain','阵雨',-3], ['snow','降雪',-5],
]
const valleyViews = [['home','全景复位'],['cabin','林间木屋'],['cabin-close','木屋近景'],['stream','溪流木桥'],['lake','湖畔'],['boat','木舟与睡莲'],['shoal','观鱼'],['mountain','雪山云海'],['waterfall','瀑布'],['top','俯瞰']]
const TOOLS = [
  { id: 'hand', name: '观察', hint: '拖动旋转 · 滚轮缩放 · 点击湖面泛起涟漪' },
  { id: 'wind', name: '唤风', hint: '滑动鼠标引发阵风，树冠与水波泛起涟漪' },
  { id: 'cloudy', name: '造云', hint: '在天顶点击聚拢新云 · 可鼠标揪住云角拉扯形变' },
  { id: 'mist', name: '生雾', hint: '点击湖面或草甸，泛起轻柔低雾' },
]

function createWindAudio() {
  let ctx = null, master = null, filter = null, on = false, level = 0.1, lastApplied = -1
  function ensure() {
    if (ctx) return
    ctx = new (window.AudioContext || window.webkitAudioContext)()
    const len = ctx.sampleRate * 3
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate)
    const data = buffer.getChannelData(0)
    let last = 0
    for (let i = 0; i < len; i++) {
      const white = Math.random() * 2 - 1
      last = (last + 0.02 * white) / 1.02
      data[i] = last * 3.2
    }
    const src = ctx.createBufferSource()
    src.buffer = buffer; src.loop = true
    filter = ctx.createBiquadFilter()
    filter.type = 'bandpass'; filter.frequency.value = 380; filter.Q.value = 0.6
    master = ctx.createGain(); master.gain.value = 0
    const lfo = ctx.createOscillator(); lfo.frequency.value = 0.17
    const lfoGain = ctx.createGain(); lfoGain.gain.value = 140
    lfo.connect(lfoGain); lfoGain.connect(filter.frequency)
    src.connect(filter); filter.connect(master); master.connect(ctx.destination)
    src.start(); lfo.start()
  }
  return {
    toggle() {
      ensure(); on = !on; ctx.resume()
      master.gain.setTargetAtTime(on ? level : 0, ctx.currentTime, 0.4)
      return on
    },
    setLevel(v) {
      level = v
      if (ctx && on && Math.abs(v - lastApplied) > 0.015) {
        lastApplied = v
        master.gain.setTargetAtTime(level, ctx.currentTime, 0.35)
      }
    },
    dispose() { ctx?.close() },
  }
}

export function createHUD({ container, signal, settings, apply, climate, onTool, onReset, onTime, world, onWorld, views=valleyViews, driving=false }) {
  const coast=world==='coast', faroe=world==='faroe'
  const hudSeasons=faroe?[
    ['spring','春','spring',6,'#cce5a4'], ['summer','夏','clear',11,'#a9dca8'],
    ['autumn','秋','autumn',8,'#e6b67c'], ['winter','冬','snow',3,'#b5def7'],
  ]:seasons
  const hudWeather=faroe?[
    ['clear','晴朗',0], ['wind','疾风',-2], ['cloudy','低云',-1], ['rain','风雨',-2], ['snow','寒雪',-4],
  ]:weather
  const tools=faroe?[
    { id: 'hand', name: '观察', hint: '拖动旋转 · 滚轮缩放 · 点击海面激起大西洋涌浪' },
    { id: 'wind', name: '唤风', hint: '滑动鼠标掀起北大西洋疾风，瀑布与海浪随风偏斜翻涌' },
    { id: 'cloudy', name: '造云', hint: '在天顶点击聚拢低矮云层 · 可鼠标揪住云角拉扯形变' },
    { id: 'mist', name: '生雾', hint: '点击海面或草坡，泛起北大西洋低矮山雾' },
  ]:coast?TOOLS.map(t=>({...t,hint:t.hint.replace('湖面','海面').replace('树冠与水波泛起涟漪','海面泛起波纹').replace('草甸','岸边')})):TOOLS
  const style = document.createElement('style')
  style.textContent = `
.th-root,.th-restore{--ink:#fff8e9;--muted:#d2cebf;--accent:#cce5a4;--edge:clamp(16px,2.3vw,42px);font:14px "Segoe UI","Microsoft YaHei",sans-serif;color:var(--ink);position:absolute;z-index:20}
.th-root{inset:0;pointer-events:none;background:linear-gradient(#09110fa3,transparent 20%,transparent 73%,#070e0ccb)}
.th-root *{box-sizing:border-box}
.th-root [hidden],button.th-restore[hidden]{display:none!important}
.th-root svg,.th-restore svg{width:21px;height:21px;fill:none;stroke:currentColor;stroke-width:1.65;stroke-linecap:round;stroke-linejoin:round;flex:none}
.th-root button,button.th-restore{appearance:none;pointer-events:auto;cursor:pointer;display:flex;align-items:center;justify-content:center;gap:8px;background:transparent!important;color:var(--ink)!important;border:0!important;border-radius:14px!important;font:500 14px "Segoe UI","Microsoft YaHei",sans-serif!important;padding:0 14px;height:42px;min-width:42px;transition:background .2s,color .2s,transform .2s}
.th-root button:hover,button.th-restore:hover{background:#ffffff22!important}
.th-root button:active{transform:scale(.96)}
.th-root button[aria-pressed=true],.th-root .play{background:var(--accent)!important;color:#182319!important}
.th-root :focus-visible,.th-restore:focus-visible{outline:2px solid white;outline-offset:3px}
.th-root .glass,button.th-restore{pointer-events:auto;background:linear-gradient(125deg,#252920ed,#121714de)!important;border:1px solid #fff5cf30!important;box-shadow:inset 0 1px #ffffff0d,0 8px 30px #0003;border-radius:20px!important;padding:5px;display:flex;align-items:center;gap:3px}
.th-root .bar{position:absolute;left:var(--edge);right:var(--edge);display:flex;align-items:center;justify-content:space-between}
.th-root .top,button.th-restore{top:max(22px,env(safe-area-inset-top))}
button.th-restore{right:var(--edge);opacity:.65}
.th-root .bottom{bottom:max(26px,env(safe-area-inset-bottom))}
.th-root .center{position:absolute;left:50%;transform:translateX(-50%)}
.th-root .brand{display:flex;align-items:center;gap:9px;font:normal 23px Georgia,serif;letter-spacing:.025em;text-shadow:0 2px 8px #000}
.th-root .brand img{width:54px;height:54px}
.th-root .brand small{display:block;font:500 11px "Microsoft YaHei",sans-serif;letter-spacing:.46em;color:var(--accent);margin-top:3px}
.th-root .actions button{padding:0}
.th-root .seasons button{padding:0 18px;border-radius:24px!important}
.th-root .seasons{border-radius:32px!important}
.th-root .dock{padding:7px;gap:5px;border-radius:23px!important}
.th-root .dock button{flex-direction:column;gap:4px;height:62px;width:68px;font-size:12px!important;letter-spacing:.08em}
.th-root .dock svg{width:23px;height:23px}
.th-root .dock button:nth-child(5){margin-left:10px}
.th-root .dock button:nth-child(5):before{content:"";height:32px;width:1px;background:#fff3;position:absolute;margin-right:83px}
.th-root .clock,.th-root .forecast{padding:10px 15px;gap:14px;height:74px}
.th-root .play{border-radius:50%!important;padding:0}
.th-root .readout{display:flex;align-items:center;justify-content:space-between;gap:14px}
.th-root b{font:500 23px/1.1 "Segoe UI";font-variant-numeric:tabular-nums;letter-spacing:.01em}
.th-root .minor{color:var(--muted);font-size:12px}
.th-root input[type=range]{display:block;appearance:none;width:148px;height:20px;margin:2px 0 -4px;border:none;padding:0;background:linear-gradient(to right,var(--accent) var(--progress),#ffffff36 var(--progress)) center/100% 4px no-repeat;cursor:pointer;accent-color:var(--accent)}
.th-root input::-webkit-slider-thumb{appearance:none;width:12px;height:12px;border-radius:50%;background:var(--accent);box-shadow:0 0 0 4px #0003}
.th-root .forecast{padding:5px}
.th-root .forecast button{height:62px;gap:15px}
.th-root .forecast svg:first-child{width:32px;height:32px;color:var(--accent)}
.th-root .forecast span{display:grid;gap:3px;text-align:left}
.th-root .popup{position:absolute;bottom:calc(100% + 15px);right:0;display:grid;grid-template-columns:1fr;padding:8px;min-width:175px;max-height:55vh;overflow:auto}
.th-root .popup button{justify-content:flex-start;gap:14px}
.th-root .views{left:50%;transform:translateX(-10%);right:auto}
.th-root .hint{position:absolute;bottom:calc(100% + 16px);left:50%;transform:translateX(-50%);width:max-content;max-width:90vw;padding:9px 16px;background:#101712e8;border-radius:16px;color:#fff;font-size:13px;text-align:center}
@media(max-width:940px){
.th-root .clock,.th-root .forecast{height:62px;padding:6px;gap:6px}
.th-root input[type=range]{width:102px}
.th-root .forecast button{height:48px;gap:8px;padding:0 7px}
.th-root .dock button{width:52px;height:54px;padding:0}
.th-root .dock button:nth-child(5):before{margin-right:67px}
.th-root .seasons button{padding:0 12px}
}
@media(max-width:740px){
.th-root .top{align-items:flex-start;top:max(14px,env(safe-area-inset-top))}
.th-root .seasons{top:59px}
.th-root .brand{font-size:17px;gap:7px}
.th-root .brand small{font-size:8px}
.th-root .brand img{width:36px;height:40px}
.th-root .actions{padding:2px}
.th-root .actions button{height:38px;min-width:38px}
.th-root .bottom{bottom:max(14px,env(safe-area-inset-bottom));padding-bottom:78px}
.th-root .dock{bottom:0;width:min(100%,390px);justify-content:space-around}
.th-root .views{bottom:78px;left:auto;right:0;transform:none}
.th-root .hint,.th-root .popup{bottom:calc(100% + 8px)}
.th-root .clock{padding-right:10px}
.th-root .forecast svg:first-child{width:23px;height:23px}
.th-root b{font-size:19px}
}
@media(max-width:375px){
.th-root .forecast svg:first-child,.th-root .readout .minor{display:none}
.th-root input[type=range]{width:82px}
.th-root .seasons button{padding:0 9px}
}
@media(max-height:500px){
.th-root .brand,.th-root .minor{display:none}
.th-root .top{top:6px;justify-content:flex-end}
.th-root .seasons{top:0;left:0;transform:none}
.th-root .bottom{bottom:6px;padding:0}
.th-root .dock{width:auto;bottom:auto;gap:1px;padding:3px}
.th-root .dock button{width:42px;height:48px;font-size:11px!important}
.th-root .dock button:nth-child(5){margin:0}
.th-root .dock button:nth-child(5):before,.th-root .forecast svg:first-child{display:none}
.th-root .clock,.th-root .forecast{height:54px;padding:3px}
.th-root input[type=range]{width:68px}
.th-root .popup{grid-template-columns:repeat(2,1fr)}
.th-root .popup button{white-space:nowrap}
}
@media(prefers-reduced-motion:reduce){.th-root button{transition:none}}
.th-root .brand div,.th-root .hint{color:var(--ink)!important}
.th-root .forecast span.minor{display:block}
@media(max-width:740px) and (min-height:501px){
.th-root .popup:not(.views){display:flex;left:0;justify-content:space-around;padding:5px}
.th-root .popup:not(.views) button{flex-direction:column;gap:3px;height:56px;flex:1;padding:0;font-size:12px!important}
.th-root .popup.views{bottom:calc(100% + 8px)}
}
@media(max-height:500px) and (min-width:741px){
.th-root .seasons button{padding:0 10px}
}
.th-root .worlds{width:max-content;white-space:nowrap;position:absolute;left:var(--edge);top:88px;padding:3px;border-radius:24px!important}
.th-root .worlds button{height:34px;padding:0 12px;font-size:13px!important;border-radius:20px!important;gap:6px}
.th-root .worlds svg{width:18px}
@media(max-width:740px){.th-root .worlds{top:134px;left:50%;transform:translateX(-50%)}}
@media(max-width:360px){.th-root .worlds button{padding:0 8px}}
@media(max-height:560px){.th-root .worlds{top:70px;left:var(--edge);transform:none}}
  `
  const root = document.createElement('div')
  root.className = 'th-root'
  const audio = createWindAudio()
  const iconButton = (id,label) => `<button class="${id}" title="${label}" aria-label="${label}">${ICONS[id]}</button>`
  root.innerHTML = `
    <div class="top bar">
      <div class="brand" aria-label="Bottled Skies · 一罐天空">
        <img src="/bottled-skies.svg" alt="">
        <div>Bottled Skies<small>一罐天空</small></div>
      </div>
      <div class="seasons center glass" role="group" aria-label="季节">
        ${hudSeasons.map(([id,name,icon],i)=>`<button data-season="${id}" title="${name}季 · ${'QWER'[i]}">${ICONS[icon]}${name}</button>`).join('')}
      </div>
      <div class="actions glass">${iconButton('soundOff','环境音')}${iconButton('fullscreen','全屏')}${iconButton('hide','隐藏界面 · H')}</div>
    </div>
    <div class="glass worlds" role="group" aria-label="切换世界" ${onWorld?'':'hidden'}>
      <button data-world="valley">${ICONS.valley}山湖</button>
      <button data-world="coast">${ICONS.coast}马德拉岛</button>
      <button data-world="faroe">${ICONS.faroe}法罗群岛</button>
    </div>
    <div class="bottom bar">
      <div class="clock glass">
        ${iconButton('play','播放时间')}
        <div><div class="readout"><b></b><span class="minor"></span></div>
        <input type="range" aria-label="昼夜时间" min="0" max="1439" step="1"></div>
      </div>
      <div class="dock center glass" role="group" aria-label="互动工具">
        ${tools.map(t=>`<button data-tool="${t.id}" title="${t.hint}">${ICONS[t.id]}${t.name}</button>`).join('')}
        <button class="view" aria-expanded="false">${ICONS.view}视角</button>
      </div>
      <div class="forecast glass"><button aria-expanded="false" title="切换天气 · T"></button></div>
      <div class="popup glass" hidden>${hudWeather.map(([id,name])=>`<button data-weather="${id}">${ICONS[id]}${name}</button>`).join('')}</div>
      <div class="views popup glass" hidden>${views.map(([id,name])=>`<button data-view="${id}">${ICONS[id==='home'?'reset':'view']}${name}</button>`).join('')}</div>
      <div class="hint" role="status" hidden></div>
    </div>`
  const restore = document.createElement('button')
  restore.className = 'th-restore'
  restore.title = '显示界面 · H'
  restore.innerHTML = ICONS.hide
  restore.hidden = true
  container.append(style,root,restore)
  const get = q => root.querySelector(q)
  const forecast = get('.forecast button'), play = get('.play'), slider = get('input')
  const hint = get('.hint'), sound = get('.soundOff')
  function setDrive(){}
  const menus = [[forecast,get('.popup')],[get('.view'),get('.views')]]
  let timer, autoTime = false
  function menu(active) {
    hint.hidden = true
    for (const [button,panel] of menus) {
      panel.hidden = button !== active
      button.setAttribute('aria-expanded',String(!panel.hidden))
    }
  }
  for (const [button,panel] of menus) button.onclick = () => menu(panel.hidden ? button : null)
  document.addEventListener('pointerdown', e => {
    if (!menus.some(([button,panel])=>button.contains(e.target)||panel.contains(e.target))) menu()
  },{signal,capture:true})
  function toggleUI() {
    menu()
    root.hidden = !root.hidden
    restore.hidden = !root.hidden
  }
  get('.hide').onclick = restore.onclick = toggleUI
  sound.setAttribute('aria-pressed','false')
  sound.onclick = () => {
    const on = audio.toggle()
    sound.innerHTML = on ? ICONS.soundOn : ICONS.soundOff
    sound.setAttribute('aria-pressed',String(on))
  }
  const fs = get('.fullscreen')
  fs.hidden = !document.fullscreenEnabled
  fs.onclick = () => document.fullscreenElement ? document.exitFullscreen() : container.parentElement.requestFullscreen()
  function mark(key,value) {
    for (const b of root.querySelectorAll('[data-'+key+']')) b.setAttribute('aria-pressed',String(b.dataset[key]===value))
  }
  function skyIcon(){
    return settings.weather==='clear' && (settings.time<5.7 || settings.time>=18.5) ? 'moon' : settings.weather
  }
  function refresh() {
    const [,season,,temp,color] = hudSeasons.find(([id])=>id===settings.season)
    const [id,name,offset] = hudWeather.find(([id])=>id===settings.weather)
    root.style.setProperty('--accent',color)
    forecast.dataset.icon=skyIcon()
    forecast.innerHTML = `${ICONS[forecast.dataset.icon]}<span><b>${temp+offset}°C</b><span class="minor">${season}季 · ${name}</span></span>${ICONS.up}`
    mark('season',settings.season)
    mark('weather',settings.weather)
    apply(settings)
    menu()
  }
  function selectTool(id,show=true) {
    mark('tool',id)
    onTool(id)
    if (!show) return
    hint.textContent = tools.find(t=>t.id===id).hint
    hint.hidden = false
    clearTimeout(timer)
    timer = setTimeout(()=>hint.hidden=true,3200)
  }
  root.addEventListener('click',e=>{
    const data = e.target.closest('button')?.dataset
    if (!data) return
    if(data.world&&data.world!==world)return onWorld?.(data.world)
    if (data.tool) selectTool(data.tool)
    if (data.view) {
      setDrive(data.view==='drive')
      onReset(data.view==='home'?null:data.view)
      menu()
      get('.view').focus()
    }
    if (data.season || data.weather) {
      if (data.season) settings.season = data.season
      if (data.weather) settings.weather = data.weather
      refresh()
      if (data.weather) forecast.focus()
    }
  })
  function setPlaying(on) {
    autoTime = on
    play.innerHTML = on ? ICONS.pause : ICONS.play
    play.title = on ? '暂停时间' : '播放时间'
    play.setAttribute('aria-label',play.title)
  }
  play.onclick = () => setPlaying(!autoTime)
  function timeUI() {
    const icon=skyIcon()
    if(forecast.dataset.icon!==icon && forecast.firstElementChild){
      forecast.firstElementChild.outerHTML=ICONS[icon]
      forecast.dataset.icon=icon
    }
    const minutes = Math.floor(settings.time*60+.00001)%1440
    const label = [Math.floor(minutes/60),minutes%60].map(n=>String(n).padStart(2,'0')).join(':')
    slider.value = minutes
    slider.style.setProperty('--progress',minutes*100/1439+'%')
    slider.setAttribute('aria-valuetext',label)
    get('.clock b').textContent = label
    get('.clock .minor').textContent = minutes<285?'深夜':minutes<345?'黎明':minutes<410?'日出':minutes<540?'清晨':minutes<690?'上午':minutes<810?'正午':minutes<1020?'午后':minutes<1125?'日落':minutes<1170?'暮色':'夜晚'
  }
  slider.oninput = () => {
    setPlaying(false)
    settings.time = Number(slider.value)/60
    onTime(settings.time)
    timeUI()
  }
  window.addEventListener('keydown',e=>{
    if (e.ctrlKey||e.altKey||e.metaKey||e.repeat||e.target.isContentEditable) return
    const key = e.key.toLowerCase()
    if (key==='h') toggleUI()
    if (key==='escape') menu()
    const index = 'qwer'.split('').indexOf(key)
    if (index>=0) { settings.season = seasons[index][0]; refresh() }
    if (key==='t') {
      settings.weather = weather[(weather.findIndex(([id])=>id===settings.weather)+1)%weather.length][0]
      refresh()
    }
  },{signal})
  refresh()
  timeUI()
  mark('world',world)
  selectTool('hand',false)
  return {
    setDrive,
    update(dt) {
      if (autoTime) {
        settings.time = (settings.time + dt*.25) % 24
        onTime(settings.time)
        timeUI()
      }
      const base = { clear: 0.05, wind: 0.5, cloudy: 0.14, rain: 0.38, snow: 0.2 }[settings.weather] ?? 0.1
      audio.setLevel(base + climate.gust * 0.2)
    },
    dispose() { clearTimeout(timer); audio.dispose(); style.remove(); root.remove(); restore.remove() },
  }
}

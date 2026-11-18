// 作品 HUD：贴合设计稿图一的暗色磨砂玻璃胶囊风界面
// 左下时间日照胶囊，中间浮动工具栏，右下天气温标与四季表盘，右上极简控制图标。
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

const SEASONS = [
  { id: 'spring', name: 'Spring', zh: '春', temp: 18, color: '#88B058' },
  { id: 'summer', name: 'Summer', zh: '夏', temp: 28, color: '#4E8838' },
  { id: 'autumn', name: 'Autumn', zh: '秋', temp: 14, color: '#CC8530' },
  { id: 'winter', name: 'Winter', zh: '冬', temp: -2, color: '#8AA5B8' },
]
const WEATHERS = [
  { id: 'clear', name: 'sunny', desc: '晴朗 ☀️', dt: 0, icon: '☀️' },
  { id: 'wind', name: 'breezy', desc: '微风 💨', dt: -1, icon: '💨' },
  { id: 'cloudy', name: 'cloudy', desc: '多云 ⛅', dt: -2, icon: '⛅' },
  { id: 'rain', name: 'rainy', desc: '阵雨 🌧️', dt: -3, icon: '🌧️' },
  { id: 'snow', name: 'snowy', desc: '降雪 ❄️', dt: -5, icon: '❄️' },
]
const TOOLS = [
  { id: 'hand', name: '观察', hint: '拖动旋转视角 · 滚轮缩放 · 揪住云角拖拽飞舞 · 点击水面生波纹' },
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

export function createHUD({ container, signal, settings, apply, climate, onTool, onReset, onTime }) {
  const style = document.createElement('style')
  style.textContent = `
    .th-root { position:absolute; inset:0; pointer-events:none; font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,Inter,sans-serif; color:#EEE9DD; z-index:20; }
    .th-root * { box-sizing:border-box; }
    .th-brand { position:absolute; top:22px; left:26px; }
    .th-brand .name { font-family:-apple-system,BlinkMacSystemFont,"PingFang SC","Hiragino Sans GB","Microsoft YaHei","Noto Serif SC",serif; font-size:22px; font-weight:500; letter-spacing:.12em; color:rgba(245,242,235,.94); text-shadow:0 1px 8px rgba(0,0,0,.7); }
    .th-tools { position:absolute; top:18px; right:22px; display:flex; gap:6px; }
    .th-tool-btn { pointer-events:auto; width:32px; height:32px; border-radius:50%; border:1px solid rgba(255,255,255,.08) !important;
      background:rgba(20,20,18,.45) !important; backdrop-filter:blur(10px); color:rgba(240,236,228,.7) !important; cursor:pointer;
      display:flex; align-items:center; justify-content:center; transition:background .18s,color .18s,transform .18s; padding:0; }
    .th-tool-btn:hover { background:rgba(60,56,48,.65) !important; color:#FFF8EA !important; }
    .th-tool-btn svg { width:16px; height:16px; fill:none; stroke:currentColor; stroke-width:1.5; stroke-linecap:round; stroke-linejoin:round; }

    /* 左下：时间日照胶囊 */
    .th-time-pill { position:absolute; left:22px; bottom:22px; height:42px; border-radius:22px;
      background:rgba(22,21,19,.68); backdrop-filter:blur(18px); -webkit-backdrop-filter:blur(18px);
      border:1px solid rgba(255,255,255,.1); box-shadow:0 6px 20px rgba(0,0,0,.28);
      display:flex; align-items:center; padding:0 12px 0 10px; gap:8px; pointer-events:auto; user-select:none; }
    .th-play-btn { width:22px; height:22px; border:none; background:transparent; color:rgba(240,236,228,.7);
      cursor:pointer; display:flex; align-items:center; justify-content:center; padding:0; }
    .th-play-btn svg { width:10px; height:10px; }
    .th-time-val { font-size:15px; font-weight:400; font-variant-numeric:tabular-nums; letter-spacing:.02em; color:#EDE7DA; margin-right:4px; }
    .th-sun-slider { width:74px; height:32px; cursor:ew-resize; touch-action:none; }

    /* 中间：工具栏浮动胶囊 */
    .th-dock-wrap { position:absolute; left:50%; bottom:22px; transform:translateX(-50%); display:flex; flex-direction:column; align-items:center; gap:8px; }
    .th-hint { height:12px; font-size:10px; letter-spacing:.06em; color:rgba(240,236,228,.58); text-shadow:0 1px 4px #000; white-space:nowrap; }
    .th-dock { display:flex; align-items:center; gap:4px; padding:4px 6px; border-radius:24px;
      background:rgba(22,21,19,.68); backdrop-filter:blur(18px); -webkit-backdrop-filter:blur(18px);
      border:1px solid rgba(255,255,255,.1); box-shadow:0 6px 20px rgba(0,0,0,.28); pointer-events:auto; }
    .th-dock-btn { width:34px; height:34px; border-radius:17px; border:none !important;
      background:transparent !important; color:rgba(240,236,228,.72) !important; cursor:pointer;
      display:flex; align-items:center; justify-content:center; transition:all .18s; padding:0; }
    .th-dock-btn:hover { color:#FFF8EA !important; background:rgba(255,255,255,.08) !important; }
    .th-dock-btn.active { background:rgba(155,118,52,.48) !important; color:#F9DC9F !important; box-shadow:inset 0 0 10px rgba(245,205,125,.2); }
    .th-dock-btn svg { width:17px; height:17px; fill:none; stroke:currentColor; stroke-width:1.5; stroke-linecap:round; stroke-linejoin:round; }

    /* 右下：天气温度与四季卡片 */
    .th-climate-card { position:absolute; right:22px; bottom:22px; width:72px; border-radius:20px;
      background:rgba(22,21,19,.68); backdrop-filter:blur(18px); -webkit-backdrop-filter:blur(18px);
      border:1px solid rgba(255,255,255,.1); box-shadow:0 6px 20px rgba(0,0,0,.28);
      display:flex; flex-direction:column; align-items:center; padding:10px 6px 8px; pointer-events:auto; user-select:none; }
    .th-temp-val { font-size:15px; font-weight:400; line-height:1; color:#EDE7DA; }
    .th-weather-label { font-size:10px; color:rgba(240,236,228,.82); margin-top:4px; letter-spacing:.03em;
      cursor:pointer; padding:2px 6px; border-radius:6px; background:rgba(255,255,255,.07); transition:all .2s;
      display:inline-flex; align-items:center; gap:2px; }
    .th-weather-label:hover { background:rgba(255,255,255,.18); color:#FFF; transform:scale(1.05); }
    .th-dial-svg { width:52px; height:52px; margin-top:8px; cursor:pointer; }
    .th-restore { position:absolute; top:18px; right:18px; opacity:.4; z-index:30; }
    .th-restore:hover { opacity:1; }

    @media (max-width:760px) {
      .th-time-pill { left:12px; bottom:14px; transform:scale(.85); transform-origin:left bottom; }
      .th-climate-card { right:12px; bottom:14px; transform:scale(.85); transform-origin:right bottom; }
      .th-dock-wrap { bottom:14px; transform:translateX(-50%) scale(.9); }
      .th-hint { display:none; }
    }
  `
  const root = document.createElement('div')
  root.className = 'th-root'
  container.append(style, root)
  const audio = createWindAudio()

  function setIcon(b, icon, size = 16) {
    b.innerHTML = ICONS[icon] || ''
    const svg = b.querySelector('svg')
    if (svg) svg.style.cssText = `width:${size}px;height:${size}px;stroke:currentColor;stroke-width:1.5;stroke-linecap:round;stroke-linejoin:round;`
  }

  // 1. 顶部品牌字
  const brand = document.createElement('div')
  brand.className = 'th-brand'
  brand.innerHTML = '<div class="name">生态缸</div>'
  root.append(brand)

  // 2. 右上极简操作按钮
  const tools = document.createElement('div')
  tools.className = 'th-tools'
  const soundBtn = document.createElement('button')
  soundBtn.className = 'th-tool-btn'
  soundBtn.title = '环境音效'
  setIcon(soundBtn, 'soundOff', 15)
  soundBtn.addEventListener('click', () => {
    const on = audio.toggle()
    setIcon(soundBtn, on ? 'soundOn' : 'soundOff', 15)
  })
  const fsBtn = document.createElement('button')
  fsBtn.className = 'th-tool-btn'
  fsBtn.title = '全屏'
  setIcon(fsBtn, 'fullscreen', 15)
  fsBtn.addEventListener('click', () => {
    if (document.fullscreenElement) document.exitFullscreen()
    else container.parentElement?.requestFullscreen?.()
  })
  const hideBtn = document.createElement('button')
  hideBtn.className = 'th-tool-btn'
  hideBtn.title = '隐藏 HUD'
  setIcon(hideBtn, 'hide', 15)
  hideBtn.addEventListener('click', () => {
    root.style.display = 'none'; restore.style.display = ''
  })
  tools.append(soundBtn, fsBtn, hideBtn)
  root.append(tools)

  const restore = document.createElement('button')
  restore.className = 'th-tool-btn th-restore'
  setIcon(restore, 'hide', 15)
  restore.title = '恢复 HUD'
  restore.style.display = 'none'
  restore.addEventListener('click', () => {
    root.style.display = ''; restore.style.display = 'none'
  })
  container.append(restore)

  // 3. 左下时间胶囊
  const timePill = document.createElement('div')
  timePill.className = 'th-time-pill'
  const playBtn = document.createElement('button')
  playBtn.className = 'th-play-btn'
  playBtn.title = '时间流逝'
  playBtn.innerHTML = ICONS.play
  let autoTime = false
  playBtn.addEventListener('click', () => {
    autoTime = !autoTime
    playBtn.style.color = autoTime ? '#F7D48C' : 'rgba(240,236,228,.7)'
  })
  const timeVal = document.createElement('span')
  timeVal.className = 'th-time-val'
  timeVal.textContent = '15:14'

  const NS = 'http://www.w3.org/2000/svg'
  const sunSlider = document.createElementNS(NS, 'svg')
  sunSlider.setAttribute('viewBox', '0 0 74 32')
  sunSlider.classList.add('th-sun-slider')
  sunSlider.innerHTML = `
    <path d="M6 24 Q37 4 68 24" fill="none" stroke="rgba(240,236,228,.24)" stroke-width="1.2" stroke-dasharray="2 2"/>
    <g class="sun-knob"><circle r="4" fill="#F7D48C"/><circle r="7" fill="rgba(247,212,140,.2)"/></g>
  `
  timePill.append(playBtn, timeVal, sunSlider)
  root.append(timePill)

  const sunKnob = sunSlider.querySelector('.sun-knob')
  function updateTimeUI() {
    const t = THREE_CLAMP((settings.time - 6) / 14)
    const x = 6 + t * 62, y = 24 - 40 * t * (1 - t)
    sunKnob.setAttribute('transform', `translate(${x} ${y})`)
    const total = Math.round(settings.time * 60)
    timeVal.textContent = `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`
  }
  function setTimeFromEvent(e) {
    const rect = sunSlider.getBoundingClientRect()
    const x = (e.clientX - rect.left) / rect.width * 74
    settings.time = 6 + THREE_CLAMP((x - 6) / 62) * 14
    onTime(settings.time)
    updateTimeUI()
  }
  let timeDragging = false
  sunSlider.addEventListener('pointerdown', (e) => {
    timeDragging = true; sunSlider.setPointerCapture(e.pointerId); setTimeFromEvent(e); e.preventDefault()
  })
  sunSlider.addEventListener('pointermove', (e) => { if (timeDragging) setTimeFromEvent(e) })
  sunSlider.addEventListener('pointerup', () => { timeDragging = false })

  // 4. 中间工具栏浮动胶囊
  const dockWrap = document.createElement('div')
  dockWrap.className = 'th-dock-wrap'
  const hint = document.createElement('div')
  hint.className = 'th-hint'
  const dock = document.createElement('div')
  dock.className = 'th-dock'
  dockWrap.append(hint, dock)
  root.append(dockWrap)

  const dockButtons = []
  function selectTool(id) {
    for (const b of dockButtons) b.classList.toggle('active', b.dataset.tool === id)
    const item = TOOLS.find((t) => t.id === id)
    hint.textContent = item?.hint || ''
    onTool(id)
  }
  for (const item of TOOLS) {
    const b = document.createElement('button')
    b.className = 'th-dock-btn'
    b.dataset.tool = item.id
    b.title = item.name
    setIcon(b, item.id, 17)
    b.addEventListener('click', () => selectTool(item.id))
    dockButtons.push(b)
    dock.append(b)
  }
  const resetBtn = document.createElement('button')
  resetBtn.className = 'th-dock-btn'
  resetBtn.title = '重置视角'
  setIcon(resetBtn, 'reset', 16)
  resetBtn.addEventListener('click', onReset)
  dock.append(resetBtn)

  // 5. 右下：天气、温度与四季转盘
  const climateCard = document.createElement('div')
  climateCard.className = 'th-climate-card'
  const tempVal = document.createElement('div')
  tempVal.className = 'th-temp-val'
  tempVal.textContent = '18°'
  const weatherLabel = document.createElement('div')
  weatherLabel.className = 'th-weather-label'
  weatherLabel.textContent = 'sunny'

  const dialSvg = document.createElementNS(NS, 'svg')
  dialSvg.setAttribute('viewBox', '0 0 52 52')
  dialSvg.classList.add('th-dial-svg')
  dialSvg.setAttribute('title', '点击切换四季')
  dialSvg.innerHTML = `
    <circle cx="26" cy="26" r="23" fill="none" stroke="rgba(255,255,255,.12)" stroke-width="2.5"/>
    <circle class="th-dial-track" cx="26" cy="26" r="23" fill="none" stroke="#F4C779" stroke-width="2.8" stroke-dasharray="36 108" stroke-linecap="round"/>
    <circle class="th-dial-dot" cx="26" cy="3" r="3.2" fill="#FFE29E"/>
    <text class="th-dial-name" x="26" y="30" text-anchor="middle" fill="#EDE7DA" font-size="10" font-weight="500">Spring</text>
  `
  climateCard.append(tempVal, weatherLabel, dialSvg)
  root.append(climateCard)

  const dialTrack = dialSvg.querySelector('.th-dial-track')
  const dialDot = dialSvg.querySelector('.th-dial-dot')
  const dialName = dialSvg.querySelector('.th-dial-name')

  function cycleSeason() {
    const curIdx = SEASONS.findIndex((s) => s.id === settings.season)
    const nextIdx = (curIdx + 1) % SEASONS.length
    settings.season = SEASONS[nextIdx].id
    refresh()
  }
  dialSvg.addEventListener('click', cycleSeason)

  weatherLabel.style.cursor = 'pointer'
  weatherLabel.title = '点击切换天气'
  weatherLabel.addEventListener('click', () => {
    const curIdx = WEATHERS.findIndex((w) => w.id === settings.weather)
    const nextIdx = (curIdx + 1) % WEATHERS.length
    settings.weather = WEATHERS[nextIdx].id
    refresh()
  })

  function refresh() {
    apply(settings)
    updateTimeUI()
    const s = SEASONS.find((v) => v.id === settings.season)
    const w = WEATHERS.find((v) => v.id === settings.weather)
    tempVal.textContent = `${s.temp + w.dt}°`
    weatherLabel.textContent = `${w.icon} ${w.name}`
    weatherLabel.title = `当前天气：${w.desc}（点击切换）`
    dialName.textContent = s.name

    const sIdx = SEASONS.findIndex((v) => v.id === settings.season)
    const rot = sIdx * 90
    dialTrack.setAttribute('transform', `rotate(${rot} 26 26)`)
    dialDot.setAttribute('transform', `rotate(${rot} 26 26)`)
  }

  refresh()
  selectTool('hand')

  const onKey = (e) => {
    const si = ['q', 'w', 'e', 'r'].indexOf(e.key.toLowerCase())
    if (si >= 0) { settings.season = SEASONS[si].id; refresh() }
    if (e.key.toLowerCase() === 't') {
      const curIdx = WEATHERS.findIndex((w) => w.id === settings.weather)
      settings.weather = WEATHERS[(curIdx + 1) % WEATHERS.length].id
      refresh()
    }
    if (e.key.toLowerCase() === 'h') root.style.display = root.style.display === 'none' ? '' : 'none'
  }
  window.addEventListener('keydown', onKey, { signal })

  return {
    update() {
      if (autoTime) {
        settings.time = 6 + ((settings.time - 6 + 0.008) % 14)
        onTime(settings.time)
        updateTimeUI()
      }
      const base = { clear: 0.05, wind: 0.5, cloudy: 0.14, rain: 0.38, snow: 0.2 }[settings.weather] ?? 0.1
      audio.setLevel(base + climate.gust * 0.2)
    },
    dispose() { audio.dispose(); style.remove(); root.remove(); restore.remove() },
  }
}

function THREE_CLAMP(v, min = 0, max = 1) { return Math.max(min, Math.min(max, v)) }
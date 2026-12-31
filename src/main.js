import { startViewer } from './viewer.js'
import { createProject } from './project.js'

async function main() {
  const container = document.getElementById('app')
  const mode = document.querySelector('meta[name="edit3d-mode"]')?.content ?? 'edit'
  if (mode==='run') {
    const stop=startViewer(container)
    if(import.meta.hot)import.meta.hot.dispose(stop)
  } else {
    const { mountProjectEditor,createHttpPersistence }=await import('@edit3d/sdk/editor')
    const host=await mountProjectEditor({
      container,project:await createProject(),persistence:createHttpPersistence(),mode,
    })
    await host.currentEditor.play()
  }
  if (window.finishIntro) await window.finishIntro()
  else {
    container.inert=false
    document.getElementById('sky-intro')?.remove()
  }
}
main().catch((error) => {
  document.getElementById('app').textContent = `场景启动失败：${error.message}`
  window.finishIntro?.(true)
  console.error(error)
})

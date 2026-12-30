import { mountProjectEditor, createHttpPersistence } from '@edit3d/sdk/editor'
import { createProject } from './project.js'

async function main() {
  const container = document.getElementById('app')
  const mode = document.querySelector('meta[name="edit3d-mode"]')?.content ?? 'edit'
  // Run 模式始终使用当前代码默认值。此项目没有需要恢复的编辑记录，
  // 不请求旧页面的代码基线，避免热更新或服务重启后产生 409 CODE_CHANGED。
  // 编辑模式仍保留 HTTP 持久化能力。
  const persistence = mode === 'run' ? undefined : createHttpPersistence()
  const host = await mountProjectEditor({
    container, project: await createProject(), persistence, mode,
  })
  await host.currentEditor.play()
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

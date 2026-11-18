import { createScene } from './scene.js'

export function createProject() {
  return {
    id: 'seasons-terrarium',
    name: '四季生态箱',
    defaultSceneId: 'main',
    scenes: [{ id: 'main', name: '生态箱', createScene }],
  }
}

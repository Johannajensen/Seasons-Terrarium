import { createScene } from './scene.js'

export function createProject() {
  return {
    id: 'bottled-skies',
    name: 'Bottled Skies · 一罐天空',
    defaultSceneId: 'main',
    scenes: [{ id: 'main', name: 'Bottled Skies · 一罐天空', createScene }],
  }
}

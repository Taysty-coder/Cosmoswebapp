import { PerspectiveCamera, Vector3 } from 'three'
import { afterEach, describe, expect, it } from 'vitest'
import { sceneView } from './earthRig'
import { applyViewOffset } from './viewOffset'

/** Dünya merkezinin ekrandaki konumu (genişlik ve yüksekliğin oranı). */
function earthOnScreen(width: number, height: number) {
  const camera = new PerspectiveCamera(45, width / height, 0.1, 100)
  camera.position.set(0, 0, 4.2)
  camera.lookAt(0, 0, 0)
  camera.updateMatrixWorld()
  applyViewOffset(camera, { width, height })
  const point = new Vector3(0, 0, 0).project(camera)
  return { x: (point.x + 1) / 2, y: (1 - point.y) / 2 }
}

describe('applyViewOffset', () => {
  afterEach(() => Object.assign(sceneView, { lift: 0, centerX: 0.5, scale: 1 }))

  it('geniş ekranda Dünya merkezini centerX oranına taşır', () => {
    Object.assign(sceneView, { centerX: 0.62, scale: 1 })
    const { x, y } = earthOnScreen(1366, 768)
    expect(x).toBeCloseTo(0.62, 5)
    expect(y).toBeCloseTo(0.5, 5)
  })

  it('küçültmede de merkez centerX oranında kalır', () => {
    Object.assign(sceneView, { centerX: 0.7, scale: 1.8 })
    expect(earthOnScreen(1366, 768).x).toBeCloseTo(0.7, 5)
  })

  it('mobilde centerX ve scale yok sayılır', () => {
    Object.assign(sceneView, { centerX: 0.8, scale: 2 })
    expect(earthOnScreen(390, 844).x).toBeCloseTo(0.5, 5)
  })
})

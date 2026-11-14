import type { PerspectiveCamera } from 'three'
import { CAMERA, EARTH_RADIUS, EARTH_SCREEN_X, SPLIT_LAYOUT_MIN_WIDTH } from './constants'
import { sceneView } from './earthRig'

/** Mobilde Dünya'nın ekran genişliğine oranı ve yukarı kayma miktarı (yüksekliğin oranı). */
const MOBILE_EARTH_WIDTH = 0.82
const MOBILE_EARTH_LIFT = 0.13

interface ViewSize {
  width: number
  height: number
}

/**
 * Görüntüyü kaydırarak Dünya'yı geniş ekranda solda, mobilde üstte tutar.
 * `sceneView.lift` analiz paneli açıkken eklenen dikey kaymadır.
 */
export function applyViewOffset(camera: PerspectiveCamera, { width, height }: ViewSize): void {
  if (width >= SPLIT_LAYOUT_MIN_WIDTH) {
    camera.setViewOffset(width, height, (0.5 - EARTH_SCREEN_X) * width, sceneView.lift * height, width, height)
  } else {
    // Mobil: Dünya ortada ve üstte durur, alt kısım panellere kalır.
    camera.setViewOffset(width, height, 0, (MOBILE_EARTH_LIFT + sceneView.lift) * height, width, height)
  }
}

/** Genel görünümde kameranın Dünya merkezine uzaklığı. Dikey ekranda Dünya genişliğe sığar. */
export function overviewDistance({ width, height }: ViewSize): number {
  if (width >= SPLIT_LAYOUT_MIN_WIDTH) return CAMERA.distance
  const fit = (EARTH_RADIUS * 2) / (2 * Math.tan((CAMERA.fov * Math.PI) / 360))
  return Math.min(CAMERA.maxDistance, Math.max(CAMERA.distance, (fit * height) / (MOBILE_EARTH_WIDTH * width)))
}

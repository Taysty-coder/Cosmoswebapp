import type { PerspectiveCamera } from 'three'
import { CAMERA, EARTH_RADIUS, SPLIT_LAYOUT_MIN_WIDTH } from './constants'
import { sceneView } from './earthRig'

/** Mobilde Dünya'nın ekran genişliğine oranı ve yukarı kayma miktarı (yüksekliğin oranı). */
const MOBILE_EARTH_WIDTH = 0.82
const MOBILE_EARTH_LIFT = 0.13

interface ViewSize {
  width: number
  height: number
}

/**
 * Görüntüyü kaydırarak Dünya'yı geniş ekranda `sceneView.centerX` konumunda, mobilde
 * üstte tutar. `sceneView.lift` ek dikey kaymadır; `sceneView.scale` > 1 ise görüntü
 * küçültülür (daha geniş bir alan aynı ekrana sığdırılır).
 *
 * Kamera Dünya'ya baktığı için Dünya tam görüntünün ortasındadır; alt görüntü
 * (genişlik `scale * width`) bu orta nokta ekranın istenen oranına düşecek biçimde seçilir.
 */
export function applyViewOffset(camera: PerspectiveCamera, size: ViewSize): void {
  const { width, height } = size
  const { x, y, scale } = viewCenter(size)
  const viewWidth = width * scale
  const viewHeight = height * scale
  camera.setViewOffset(width, height, width / 2 - x * viewWidth, height / 2 - y * viewHeight, viewWidth, viewHeight)
}

/** Dünya merkezinin ekrandaki konumu (genişlik/yükseklik oranı) ve görüntü küçültme çarpanı. */
export function viewCenter({ width }: ViewSize): { x: number; y: number; scale: number } {
  if (width >= SPLIT_LAYOUT_MIN_WIDTH) {
    return { x: sceneView.centerX, y: sceneView.centerY - sceneView.lift, scale: sceneView.scale }
  }
  // Mobil: Dünya ortada ve üstte durur, alt kısım panellere kalır.
  return { x: 0.5, y: 0.5 - MOBILE_EARTH_LIFT - sceneView.lift, scale: 1 }
}

/** Genel görünümde kameranın Dünya merkezine uzaklığı. Dikey ekranda Dünya genişliğe sığar. */
export function overviewDistance({ width, height }: ViewSize): number {
  if (width >= SPLIT_LAYOUT_MIN_WIDTH) return CAMERA.distance
  const fit = (EARTH_RADIUS * 2) / (2 * Math.tan((CAMERA.fov * Math.PI) / 360))
  return Math.min(CAMERA.maxDistance, Math.max(CAMERA.distance, (fit * height) / (MOBILE_EARTH_WIDTH * width)))
}

import type { Mesh } from 'three'

/**
 * Dünya küresine sahne içinden erişim. React durumu değildir: kamera geçişi her
 * karede okur/yazar ve yeniden çizim tetiklemez.
 */
export const earthRig: {
  /** Dünya mesh'i; dokular yüklenince atanır. */
  mesh: Mesh | null
  /** Bir çalışma alanına odaklanılmışken otomatik dönüş durur. */
  spinPaused: boolean
} = { mesh: null, spinPaused: false }

/**
 * Görüntünün yerleşimi. React durumu değildir; kamera ve astronot her karede okur.
 * - `lift`: ek dikey kayma (yüksekliğin oranı). Geniş ekranda 0; mobilde panel açıkken artar.
 * - `centerX`: Dünya'nın ekrandaki yatay merkezi (genişliğin oranı). Açık panellere
 *   göre ui/layout.ts hesaplar.
 * - `centerY`: geniş ekranda Dünya'nın dikey merkezi (yüksekliğin oranı). Alan kartının
 *   alt sayfası açıkken Dünya onun üstündeki boşluğa çıkar; ui/layout.ts hesaplar.
 * - `scale`: görüntü küçültme çarpanı (1 = yok). Paneller arası boşluk Dünya diskine
 *   yetmezse disk sığsın diye büyür.
 * - `focusDistance`: alana odaklanırken kameranın en kısa uzaklığı (0 = sınır yok);
 *   geniş ekranda disk paneller arasındaki boşluğa sığsın diye ui/layout.ts yazar.
 */
export const sceneView = { lift: 0, centerX: 0.5, centerY: 0.5, scale: 1, focusDistance: 0 }

const sceneViewListeners = new Set<() => void>()

/** `sceneView` sahne dışından değiştiğinde kameranın yeniden ayarlanması için dinleyici ekler. */
export function onSceneViewChange(listener: () => void): () => void {
  sceneViewListeners.add(listener)
  return () => {
    sceneViewListeners.delete(listener)
  }
}

/** `sceneView` değerleri sahne dışından yazıldıktan sonra çağrılır. */
export function notifySceneView(): void {
  sceneViewListeners.forEach((listener) => listener())
}

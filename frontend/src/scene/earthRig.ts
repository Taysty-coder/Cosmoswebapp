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

/** Görüntünün ek dikey kayması (yüksekliğin oranı): analiz paneli açıkken Dünya yukarı alınır. */
export const sceneView = { lift: 0 }

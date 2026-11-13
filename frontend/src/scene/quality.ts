/**
 * Sahne kalite profilleri. Düşük performanslı cihazlarda doku çözünürlüğü,
 * parçacık sayısı ve piksel oranı buradan kısılır.
 *
 * Varsayılan profil cihazdan tahmin edilir; `?quality=low` ya da
 * `?quality=high` ile elle seçilebilir.
 */
export type QualityLevel = 'low' | 'high'

export interface QualityProfile {
  level: QualityLevel
  /** public/textures altındaki dosya soneki: earth-day-<sonek>.jpg */
  textureSuffix: '2k' | '4k'
  starCount: number
  dustCount: number
  /** devicePixelRatio üst sınırı */
  maxDpr: number
  /** Küre geometrisi dilim sayısı */
  sphereSegments: number
  /** Nebula gürültüsündeki oktav sayısı; 0 nebulayı kapatır */
  nebulaOctaves: number
  anisotropy: number
}

export const QUALITY_PROFILES: Record<QualityLevel, QualityProfile> = {
  low: {
    level: 'low',
    textureSuffix: '2k',
    starCount: 1500,
    dustCount: 120,
    maxDpr: 1.25,
    sphereSegments: 64,
    nebulaOctaves: 3,
    anisotropy: 2,
  },
  high: {
    level: 'high',
    textureSuffix: '4k',
    starCount: 4500,
    dustCount: 400,
    maxDpr: 2,
    sphereSegments: 128,
    nebulaOctaves: 5,
    anisotropy: 8,
  },
}

function detectQualityLevel(): QualityLevel {
  if (typeof window === 'undefined') return 'high'

  const param = new URLSearchParams(window.location.search).get('quality')
  if (param === 'low' || param === 'high') return param

  const nav = navigator as Navigator & { deviceMemory?: number }
  const fewCores = (nav.hardwareConcurrency ?? 8) <= 4
  const lowMemory = (nav.deviceMemory ?? 8) <= 4
  const smallScreen = Math.min(window.innerWidth, window.innerHeight) < 600
  return fewCores || lowMemory || smallScreen ? 'low' : 'high'
}

/** Oturum boyunca sabit kalan etkin profil. */
export const quality: QualityProfile = QUALITY_PROFILES[detectQualityLevel()]

export const texturePath = (name: 'earth-day' | 'earth-night' | 'earth-clouds') =>
  `/textures/${name}-${quality.textureSuffix}.jpg`

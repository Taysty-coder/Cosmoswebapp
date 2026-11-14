import { Color, Vector3 } from 'three'

/**
 * Sahne sabitleri. Renkler styles/tokens.css içindeki tasarım token'larının
 * 3D karşılıklarıdır; token değişirse burası da güncellenmeli.
 */
export const SCENE_COLORS = {
  spaceBlack: new Color('#030712'),
  electric: new Color('#38bdf8'),
  cyan: new Color('#22d3ee'),
  cosmicPurple: new Color('#8b5cf6'),
  ice: new Color('#f8fafc'),
}

/** Dünya yarıçapı sahne birimi olarak. Sahne gerçek ölçekte değildir. */
export const EARTH_RADIUS = 1

/** Dünya'nın eksen eğikliği: 23,44° (NASA Earth Fact Sheet). */
export const EARTH_AXIAL_TILT = (23.44 * Math.PI) / 180

/**
 * Dönüş hızı (rad/sn). Gerçek dönüş 24 saatte bir turdur; burada görsel
 * amaçla hızlandırılmıştır (yaklaşık 5 dakikada bir tur).
 */
export const EARTH_SPIN_SPEED = 0.02
export const CLOUD_SPIN_SPEED = 0.026

/** Tek yönlü güneş ışığı: Dünya'dan güneşe doğru birim vektör (dünya uzayı). */
export const SUN_DIRECTION = new Vector3(-0.8, 0.3, 0.55).normalize()

/** Dünya'nın ekranda yatay merkezi: soldaki ~%58'lik alanın ortası. */
export const EARTH_SCREEN_X = 0.29

/** Bu genişliğin altında iki sütunlu yerleşim uygulanmaz (mobil 1C'de tasarlanacak). */
export const SPLIT_LAYOUT_MIN_WIDTH = 768

export const CAMERA = {
  fov: 45,
  distance: 4.2,
  minDistance: 1.8,
  maxDistance: 9,
  far: 400,
}

/** Bir çalışma alanına odaklanıldığında kamera ve Dünya'nın duruşu. */
export const SITE_FOCUS = {
  /** Kameranın Dünya merkezine uzaklığı (yüzeyden yaklaşık bir yarıçap). */
  distance: 2.05,
  /** İki alan karşılaştırılırken aralarındaki açı (radyan) başına eklenen uzaklık. */
  spreadFactor: 1.6,
  /** Alanın getirildiği dünya azimutu (radyan, +z'den +x'e): gündüz tarafında, güneşe dönük. */
  azimuth: -0.45,
  /** Analiz paneli açıkken Dünya'nın yukarı kayması (yüksekliğin oranı). */
  lift: 0.27,
  /** Panel açık ama alan seçili değilken (genel görünüm) uygulanan kayma. */
  overviewLift: 0.15,
  mobileLift: 0.1,
  /** Geçiş süresi (sn). */
  duration: 2.2,
}

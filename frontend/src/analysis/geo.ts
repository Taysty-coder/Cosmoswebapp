/**
 * Enlem/boylamı Dünya küresinin yerel uzayına çevirir.
 *
 * three.js `SphereGeometry` ve eşdikdörtgen dokuda (sol kenar 180°B) boylam 0°
 * +x eksenine, 90°D −z eksenine, kuzey kutbu +y eksenine düşer.
 */
export type Vec3 = [number, number, number]

const RAD = Math.PI / 180

export function siteLocalVector(latitude: number, longitude: number): Vec3 {
  const lat = latitude * RAD
  const lon = longitude * RAD
  return [Math.cos(lat) * Math.cos(lon), Math.sin(lat), -Math.cos(lat) * Math.sin(lon)]
}

/** Birkaç noktanın küre üzerindeki orta yönü (birim vektör). */
export function meanDirection(vectors: Vec3[]): Vec3 {
  const sum = vectors.reduce<Vec3>((acc, v) => [acc[0] + v[0], acc[1] + v[1], acc[2] + v[2]], [0, 0, 0])
  const length = Math.hypot(...sum) || 1
  return [sum[0] / length, sum[1] / length, sum[2] / length]
}

/** İki birim vektör arasındaki açı (radyan). */
export function angleBetween(a: Vec3, b: Vec3): number {
  return Math.acos(Math.min(1, Math.max(-1, a[0] * b[0] + a[1] * b[1] + a[2] * b[2])))
}

/** Yerel vektörün y ekseni çevresindeki açısı: +z'den +x'e doğru ölçülür. */
export const azimuth = (v: Vec3): number => Math.atan2(v[0], v[2])

/**
 * Yerel yönü istenen dünya azimutuna getiren y dönüşü. Eşdeğer açılardan
 * mevcut dönüşe en yakın olanı seçilir ki Dünya kısa yoldan dönsün.
 */
export function rotationToAzimuth(local: Vec3, targetAzimuth: number, currentRotation: number): number {
  const base = targetAzimuth - azimuth(local)
  const turns = Math.round((currentRotation - base) / (2 * Math.PI))
  return base + turns * 2 * Math.PI
}

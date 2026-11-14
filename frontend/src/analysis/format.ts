/** Analiz sayılarının Türkçe biçimlendirmesi. Hesap yapılmaz; yalnızca gösterim. */
import type { Feature, TrendFinding } from './types'

export const MONTHS_TR = ['Oca', 'Şub', 'Mar', 'Nis', 'May', 'Haz', 'Tem', 'Ağu', 'Eyl', 'Eki', 'Kas', 'Ara']

/** Büyüklüğe göre anlamlı basamak: NDVI gibi küçük değerlerde daha fazla ondalık. */
export function digitsFor(scale: number): number {
  const size = Math.abs(scale)
  if (size === 0 || size >= 10) return 1
  if (size >= 1) return 2
  if (size >= 0.1) return 2
  return 3
}

export function formatNumber(value: number, digits = 2): string {
  return new Intl.NumberFormat('tr-TR', { minimumFractionDigits: digits, maximumFractionDigits: digits })
    .format(Object.is(value, -0) ? 0 : value)
}

/** İşaretli gösterim: +0,63 / −0,28 / 0,00. */
export function formatSigned(value: number, digits = 2): string {
  const rounded = Number(value.toFixed(digits))
  if (rounded === 0) return formatNumber(0, digits)
  return `${rounded > 0 ? '+' : '−'}${formatNumber(Math.abs(rounded), digits)}`
}

export const formatPercent = (rate: number): string => `%${formatNumber(rate * 100, 1)}`

/** Yüzde puanı farkı (oranların farkı). */
export const formatPoints = (difference: number): string => `${formatSigned(difference * 100, 1)} puan`

export function formatP(p: number): string {
  return p < 0.001 ? 'p < 0,001' : `p = ${formatNumber(p, 3)}`
}

type Direction = NonNullable<TrendFinding['direction']>

/** Yön yalnızca renkle değil, simge ve metinle de taşınır. */
export const DIRECTION_TEXT: Record<Direction, { symbol: string; text: string }> = {
  increasing: { symbol: '▲', text: 'Anlamlı artış eğilimi' },
  decreasing: { symbol: '▼', text: 'Anlamlı azalış eğilimi' },
  not_significant: { symbol: '◇', text: 'Anlamlı eğilim saptanmadı' },
}

export function trendDigits(trend: Pick<TrendFinding | Feature, 'ci_low' | 'ci_high'>): number {
  return digitsFor(Math.max(Math.abs(trend.ci_low ?? 0), Math.abs(trend.ci_high ?? 0)))
}

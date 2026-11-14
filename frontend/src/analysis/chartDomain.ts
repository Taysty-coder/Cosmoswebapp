import type { VariableAnalysis } from './types'

export type Domain = [number, number]

/** Sapmaların ve eğilim bandının sığdığı, sıfırı içeren dikey aralık. Karşılaştırmada ortak kullanılır. */
export function anomalyDomain(items: VariableAnalysis[]): Domain | null {
  const values = items.flatMap((item) => [
    ...item.anomaly.points.flatMap((p) => (p.anomaly === null ? [] : [p.anomaly])),
    ...(item.trend.line ?? []).flatMap((p) => [p.low, p.high]),
  ])
  if (values.length === 0) return null
  const min = Math.min(0, ...values)
  const max = Math.max(0, ...values)
  const pad = (max - min) * 0.06 || 1
  return [min - pad, max + pad]
}

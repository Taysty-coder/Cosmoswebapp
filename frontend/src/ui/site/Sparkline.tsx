/**
 * Eksen yazısı olmayan küçük çizgi grafik. Değerler olduğu gibi çizilir; eksik
 * değerde çizgi kopar, aradeğerleme yapılmaz. Dikey ölçek yalnızca çizim içindir.
 */
export function Sparkline({ values, label }: { values: (number | null)[]; label: string }) {
  const present = values.filter((value): value is number => value !== null)
  if (present.length < 2) return null
  const width = 120
  const height = 28
  const min = Math.min(...present)
  const max = Math.max(...present)
  const range = max - min || 1
  const x = (i: number) => (i / Math.max(1, values.length - 1)) * width
  const y = (value: number) => height - 2 - ((value - min) / range) * (height - 4)
  // Önceki değer eksikse yeni bir parça başlar (M); değilse çizgi sürer (L).
  const path = values.map((value, i) => value === null
    ? ''
    : `${i > 0 && values[i - 1] !== null ? 'L' : 'M'}${x(i).toFixed(1)},${y(value).toFixed(1)}`).join('')
  return (
    <svg viewBox={`0 0 ${width} ${height}`} preserveAspectRatio="none" role="img" aria-label={label} className="block h-7 w-full">
      <path d={path} fill="none" stroke="var(--color-cyan)" strokeWidth="1.4" vectorEffect="non-scaling-stroke" />
      {/* İki yanı eksik tek değer çizgi oluşturmaz; kısa bir işaretle gösterilir. */}
      {values.map((value, i) => value !== null && values[i - 1] == null && values[i + 1] == null && (
        <path key={i} d={`M${x(i).toFixed(1)},${(y(value) - 1.5).toFixed(1)}v3`} stroke="var(--color-cyan)" strokeWidth="2" vectorEffect="non-scaling-stroke" />
      ))}
    </svg>
  )
}

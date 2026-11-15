import { DIRECTION_TEXT, formatSigned, trendDigits } from '../../analysis/format'
import { useCosmicStore } from '../../store/useCosmicStore'
import { chip, chipOn, formatCoord } from './siteUi'
import { ErrorBox, Loading } from './states'

const metrics = [
  { id: 'T2M', label: 'Sıcaklık eğilimi' },
  { id: 'PRECTOTCORR', label: 'Yağış eğilimi' },
] as const

export function AtlasSummary({ onRetryAnalysis }: { onRetryAnalysis: () => void }) {
  const site = useCosmicStore((state) => state.sites.find((item) => item.id === state.selectedSiteId))
  const analysis = useCosmicStore((state) => state.analysis)
  const setActiveView = useCosmicStore((state) => state.setActiveView)
  if (!site) return null
  const result = analysis.result?.site.id === site.id ? analysis.result : null

  return (
    <article className="mt-3 space-y-2">
      <h3 className="text-sm font-semibold text-ice">{site.name}</h3>
      <p className="font-mono text-[11px] text-cyan">{formatCoord(site.latitude, site.longitude)}</p>
      <p className="text-xs leading-relaxed text-metal">{site.description}</p>
      {analysis.status === 'error' ? (
        <ErrorBox message={analysis.error ?? 'Bölge özeti yüklenemedi.'} onRetry={onRetryAnalysis} />
      ) : !result ? <Loading label="Bölge özeti yükleniyor…" /> : (
        <dl className="space-y-1 rounded-lg border border-electric/15 bg-[#070b1c]/60 p-2.5 text-xs">
          <div className="flex flex-wrap justify-between gap-x-3 text-metal">
            <dt>İncelenen dönem</dt><dd>{result.period.start_year}–{result.period.end_year} · NASA POWER</dd>
          </div>
          {metrics.map(({ id, label }) => {
            const trend = result.variables[id].trend
            return (
              <div key={id} className="flex flex-wrap justify-between gap-x-3">
                <dt className="text-metal">{label}</dt>
                <dd className="text-ice">
                  {trend.status === 'ok' && trend.slope_per_decade !== undefined && trend.direction
                    ? <>{formatSigned(trend.slope_per_decade, trendDigits(trend))} {trend.unit} · {DIRECTION_TEXT[trend.direction].text}</>
                    : 'Hesaplanamadı'}
                </dd>
              </div>
            )
          })}
        </dl>
      )}
      <button type="button" className={`${chip} ${chipOn}`} onClick={() => setActiveView('data')}>
        Detaylı Analizi Gör
      </button>
    </article>
  )
}

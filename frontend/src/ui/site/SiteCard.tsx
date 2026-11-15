import { DIRECTION_TEXT, formatP, formatPercent, formatSigned, trendDigits } from '../../analysis/format'
import { VARIABLE_IDS, VARIABLE_SHORT_LABELS, type SiteAnalysis, type VariableId } from '../../analysis/types'
import { useCosmicStore } from '../../store/useCosmicStore'
import { Sparkline } from './Sparkline'
import { chip, chipOff, chipOn, formatCoord } from './siteUi'
import { ErrorBox, Loading } from './states'

const SOURCE_LINE = 'NASA POWER yeniden analiz hücresi · MODIS 250 m piksel'

/** Bir değişkenin özet kutusu. Tüm sayılar analiz yanıtından gelir; burada hesap yapılmaz. */
function MetricBox({ analysis, variable, onOpenChart }: { analysis: SiteAnalysis; variable: VariableId; onOpenChart: () => void }) {
  const item = analysis.variables[variable]
  const trend = item.trend
  const observed = variable === 'NDVI' ? item.observations : undefined
  const recent = item.recent_ndvi
  const period = trend.period ?? observed?.period ?? analysis.period
  const ok = trend.status === 'ok' && trend.slope_per_decade !== undefined && trend.direction !== undefined
  const digits = trendDigits(trend)
  const verdict = ok ? DIRECTION_TEXT[trend.direction!] : null

  const series = observed && !ok
    ? observed.points.map((point) => point.value)
    : item.annual.map((year) => year.mean)
  const seriesLabel = observed && !ok
    ? `${VARIABLE_SHORT_LABELS[variable]}: aylık değerler ${observed.period.start_year}–${observed.period.end_year}; eksik aylarda çizgi kopar.`
    : `${VARIABLE_SHORT_LABELS[variable]}: yıllık ortalama sapma ${analysis.period.start_year}–${analysis.period.end_year}.`

  return (
    <li className="rounded-lg border border-electric/15 bg-[#070b1c]/60 px-3 py-2" data-variable={variable}>
      <div className="flex items-baseline justify-between gap-2">
        <h4 className="text-xs font-medium text-ice">{variable === 'NDVI' ? 'Bitki Örtüsü Analizi' : VARIABLE_SHORT_LABELS[variable]}</h4>
        <span className="font-mono text-[10px] text-metal">{item.unit} · {period.start_year}–{period.end_year}</span>
      </div>

      {ok && verdict ? (
        <div className="mt-1 text-xs leading-relaxed tabular-nums">
          <p className="text-ice">
            Eğilim <b className="font-semibold">{formatSigned(trend.slope_per_decade!, digits)} {trend.unit}</b>
          </p>
          <p className="text-metal">
            %{Math.round((trend.confidence ?? 0.95) * 100)} aralık {formatSigned(trend.ci_low ?? 0, digits)} … {formatSigned(trend.ci_high ?? 0, digits)}
            {' '}· {formatP(trend.p_value ?? 1)} · n = {trend.n_years} yıl
          </p>
          <p className="text-ice/90">
            <span aria-hidden="true" className="mr-1 text-cyan">{verdict.symbol}</span>{verdict.text}
            {trend.direction === 'not_significant' && <span className="text-metal"> (değişim olmadığı anlamına gelmez)</span>}
          </p>
        </div>
      ) : recent?.trend.status === 'ok' ? (
        <div className="mt-1 space-y-0.5 text-xs leading-relaxed">
          <p className="font-medium text-ice">Kısa Dönem NDVI Değişimi</p>
          <p className="text-metal">
            Betimleyici eğim: <b className="text-ice">{formatSigned(recent.trend.slope_per_year, 5)} NDVI/yıl</b>
            {' '}· {formatPercent(recent.coverage_fraction)} kapsama
          </p>
          <p className="text-metal">Anlamlılık testi yapılmadı. Uzun dönem eğilimi hesaplanamadı.</p>
        </div>
      ) : (
        <div role="status" className="mt-1 text-xs leading-relaxed">
          <p className="font-mono text-[10px] tracking-[0.2em] text-metal uppercase">◌ Veri yetersiz</p>
          <p className="text-ice/85">{trend.message ?? 'Bu değişken için eğilim üretilmedi.'}</p>
          {observed ? (
            <p className="text-metal">
              Eldeki NDVI: {observed.period.start_year}–{observed.period.end_year} · geçerli ay {item.coverage.valid_months}/{item.coverage.expected_months}.
              {recent?.trend.status === 'insufficient_data' && ` ${recent.trend.message}`}
            </p>
          ) : (
            <p className="text-metal">Geçerli ay {item.coverage.valid_months}/{item.coverage.expected_months}.</p>
          )}
        </div>
      )}

      <div className="mt-1.5 flex items-end gap-2">
        <div className="min-w-0 flex-1"><Sparkline values={series} label={seriesLabel} /></div>
        {(ok || item.coverage.valid_months > 0) && trend.reason !== 'unit_mismatch' && <button
          type="button" onClick={onOpenChart}
          className="shrink-0 rounded-md border border-cyan/40 px-2 py-0.5 text-[11px] text-cyan transition-colors hover:bg-cyan/10"
          aria-label={`${VARIABLE_SHORT_LABELS[variable]} grafiğini aç`}
        >
          Grafiği aç
        </button>}
      </div>
    </li>
  )
}

interface Props {
  onRetryAnalysis: () => void
}

/**
 * Seçili alanın küçük bilgi kartı: konum, üç ölçüm kutusu ve kaynak satırı.
 * Grafik ve tablolar alt sayfadadır; yalnızca istenince açılır.
 */
export function SiteCard({ onRetryAnalysis }: Props) {
  const analysis = useCosmicStore((state) => state.analysis)
  const selectedSiteId = useCosmicStore((state) => state.selectedSiteId)
  const compareMode = useCosmicStore((state) => state.compareMode)
  const compareSiteId = useCosmicStore((state) => state.compareSiteId)
  const siteSheet = useCosmicStore((state) => state.siteSheet)
  const setCompareMode = useCosmicStore((state) => state.setCompareMode)
  const setVariable = useCosmicStore((state) => state.setVariable)
  const setSiteSheet = useCosmicStore((state) => state.setSiteSheet)

  if (analysis.status === 'error') {
    return <ErrorBox message={analysis.error ?? 'Analiz yüklenemedi.'} onRetry={onRetryAnalysis} />
  }
  const result = analysis.result
  if (analysis.status !== 'ready' || !result || result.site.id !== selectedSiteId) return <Loading label="Analiz yükleniyor…" />

  const other = compareSiteId && analysis.comparison ? analysis.comparison.b : null
  const site = result.site

  const openChart = (variable: VariableId) => {
    setVariable(variable)
    setSiteSheet('chart')
  }
  return (
    <article aria-label={`${site.name} alan kartı`} className="mt-3">
      <header>
        <h3 className="flex items-baseline gap-2 text-sm font-medium text-ice">
          {other && <span className="site-badge" aria-label="Alan A">A</span>}
          {site.name}
        </h3>
        <p className="font-mono text-[11px] text-cyan">{formatCoord(site.latitude, site.longitude)}</p>
        {site.description && <p className="mt-1 text-xs leading-relaxed text-metal">{site.description}</p>}
        {other && (
          <p className="mt-1.5 flex items-baseline gap-2 text-xs text-ice">
            <span className="site-badge" aria-label="Alan B">B</span>{other.site.name} ile karşılaştırılıyor
          </p>
        )}
      </header>

      <ul className="mt-3 space-y-2" aria-label="Ölçümler">
        {VARIABLE_IDS.map((id) => <MetricBox key={id} analysis={result} variable={id} onOpenChart={() => openChart(id)} />)}
      </ul>

      <div className="mt-3 flex flex-wrap gap-1.5">
        <button type="button" aria-pressed={compareMode} onClick={() => setCompareMode(!compareMode)} className={`${chip} ${compareMode ? chipOn : chipOff}`}>
          {compareMode ? 'Karşılaştırmayı kapat' : 'Karşılaştır'}
        </button>
        <button
          type="button" aria-pressed={siteSheet === 'detail'}
          onClick={() => setSiteSheet(siteSheet === 'detail' ? null : 'detail')}
          className={`${chip} ${siteSheet === 'detail' ? chipOn : chipOff}`}
        >
          Ayrıntı
        </button>
      </div>
      {compareMode && !compareSiteId && (
        <p role="status" className="mt-2 text-xs text-cyan">İkinci alanı (B) yukarıdaki düğmelerden ya da Dünya üzerindeki işaretlerden seç.</p>
      )}

      <p className="mt-3 text-[10.5px] leading-relaxed text-metal">
        Kaynak: {SOURCE_LINE}. Alan adı bir etikettir; değerler idari sınır ortalaması değildir.
      </p>
    </article>
  )
}

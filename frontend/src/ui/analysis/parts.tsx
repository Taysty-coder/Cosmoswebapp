import type { Domain } from '../../analysis/chartDomain'
import {
  DIRECTION_TEXT, formatP, formatPercent, formatPoints, formatSigned, trendDigits,
} from '../../analysis/format'
import type { Comparison, Feature, SiteAnalysis, VariableAnalysis, VariableId } from '../../analysis/types'
import { AnomalyChart } from './AnomalyChart'
import { VegetationChart } from './VegetationChart'

/** Sonuç üretilmediğini açıkça söyleyen kutu. Sayı göstermez. */
export function Insufficient({ message, detail }: { message?: string; detail?: string }) {
  return (
    <div role="status" className="rounded-lg border border-dashed border-metal/40 bg-ice/[0.03] px-3 py-2.5 text-xs leading-relaxed text-ice/85">
      <p className="font-mono text-[10px] tracking-[0.2em] text-metal uppercase">◌ Veri yetersiz</p>
      <p className="mt-1">{message ?? 'Bu sonuç için yeterli veri yok.'}</p>
      {detail && <p className="mt-1 text-metal">{detail}</p>}
    </div>
  )
}

function TrendLine({ item }: { item: VariableAnalysis }) {
  const trend = item.trend
  if (trend.status !== 'ok' || trend.slope_per_decade === undefined || !trend.direction) return null
  const digits = trendDigits(trend)
  const verdict = DIRECTION_TEXT[trend.direction]
  return (
    <p className="mt-2 text-xs leading-relaxed text-ice/90">
      <span aria-hidden="true" className="mr-1 text-cyan">{verdict.symbol}</span>
      <b className="font-semibold text-ice">{formatSigned(trend.slope_per_decade, digits)} {trend.unit}</b>
      {' '}· %{Math.round((trend.confidence ?? 0.95) * 100)} güven aralığı {formatSigned(trend.ci_low ?? 0, digits)} … {formatSigned(trend.ci_high ?? 0, digits)}
      {' '}· {formatP(trend.p_value ?? 1)} · n = {trend.n_years} yıl · {verdict.text}
      {trend.direction === 'not_significant' && ' (bu, değişim olmadığı anlamına gelmez)'}
    </p>
  )
}

interface ChartCardProps {
  analysis: SiteAnalysis
  variable: VariableId
  domain: Domain | null
  badge?: 'A' | 'B'
  /** Dönem odağı ve vurgulanan yıl; yalnızca sapma grafiğinin görünümünü değiştirir. */
  window?: { start_year: number; end_year: number }
  highlightYear?: number
}

/** Bir alanın seçili değişken için sapma grafiği; birim, dönem, referans ve kaynak notuyla. */
export function ChartCard({ analysis, variable, domain, badge, window, highlightYear }: ChartCardProps) {
  const item = analysis.variables[variable]
  const { coverage, anomaly } = item
  const samples = anomaly.reference.samples_per_calendar_month
  const recentVegetation = variable === 'NDVI' && item.trend.status !== 'ok' && item.observations && coverage.valid_months > 0 && item.trend.reason !== 'unit_mismatch'
  return (
    <article className="min-w-0">
      <h3 className="flex items-baseline gap-2 text-sm text-ice">
        {badge && <span className="site-badge" aria-label={`Alan ${badge}`}>{badge}</span>}
        <span className="truncate font-medium">{analysis.site.name}</span>
      </h3>
      <p className="mb-1.5 text-[11px] text-metal">
        {item.label} — {recentVegetation ? 'aylık değer' : 'aylık sapma'} ({item.unit}; {item.unit_note})
      </p>

      {recentVegetation ? <VegetationChart item={item} /> : anomaly.status === 'ok' && domain ? (
        <>
          <AnomalyChart analysis={item} domain={domain} period={analysis.period} reference={analysis.reference} siteName={analysis.site.name} window={window} highlightYear={highlightYear} />
          <TrendLine item={item} />
          {item.trend.status !== 'ok' && (
            <div className="mt-2"><Insufficient message={item.trend.message} detail="Sapma serisi gösteriliyor; eğilim hesaplanmadı." /></div>
          )}
        </>
      ) : (
        <Insufficient
          message={anomaly.message}
          detail={`Geçerli ay: ${coverage.valid_months}/${coverage.expected_months}${
            coverage.first_valid ? ` (${coverage.first_valid} – ${coverage.last_valid})` : ''}. Eksik veriyle sapma ya da eğilim üretilmez.`}
        />
      )}

      <p className="mt-2 text-[10.5px] leading-relaxed text-metal">
        Birim: {item.unit} · {variable === 'NDVI' && item.observations && item.trend.status !== 'ok'
          ? `Gözlem dönemi: ${item.observations.period.start_year}–${item.observations.period.end_year} · Geçerli ay: ${coverage.valid_months}/${coverage.expected_months}`
          : `Dönem: ${analysis.period.start_year}–${analysis.period.end_year} · Referans: ${analysis.reference.start_year}–${analysis.reference.end_year}`}
        {samples && anomaly.status === 'ok' && ` (takvim ayı başına ${Math.min(...samples)}–${Math.max(...samples)} yıl)`}
        {' '}· Kaynak: {item.source} ·{' '}
        <span className="text-ice/80">
          {item.data_kind === 'reanalysis' ? 'Yeniden analiz/model tabanlı veri; istasyon ölçümü değil' : 'Uydu gözlemi; kalite filtresinden geçen pikseller'}
        </span>
        {' '}· Temsil ettiği alan: {item.resolution}
      </p>
    </article>
  )
}

function FeatureRow({ feature }: { feature: Feature }) {
  let body
  if (feature.status !== 'ok' || feature.value === undefined) {
    body = <p className="text-metal">◌ Veri yetersiz — {feature.message ?? 'sonuç üretilmedi.'}</p>
  } else if (feature.kind === 'trend' && feature.direction) {
    const digits = trendDigits(feature)
    const verdict = DIRECTION_TEXT[feature.direction]
    body = (
      <>
        <p className="text-ice"><b className="font-semibold">{formatSigned(feature.value, digits)} {feature.unit}</b></p>
        <p className="text-metal">
          {formatSigned(feature.ci_low ?? 0, digits)} … {formatSigned(feature.ci_high ?? 0, digits)} · {formatP(feature.p_value ?? 1)} · n = {feature.n_years} yıl
        </p>
        <p className="text-ice/85"><span aria-hidden="true" className="mr-1 text-cyan">{verdict.symbol}</span>{verdict.text}</p>
      </>
    )
  } else {
    const recent = feature.recent
    const expected = feature.threshold?.expected_in_reference
    body = (
      <>
        {recent?.status === 'ok' && recent.value !== undefined && recent.period ? (
          <p className="text-ice">
            <b className="font-semibold">{formatPercent(recent.value)}</b>{' '}
            <span className="text-metal">{recent.period.start_year}–{recent.period.end_year} ({recent.n_flagged}/{recent.n_months} ay)</span>
          </p>
        ) : (
          <p className="text-metal">◌ Referans sonrası dönem: veri yetersiz</p>
        )}
        <p className="text-metal">
          Tüm dönem {feature.period?.start_year}–{feature.period?.end_year}: {formatPercent(feature.value)} ({feature.n_flagged}/{feature.n_months} ay)
          {typeof expected === 'number' && ` · referans döneminde tanım gereği ≈ ${formatPercent(expected)}`}
        </p>
      </>
    )
  }
  return (
    <li className="border-t border-ice/8 py-1.5 first:border-t-0">
      <p className="text-[11px] text-metal">{feature.label}</p>
      <div className="text-xs leading-relaxed tabular-nums">{body}</div>
    </li>
  )
}

/** Değişimin parmak izi: üç eğilim ve dört oran özelliği. */
export function Fingerprint({ analysis }: { analysis: SiteAnalysis }) {
  return (
    <section aria-label={`${analysis.site.name}: değişimin parmak izi`} className="min-w-0">
      <h3 className="font-mono text-[10px] tracking-[0.22em] text-cyan uppercase">Değişimin parmak izi</h3>
      <ul className="mt-1">
        {analysis.fingerprint.features.map((feature) => <FeatureRow key={feature.id} feature={feature} />)}
      </ul>
      <p className="mt-1 text-[10.5px] leading-relaxed text-metal">
        Oranlar, aynı takvim ayının referans dağılımındaki 80. (yüksek) ve 20. (düşük) yüzdelik eşiklerine göre
        sayılır. Betimleyici özelliklerdir; kuraklık ya da afet teşhisi değildir.
      </p>
    </section>
  )
}

const RELATION_TEXT = {
  same: 'İkisi de anlamlı, aynı yönde',
  opposite: 'İkisi de anlamlı, zıt yönde',
  undetermined: 'Yön karşılaştırılamaz (en az biri anlamlı değil)',
}

/** İki alanın özellik bazında karşılaştırması. Tek bir benzerlik puanı yoktur. */
export function ComparisonTable({ comparison }: { comparison: Comparison }) {
  const nameA = comparison.a.site.name
  const nameB = comparison.b.site.name
  return (
    <section aria-label="Özellik bazında karşılaştırma" className="min-w-0">
      <h3 className="font-mono text-[10px] tracking-[0.22em] text-cyan uppercase">Özellik bazında karşılaştırma</h3>
      {comparison.same_site && <p className="mt-1 text-xs text-metal">Alan kendisiyle karşılaştırılıyor; farklar sıfırdır.</p>}
      <div className="mt-1 overflow-x-auto" tabIndex={0}>
        <table className="w-full min-w-[34rem] text-left text-xs tabular-nums">
          <caption className="sr-only">{nameA} (A) ile {nameB} (B): aynı dönem, referans ve yöntem</caption>
          <thead>
            <tr className="text-[11px] text-metal">
              <th className="py-1 pr-3 font-normal">Özellik</th>
              <th className="py-1 pr-3 font-normal"><span className="site-badge">A</span> {nameA}</th>
              <th className="py-1 pr-3 font-normal"><span className="site-badge">B</span> {nameB}</th>
              <th className="py-1 pr-3 font-normal">Fark (A − B)</th>
              <th className="py-1 font-normal">Yön ve belirsizlik</th>
            </tr>
          </thead>
          <tbody>
            {comparison.features.map((feature) => {
              const ok = feature.status === 'ok' && feature.a !== undefined && feature.b !== undefined
              const trend = feature.kind === 'trend'
              const digits = trend ? 2 : 1
              const show = (value: number) => (trend ? formatSigned(value, feature.unit.startsWith('NDVI') ? 3 : digits) : formatPercent(value))
              return (
                <tr key={feature.id} className="border-t border-ice/8 align-top text-ice/90">
                  <th scope="row" className="py-1.5 pr-3 font-normal text-ice">
                    {feature.label}
                    <span className="block text-[10.5px] text-metal">{trend ? feature.unit : 'tüm dönem · son dönem'}</span>
                  </th>
                  {!ok ? (
                    <td colSpan={4} className="py-1.5 text-metal">◌ Veri yetersiz — {feature.message}</td>
                  ) : (
                    <>
                      <td className="py-1.5 pr-3">{show(feature.a!)}{!trend && typeof feature.recent_a === 'number' && <span className="text-metal"> · {formatPercent(feature.recent_a)}</span>}</td>
                      <td className="py-1.5 pr-3">{show(feature.b!)}{!trend && typeof feature.recent_b === 'number' && <span className="text-metal"> · {formatPercent(feature.recent_b)}</span>}</td>
                      <td className="py-1.5 pr-3">
                        {trend ? show(feature.difference_a_minus_b ?? 0) : formatPoints(feature.difference_a_minus_b ?? 0)}
                        {!trend && typeof feature.recent_difference_a_minus_b === 'number' && (
                          <span className="text-metal"> · {formatPoints(feature.recent_difference_a_minus_b)}</span>
                        )}
                      </td>
                      <td className="py-1.5 text-ice/85">
                        {trend && feature.direction_relation ? (
                          <>
                            {RELATION_TEXT[feature.direction_relation]}
                            <span className="block text-metal">
                              Güven aralıkları {feature.ci_overlap ? 'örtüşüyor' : 'örtüşmüyor'}
                            </span>
                          </>
                        ) : (
                          <span className="text-metal">Oran farkı; belirsizlik hesaplanmadı</span>
                        )}
                      </td>
                    </>
                  )}
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
      <p className="mt-1 text-[10.5px] leading-relaxed text-metal">
        İki alan aynı dönem ({comparison.period.start_year}–{comparison.period.end_year}), aynı referans
        ({comparison.reference.start_year}–{comparison.reference.end_year}) ve aynı yöntemle hesaplandı. Özellikler ayrı ayrı
        sunulur; tek bir benzerlik puanı hesaplanmaz. Aralıkların örtüşmesi eğilimlerin eşit olduğunu kanıtlamaz.
      </p>
    </section>
  )
}

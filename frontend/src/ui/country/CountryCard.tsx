import { formatCo2, type Country } from '../../emissions/types'
import { SCENARIOS, signed, type Scenario } from '../../future/types'
import { Sparkline } from '../site/Sparkline'
import { chip, chipOff } from '../site/siteUi'
import { ErrorBox, Loading } from '../site/states'
import type { CountryData } from './useCountryData'

export const CAUSAL_NOTE = 'Emisyon ve sıcaklık projeksiyonu arasında nedensel bağ kurulmaz.'
export const BOX_NOTE = 'Ülke içi örnek alan; ülke ortalaması değildir.'

/** İşaretli sayı (CO₂ farkı). Yalnızca biçim; değer backend'den gelir. */
function signedCo2(n: number | null, digits = 2): string {
  if (n === null) return 'Hesaplanamadı'
  return `${n > 0 ? '+' : n < 0 ? '−' : ''}${formatCo2(Math.abs(n), digits)}`
}

interface Props {
  iso: Country
  name: string
  data: CountryData
  /** CO₂ seçimi: incelenen yıl ve dönem. */
  focusYear: number
  startYear: number
  endYear: number
  /** Projeksiyon seçimi: senaryo ve yıl. */
  scenario: Scenario
  projectionYear: number
  onOpenChart: () => void
  onOpenTable: () => void
}

function Co2Box({ iso, name, data, focusYear, startYear, endYear }: Pick<Props, 'iso' | 'name' | 'data' | 'focusYear' | 'startYear' | 'endYear'>) {
  const { co2, perCapita } = data
  const country = co2.data?.countries.find((c) => c.iso === iso)
  const point = country?.points.find((p) => p.year === focusYear)
  const perCountry = perCapita.data?.countries.find((c) => c.iso === iso)
  const perPoint = perCountry?.points.find((p) => p.year === focusYear)

  return (
    <li className="rounded-lg border border-electric/15 bg-[#070b1c]/60 px-3 py-2" data-box="co2">
      <div className="flex items-baseline justify-between gap-2">
        <h4 className="text-xs font-medium text-ice">CO₂ · {focusYear}</h4>
        <span className="font-mono text-[10px] text-metal">OWID · {startYear}–{endYear}</span>
      </div>
      {co2.error ? (
        <div className="mt-1.5"><ErrorBox message={co2.error} onRetry={co2.retry} title="Veri alınamadı" /></div>
      ) : !country ? (
        <Loading label="CO₂ yükleniyor…" />
      ) : (
        <>
          {point && point.value !== null ? (
            <div className="mt-1 text-xs leading-relaxed tabular-nums">
              <p className="text-ice">
                Toplam <b className="font-semibold">{formatCo2(point.value, 1)} milyon ton CO₂</b>
              </p>
              <p className="text-metal">
                Yıllık fark {signedCo2(point.annual_change, 1)} milyon ton
                {' '}· dönem {country.period_change_pct === null ? 'hesaplanamadı' : `${signedCo2(country.period_change_pct, 1)} %`}
              </p>
            </div>
          ) : (
            <p role="status" className="mt-1 text-xs leading-relaxed text-amber-200">
              {focusYear} için {name} kaydı yok; boşluk doldurulmadı.
            </p>
          )}
          <p className="text-xs text-metal tabular-nums">
            Kişi başına{' '}
            {perCapita.error
              ? <span className="text-amber-200">yüklenemedi <button type="button" className="underline" onClick={perCapita.retry}>Tekrar dene</button></span>
              : !perCountry ? 'yükleniyor…'
              : perPoint && perPoint.value !== null ? <b className="font-semibold text-ice">{formatCo2(perPoint.value, 2)} ton CO₂/kişi</b>
              : 'veri yok'}
          </p>
          <div className="mt-1.5">
            <Sparkline
              values={country.points.map((p) => p.value)}
              label={`${name}: yıllık toplam CO₂ ${startYear}–${endYear}; eksik yıllarda çizgi kopar.`}
            />
          </div>
        </>
      )}
    </li>
  )
}

function ProjectionBox({ iso, data, scenario, projectionYear }: Pick<Props, 'iso' | 'data' | 'scenario' | 'projectionYear'>) {
  const { projections } = data
  const result = projections.data
  const country = result?.countries.find((c) => c.iso === iso)
  const point = country?.scenarios[scenario]?.find((p) => p.year === projectionYear)

  return (
    <li className="rounded-lg border border-electric/15 bg-[#070b1c]/60 px-3 py-2" data-box="projection">
      <div className="flex items-baseline justify-between gap-2">
        <h4 className="text-xs font-medium text-ice">Sıcaklık projeksiyonu · {projectionYear}</h4>
        <span className="font-mono text-[10px] text-metal">{SCENARIOS[scenario]} · °C</span>
      </div>
      {projections.error ? (
        <div className="mt-1.5"><ErrorBox message={projections.error} onRetry={projections.retry} title="Veri alınamadı" /></div>
      ) : !result || !country ? (
        <Loading label="Projeksiyon yükleniyor…" />
      ) : point && point.status === 'ok' ? (
        <div className="mt-1 text-xs leading-relaxed tabular-nums">
          <p className="text-ice">
            Model ortancası <b className="font-semibold">{signed(point.median)} °C</b>
          </p>
          <p className="text-metal">
            En düşük–en yüksek model {signed(point.low)} … {signed(point.high)} °C · {point.n_models} model
          </p>
          <p className="text-metal">Her modelin {result.reference.start_year}–{result.reference.end_year} ortalamasına göre fark.</p>
        </div>
      ) : (
        <p role="status" className="mt-1 text-xs text-ice/85">En az {result.min_models} model gerekli; sonuç üretilmedi.</p>
      )}
      <p className="mt-1 text-[11px] text-metal">
        {country && <>{country.box.label}. </>}{BOX_NOTE}
      </p>
    </li>
  )
}

/**
 * Seçili ülkenin küçük kartı: CO₂ kutusu ve projeksiyon kutusu. Büyük grafik ve tablolar
 * alt sayfadadır; yalnızca istenince açılır. Sayılar API yanıtlarından gelir.
 */
export function CountryCard(props: Props) {
  const { iso, name, onOpenChart, onOpenTable } = props
  return (
    <article aria-label={`${name} ülke kartı`} className="mt-3 border-t border-electric/10 pt-3 first:border-t-0 first:pt-0" data-country={iso}>
      <h3 className="text-sm font-medium text-ice">{name}</h3>
      <ul className="mt-2 space-y-2" aria-label={`${name} ölçümleri`}>
        <Co2Box {...props} />
        <ProjectionBox {...props} />
      </ul>
      <p className="mt-2 text-[11px] text-metal">{CAUSAL_NOTE}</p>
      <div className="mt-2 flex flex-wrap gap-1.5">
        <button type="button" onClick={onOpenChart} className={`${chip} ${chipOff}`}>Karşılaştırma grafiğini aç</button>
        <button type="button" onClick={onOpenTable} className={`${chip} ${chipOff}`}>Tabloyu aç</button>
      </div>
    </article>
  )
}

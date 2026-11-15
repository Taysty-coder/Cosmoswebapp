import { renderToStaticMarkup } from 'react-dom/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Country, EmissionsResult } from '../../emissions/types'
import { boxCenter, type ProjectionPoint, type ProjectionsResult } from '../../future/types'
import { markerLayerFor } from '../../scene/markerLayer'
import { initialState, useCosmicStore } from '../../store/useCosmicStore'
import { leftPanelFor } from '../layout'
import { BOX_NOTE, CAUSAL_NOTE } from './CountryCard'
import { CountryRail } from './CountryRail'
import { CountrySheet } from './CountrySheet'
import type { CountryData, Remote } from './useCountryData'

// Sunucu render'ında zustand başlangıç durumunu okur; testlerde kanca güncel durumu okusun.
vi.mock('../../store/useCosmicStore', async (importOriginal) => {
  const real = await importOriginal<typeof import('../../store/useCosmicStore')>()
  const store = real.useCosmicStore
  const hook = <T,>(selector: (state: ReturnType<typeof store.getState>) => T) => selector(store.getState())
  return { ...real, useCosmicStore: Object.assign(hook, store) }
})

const NAMES: Record<Country, string> = { TUR: 'Türkiye', CHN: 'Çin', EGY: 'Mısır', USA: 'ABD' }
const ALL: Country[] = ['TUR', 'CHN', 'EGY', 'USA']

function emissions(metric: 'co2' | 'co2_per_capita', countries: Country[], missing: Partial<Record<Country, number[]>> = {}): EmissionsResult {
  const scale = metric === 'co2' ? 100 : 1
  return {
    metric, unit: metric === 'co2' ? 'milyon ton' : 'ton/kişi', definition: 'tanım', period: { start_year: 2023, end_year: 2025 },
    common_years: [2023, 2024, 2025], notes: ['not'], method: 'm', provenance: {},
    countries: countries.map((iso, i) => {
      const gaps = missing[iso] ?? []
      return {
        iso, name: NAMES[iso], n_years: 3 - gaps.length, missing_years: gaps, status: 'ok' as const,
        period_change_pct: 12.5, period_change_reason: null,
        points: [2023, 2024, 2025].map((year) => gaps.includes(year)
          ? { year, value: null, annual_change: null, annual_change_pct: null }
          : { year, value: scale * (i + 1) + (year - 2023), annual_change: year === 2023 ? null : 1, annual_change_pct: null }),
      }
    }),
  }
}

const point = (year: number, median: number): ProjectionPoint => ({
  year, n_models: 5, models: ['a', 'b', 'c', 'd', 'e'], status: 'ok', median, low: median - 0.5, high: median + 0.7,
})

function projections(countries: Country[]): ProjectionsResult {
  return {
    variable: 'tas', unit: '°C', min_models: 3, reference: { start_year: 1995, end_year: 2014 },
    models: ['a', 'b', 'c', 'd', 'e'], scenario_years: [2050], scenario_labels: { ssp245: 'SSP2-4.5' },
    method: 'yöntem', notes: ['not'], source: { title: 'NEX', url: 'https://example.org' }, provenance: {},
    countries: countries.map((iso) => ({
      iso, name: NAMES[iso], status: 'ok' as const,
      box: { west: 32, south: 39, east: 33, north: 40, label: `${NAMES[iso]} kutusu`, note: BOX_NOTE },
      reference_models: [], excluded_models: [], historical: [point(2000, 0)],
      scenarios: { ssp245: [point(2050, 1.84)] },
    })),
  }
}

const ok = <T,>(data: T): Remote<T> => ({ data, retry: () => {} })
const failed = <T,>(error: string): Remote<T> => ({ error, retry: () => {} })

function dataFor(countries: Country[], overrides: Partial<CountryData> = {}): CountryData {
  return {
    co2: ok(emissions('co2', countries)),
    perCapita: ok(emissions('co2_per_capita', countries)),
    projections: ok(projections(countries)),
    ...overrides,
  }
}

function select(countries: Country[], view: 'emissions' | 'future' = 'emissions') {
  useCosmicStore.setState({
    activeView: view,
    emissionsSelection: { countries, start_year: 2023, end_year: 2025, metric: 'co2', focus_year: 2025 },
    futureSelection: { countries, scenario: 'ssp245', year: 2050 },
  })
}

const rail = (data: CountryData) => renderToStaticMarkup(<CountryRail data={data} />)
const sheet = (data: CountryData) => renderToStaticMarkup(<CountrySheet data={data} />)
const cards = (html: string) => html.match(/ülke kartı/g)?.length ?? 0

beforeEach(() => {
  useCosmicStore.setState({ ...initialState })
})

describe('CountryRail ve CountryCard', () => {
  it('tek ülke: yalnızca kart; CO₂, kişi başı, projeksiyon ve notlar görünür; büyük tablo yok', () => {
    select(['TUR'])
    const html = rail(dataFor(['TUR']))
    expect(cards(html)).toBe(1)
    expect(html).toContain('Türkiye ülke kartı')
    expect(html).toContain('102 milyon ton CO₂') // 2025 toplamı
    expect(html).toContain('Yıllık fark +1 milyon ton')
    expect(html).toContain('dönem +12,5 %')
    expect(html).toContain('3 ton CO₂/kişi') // kişi başına ikinci satır
    expect(html).toContain('+1,84 °C')
    expect(html).toContain('+1,34 … +2,54 °C')
    expect(html).toContain(BOX_NOTE)
    expect(html).toContain(CAUSAL_NOTE)
    // Son seçili ülke kaldırılamaz.
    expect(html).toMatch(/aria-pressed="true" disabled=""[^>]*>Türkiye/)
    expect(html).not.toContain('<table')
    expect(sheet(dataFor(['TUR']))).toBe('')
  })

  it('dört ülke: her ülke için bir kart, sıra sabit', () => {
    select(ALL)
    const html = rail(dataFor(ALL))
    expect(cards(html)).toBe(4)
    const order = ALL.map((iso) => html.indexOf(`${NAMES[iso]} ülke kartı`))
    expect([...order].sort((a, b) => a - b)).toEqual(order)
    expect(html).not.toContain('disabled=""')
  })

  it('projeksiyon 503: kutu hata satırı ve "Tekrar dene" gösterir, CO₂ kutusu çalışır', () => {
    select(['TUR', 'EGY'])
    const html = rail(dataFor(['TUR', 'EGY'], { projections: failed('İklim projeksiyon verisi henüz hazırlanmadı (HTTP 503).') }))
    expect(html.match(/HTTP 503/g)?.length).toBe(2)
    expect(html.match(/Tekrar dene/g)?.length).toBe(2)
    expect(html).toContain('102 milyon ton CO₂')
    expect(html).not.toContain('Model ortancası')
  })

  it('emisyon verisi eksik yıl: değer uydurulmaz, kayıt yok yazılır', () => {
    select(['TUR', 'CHN'])
    const data = dataFor(['TUR', 'CHN'], {
      co2: ok(emissions('co2', ['TUR', 'CHN'], { CHN: [2025] })),
      perCapita: ok(emissions('co2_per_capita', ['TUR', 'CHN'], { CHN: [2025] })),
    })
    const html = rail(data)
    expect(html).toContain('2025 için Çin kaydı yok; boşluk doldurulmadı.')
    expect(html).toContain('Kişi başına veri yok')
    expect(html).toContain('102 milyon ton CO₂') // Türkiye etkilenmez
    // Tablo sekmesinde de eksik yıl açıkça yazılır.
    useCosmicStore.setState({ countrySheet: 'table' })
    const table = sheet(data)
    expect(table).toContain('Çin: eksik yıllar 2025. Boşluklar doldurulmadı.')
    expect(table).toContain('Veri yok')
  })
})

describe('CountrySheet', () => {
  it('Grafik sekmesi CO₂ seçicilerini, Projeksiyon sekmesi senaryo seçicilerini gösterir', () => {
    select(ALL)
    useCosmicStore.setState({ countrySheet: 'chart' })
    const chart = sheet(dataFor(ALL))
    expect(chart).toContain('Gösterge')
    expect(chart).toContain('İncelenen yıl')
    expect(chart).not.toContain('Senaryo')
    expect(chart).toContain('aria-label="Ülkelerin yıllık CO₂ değerleri"')

    select(ALL, 'future')
    useCosmicStore.setState({ countrySheet: 'projection' })
    const projection = sheet(dataFor(ALL))
    expect(projection).toContain('Senaryo')
    expect(projection).toContain('Projeksiyon yılı')
    expect(projection).not.toContain('Gösterge')
    expect(projection).toContain('Model ortancası')
  })
})

describe('ülke durumu (store)', () => {
  it('ülke seçimi CO₂ ve projeksiyon seçimlerini birlikte, sabit sırada değiştirir', () => {
    select(['USA'])
    useCosmicStore.getState().toggleCountry('TUR')
    expect(useCosmicStore.getState().emissionsSelection.countries).toEqual(['TUR', 'USA'])
    expect(useCosmicStore.getState().futureSelection.countries).toEqual(['TUR', 'USA'])
    useCosmicStore.getState().toggleCountry('USA')
    useCosmicStore.getState().toggleCountry('TUR') // son ülke kaldırılamaz
    expect(useCosmicStore.getState().futureSelection.countries).toEqual(['TUR'])
  })

  it('Projeksiyon sekmesi `future`, diğer sekmeler `emissions` görünümüdür', () => {
    const store = useCosmicStore.getState()
    store.setActiveView('future')
    expect(useCosmicStore.getState().countrySheet).toBe('projection')
    useCosmicStore.getState().setCountrySheet('table')
    expect(useCosmicStore.getState().activeView).toBe('emissions')
    useCosmicStore.getState().setCountrySheet('projection')
    expect(useCosmicStore.getState().activeView).toBe('future')
    // Menüden "Ülkeler" yeniden seçilince kart ve Dünya kalır; alt sayfa kapanır.
    useCosmicStore.getState().setActiveView('emissions')
    expect(useCosmicStore.getState().countrySheet).toBeNull()
    useCosmicStore.getState().setActiveView('home')
    useCosmicStore.getState().setCountrySheet('chart') // ülke görünümü dışında etkisiz
    expect(useCosmicStore.getState().countrySheet).toBeNull()
    expect(useCosmicStore.getState().activeView).toBe('home')
  })

  it('işaret katmanları ve yerleşim', () => {
    expect(markerLayerFor('emissions')).toBe('countries')
    expect(markerLayerFor('future')).toBe('countries')
    expect(markerLayerFor('explore')).toBe('sites')
    expect(markerLayerFor('data')).toBe('sites')
    expect(markerLayerFor('home')).toBeNull()
    expect(leftPanelFor('emissions', false)).toBe('strip')
    expect(boxCenter({ west: 32, south: 39, east: 33, north: 40 })).toEqual({ latitude: 39.5, longitude: 32.5 })
  })
})

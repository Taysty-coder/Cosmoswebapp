import { renderToStaticMarkup } from 'react-dom/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Comparison, Site, SiteAnalysis, VariableId } from '../../analysis/types'
import { initialState, useCosmicStore } from '../../store/useCosmicStore'
import { computeSceneLayout } from '../layout'
import { SiteRail } from './SiteRail'
import { SiteSheet } from './SiteSheet'

// Sunucu render'ında zustand başlangıç durumunu okur; testlerde kanca güncel durumu okusun.
vi.mock('../../store/useCosmicStore', async (importOriginal) => {
  const real = await importOriginal<typeof import('../../store/useCosmicStore')>()
  const store = real.useCosmicStore
  const hook = <T,>(selector: (state: ReturnType<typeof store.getState>) => T) => selector(store.getState())
  return { ...real, useCosmicStore: Object.assign(hook, store) }
})

const noop = () => {}
const site = (id: string, name: string): Site => ({ id, name, latitude: 36.95, longitude: 30.85, description: `${name} açıklaması` })
const SITES = [site('a', 'Antalya — Aksu'), site('b', 'Trabzon — Sürmene')]

function variable(name: VariableId, id: string) {
  const ndvi = name === 'NDVI'
  return {
    variable: name, label: name, unit: ndvi ? 'NDVI' : '°C', unit_note: '', source: 'test',
    data_kind: ndvi ? 'satellite' as const : 'reanalysis' as const, resolution: '',
    coverage: { expected_months: ndvi ? 84 : 300, valid_months: ndvi ? 19 : 300, first_valid: null, last_valid: null },
    anomaly: { id: `anomaly:${id}:${name}`, status: 'ok' as const, unit: '°C', reference: { start_year: 2001, end_year: 2020 }, points: [] },
    annual: ndvi ? [] : [{ year: 2001, n_months: 12, mean: -0.2 }, { year: 2002, n_months: 12, mean: 0.1 }],
    ...(ndvi ? { observations: { period: { start_year: 2019, end_year: 2025 }, points: [{ year: 2019, month: 1, value: 0.4 }, { year: 2019, month: 2, value: null }] } } : {}),
    trend: ndvi
      ? { id: `trend:${id}:${name}`, status: 'insufficient_data' as const, unit: 'NDVI/10 yıl', method: 'm', source: 'test', message: 'NDVI serisi eğilim için kısa.' }
      : {
          id: `trend:${id}:${name}`, status: 'ok' as const, unit: '°C/10 yıl', method: 'm', source: 'test',
          slope_per_decade: 0.63, ci_low: 0.31, ci_high: 0.95, confidence: 0.95, p_value: 0.0004,
          significant: true, direction: 'increasing' as const, n_years: 25, period: { start_year: 2001, end_year: 2025 },
        },
  }
}

function analysisFor(s: Site): SiteAnalysis {
  return {
    site: s, period: { start_year: 2001, end_year: 2025 }, reference: { start_year: 2001, end_year: 2020 },
    variables: { T2M: variable('T2M', s.id), PRECTOTCORR: variable('PRECTOTCORR', s.id), NDVI: variable('NDVI', s.id) },
    fingerprint: { id: `fingerprint:${s.id}`, features: [] },
    notes: [],
  }
}

const comparison: Comparison = {
  id: 'comparison:a:b', same_site: false, period: { start_year: 2001, end_year: 2025 }, reference: { start_year: 2001, end_year: 2020 },
  a: analysisFor(SITES[0]), b: analysisFor(SITES[1]),
  features: [{ id: 'f1', key: 'temperature_trend', kind: 'trend', label: 'Sıcaklık eğilimi', unit: '°C/10 yıl', status: 'ok', a: 0.63, b: 0.41, difference_a_minus_b: 0.22, direction_relation: 'same', ci_overlap: true }],
  notes: [],
}

const rail = () => renderToStaticMarkup(<SiteRail onRetrySites={noop} onRetryAnalysis={noop} />)
const sheet = () => renderToStaticMarkup(<SiteSheet />)

beforeEach(() => {
  useCosmicStore.setState({ ...initialState, sites: SITES, sitesStatus: 'ready', activeView: 'explore' })
})

describe('SiteRail ve SiteCard', () => {
  it('alan seçili değilken yalnızca alan düğmeleri ve yönlendirme görünür', () => {
    const html = rail()
    expect(html).toContain('Antalya — Aksu')
    expect(html).toContain('Trabzon — Sürmene')
    expect(html).toContain('veya bir çalışma alanı seç')
    expect(html).toContain('2 çalışma alanı')
    expect(html).not.toContain('İstasyon')
    expect(sheet()).toBe('')
  })

  it('alan verileri görünümü kapalıyken şerit görünmez', () => {
    useCosmicStore.setState({ activeView: 'data', analysisPanelOpen: false })
    expect(rail()).toBe('')
  })

  it('analiz yüklenirken durum gösterir', () => {
    useCosmicStore.getState().selectSite('a')
    useCosmicStore.setState({ analysis: { status: 'loading', error: null, result: null, comparison: null } })
    expect(rail()).toContain('Bölge özeti yükleniyor')
  })

  it('analiz hatasında tekrar dene düğmesi gösterir', () => {
    useCosmicStore.getState().selectSite('a')
    useCosmicStore.setState({ analysis: { status: 'error', error: 'Backend’e bağlanılamadı.', result: null, comparison: null } })
    const html = rail()
    expect(html).toContain('role="alert"')
    expect(html).toContain('Backend’e bağlanılamadı.')
    expect(html).toContain('Tekrar dene')
  })

  it('kart yanıttaki eğilimi biçimler; NDVI için veri yetersiz ve nedenini yazar', () => {
    useCosmicStore.getState().setActiveView('data')
    useCosmicStore.getState().selectSite('a')
    useCosmicStore.setState({ analysis: { status: 'ready', error: null, result: analysisFor(SITES[0]), comparison: null } })
    const html = rail()
    expect(html).toContain('36.95° K, 30.85° D')
    expect(html).toContain('+0,63 °C/10 yıl')
    expect(html).toContain('+0,31 … +0,95')
    expect(html).toContain('p &lt; 0,001')
    expect(html).toContain('Anlamlı artış eğilimi')
    expect(html).toContain('Veri yetersiz')
    expect(html).toContain('NDVI serisi eğilim için kısa.')
    expect(html).toContain('Eldeki NDVI: 2019–2025 · geçerli ay 19/84')
    expect(html).toContain('NASA POWER yeniden analiz hücresi · MODIS 250 m piksel')
    expect(html.match(/Grafiği aç/g)).toHaveLength(3)
    // Seçim yalnızca kartı açar; grafik ve parmak izi varsayılan görünümde yok.
    expect(useCosmicStore.getState().siteSheet).toBeNull()
    expect(html).not.toContain('Değişimin parmak izi')
    expect(sheet()).toBe('')
  })

  it('karşılaştırmada ikinci alan seçilince alt sayfada iki grafik ve tablo açılır', () => {
    const store = useCosmicStore.getState()
    store.setActiveView('data')
    store.selectSite('a')
    useCosmicStore.getState().setCompareMode(true)
    useCosmicStore.getState().selectSite('b')
    expect(useCosmicStore.getState()).toMatchObject({ selectedSiteId: 'a', compareSiteId: 'b', siteSheet: 'chart' })
    useCosmicStore.setState({ analysis: { status: 'ready', error: null, result: comparison.a, comparison } })

    const card = rail()
    expect(card).toContain('Trabzon — Sürmene ile karşılaştırılıyor')
    expect(card).toContain('Karşılaştırmayı kapat')

    const html = sheet()
    expect(html.match(/aria-label="Alan A"/g)).toHaveLength(1)
    expect(html.match(/aria-label="Alan B"/g)).toHaveLength(1)
    expect(html).toContain('Özellik bazında karşılaştırma')
    expect(html).toContain('İki grafik aynı yatay ve dikey eksenleri kullanır.')
  })

  it('ayrıntı sekmesi parmak izini ve yöntem notunu gösterir', () => {
    useCosmicStore.getState().setActiveView('data')
    useCosmicStore.getState().selectSite('a')
    useCosmicStore.setState({ analysis: { status: 'ready', error: null, result: analysisFor(SITES[0]), comparison: null }, siteSheet: 'detail' })
    const html = sheet()
    expect(html).toContain('Değişimin parmak izi')
    expect(html).toContain('Çözünürlük farkı')
  })

  it('alan görünümünden çıkınca alt sayfa kapanır', () => {
    useCosmicStore.setState({ siteSheet: 'chart' })
    useCosmicStore.getState().setActiveView('home')
    expect(useCosmicStore.getState().siteSheet).toBeNull()
  })

  it('Atlas seçimini Bölgesel Analizler’e taşır ve Atlas’ta yalnızca iklim özeti gösterir', () => {
    const store = useCosmicStore.getState()
    store.selectSite('a')
    useCosmicStore.setState({ analysis: { status: 'ready', error: null, result: analysisFor(SITES[0]), comparison: null } })
    expect(rail()).toContain('Detaylı Analizi Gör')
    expect(rail()).toContain('Sıcaklık eğilimi')
    expect(rail()).not.toContain('Grafiği aç')
    store.setActiveView('data')
    expect(useCosmicStore.getState().selectedSiteId).toBe('a')
    expect(rail()).toContain('Grafiği aç')
  })
})

describe('alt sayfa yerleşimi', () => {
  it('alt sayfa açıkken Dünya üstteki boşluğa çıkar ve diske sığar', () => {
    const base = { width: 1366, height: 768, activeView: 'explore' as const, analysisPanelOpen: false, chatMode: 'collapsed' as const, rem: 16 }
    const closed = computeSceneLayout(base)
    const open = computeSceneLayout({ ...base, bottomSheet: true })
    expect(closed.centerY).toBe(0.5)
    expect(open.centerY).toBeLessThan(0.5)
    expect(open.scale).toBeGreaterThanOrEqual(closed.scale)
    expect(open.centerX).toBe(closed.centerX)
    // Alt sayfa yalnızca sol şerit varken etkilidir.
    expect(computeSceneLayout({ ...base, activeView: 'about', bottomSheet: true }).centerY).toBe(0.5)
  })
})

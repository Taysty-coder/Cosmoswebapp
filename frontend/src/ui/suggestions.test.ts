import { describe, expect, it } from 'vitest'
import { buildSuggestions, suggestionHeading, suggestionKind, type SuggestionContext } from './suggestions'

const base: SuggestionContext = {
  activeView: 'home', siteName: null, compareSiteName: null, variable: 'T2M', period: null,
  countries: ['TUR', 'CHN', 'EGY', 'USA'], startYear: 2001, endYear: 2025, scenario: 'ssp245', projectionYear: 2050,
}
const site = { siteName: 'Ankara (Gölbaşı güneyi)', period: { start: 2001, end: 2025 } }

const CONTEXTS: [string, SuggestionContext, string][] = [
  ['ana sayfa', base, 'home'],
  ['ana sayfa, alan seçili olsa da genel', { ...base, ...site }, 'home'],
  ['keşfet, seçim yok', { ...base, activeView: 'explore' }, 'home'],
  ['tek alan, sıcaklık', { ...base, ...site, activeView: 'explore' }, 'site'],
  ['tek alan, yağış', { ...base, ...site, activeView: 'data', variable: 'PRECTOTCORR' }, 'site'],
  ['tek alan, NDVI', { ...base, ...site, activeView: 'explore', variable: 'NDVI' }, 'site'],
  ['tam ekran sohbet, alan seçili', { ...base, ...site, activeView: 'astra' }, 'site'],
  ['iki alan', { ...base, ...site, activeView: 'explore', compareSiteName: 'Trabzon (iç kesim)' }, 'compare'],
  ['tek ülke', { ...base, activeView: 'emissions', countries: ['EGY'] }, 'country'],
  ['çok ülke', { ...base, activeView: 'emissions' }, 'countries'],
  ['projeksiyon görünümü', { ...base, activeView: 'future' }, 'countries'],
  ['bulgular', { ...base, activeView: 'discoveries' }, 'findings'],
]

describe('buildSuggestions', () => {
  it.each(CONTEXTS)('%s: tam 3 öğe, yer tutucu yok', (_name, context, kind) => {
    expect(suggestionKind(context)).toBe(kind)
    const items = buildSuggestions(context)
    expect(items).toHaveLength(3)
    expect(new Set(items.map((item) => item.id)).size).toBe(3)
    expect(suggestionHeading(context)).not.toBe('')
    for (const item of items) {
      expect(item.label).not.toBe('')
      expect(item.message).not.toBe('')
      expect(item.label + item.message).not.toMatch(/[{}]|null|undefined/)
    }
  })

  it.each(CONTEXTS)('%s: ölçüm değeri içermez (rakam yalnızca yıl ve senaryo adı)', (_name, context) => {
    for (const { message } of buildSuggestions(context)) {
      const stripped = message.replace(/SSP\d-\d\.\d/g, '').replace(/\b(?:19|20)\d{2}\b/g, '')
      expect(stripped).not.toMatch(/\d/)
    }
  })

  it('alan seçilince soruları alan adıyla ve değişkene göre yazar', () => {
    const [first, second, third] = buildSuggestions({ ...base, ...site, activeView: 'explore' }).map((item) => item.message)
    expect(first).toBe('Ankara (Gölbaşı güneyi) için 2001–2025 sıcaklık eğilimi anlamlı mı?')
    expect(second).toBe('Ankara (Gölbaşı güneyi) alanında yağış ve bitki örtüsü (NDVI) nasıl değişti?')
    expect(third).toContain('en çok ayrışan alanı bul')
    const rain = buildSuggestions({ ...base, ...site, activeView: 'explore', variable: 'PRECTOTCORR' })
    expect(rain[0].message).toContain('yağış eğilimi')
    expect(rain[1].message).toContain('sıcaklık ve bitki örtüsü (NDVI)')
  })

  it('NDVI için eğilim ve dönem iddiası taşımaz', () => {
    const [first] = buildSuggestions({ ...base, ...site, activeView: 'explore', variable: 'NDVI' })
    expect(first.message).toBe('Ankara (Gölbaşı güneyi) için bitki örtüsü (NDVI) verisi ne gösteriyor?')
  })

  it('analiz yüklenmeden dönem yazmaz', () => {
    const [first] = buildSuggestions({ ...base, siteName: 'Ankara', activeView: 'explore' })
    expect(first.message).toBe('Ankara için sıcaklık eğilimi anlamlı mı?')
  })

  it('iki alanı ve ülkeleri adıyla, seçili yıl ve senaryoyla sorar', () => {
    const pair = buildSuggestions({ ...base, ...site, activeView: 'explore', compareSiteName: 'Trabzon (iç kesim)' })
    expect(pair[0].message).toBe('Ankara (Gölbaşı güneyi) ile Trabzon (iç kesim) alanlarını sıcaklık açısından karşılaştır.')
    const one = buildSuggestions({ ...base, activeView: 'emissions', countries: ['EGY'], startYear: 2010, scenario: 'ssp370', projectionYear: 2080 })
    expect(one.map((item) => item.message)).toEqual([
      'Mısır için 2010–2025 CO₂ değişimini özetle.',
      'Mısır emisyonunu yüzde yirmi azaltırsa ne kadar eder?',
      'Mısır için 2080 yılı SSP3-7.0 sıcaklık projeksiyonunu yorumla.',
    ])
    expect(buildSuggestions({ ...base, activeView: 'future' })[0].message).toContain('Türkiye, Çin, Mısır, ABD')
  })

  it('seçim değişince kimlikler değişir', () => {
    const ids = (context: SuggestionContext) => buildSuggestions(context).map((item) => item.id)
    const ankara = { ...base, ...site, activeView: 'explore' as const }
    expect(ids(ankara)).not.toEqual(ids({ ...ankara, siteName: 'Trabzon (iç kesim)' }))
    expect(ids(ankara)).not.toEqual(ids({ ...ankara, variable: 'NDVI' }))
    expect(ids(ankara)).not.toEqual(ids({ ...ankara, compareSiteName: 'Trabzon (iç kesim)' }))
    const countries = { ...base, activeView: 'emissions' as const }
    expect(ids(countries)).not.toEqual(ids({ ...countries, countries: ['TUR', 'CHN'] }))
    expect(ids(countries)).not.toEqual(ids({ ...countries, projectionYear: 2080 }))
    expect(ids(ankara)).toEqual(ids({ ...ankara }))
  })
})

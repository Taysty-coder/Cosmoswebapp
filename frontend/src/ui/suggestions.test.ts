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
      expect(item.detail).not.toBe('')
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
    expect(first).toContain('Ankara (Gölbaşı güneyi) için 2001–2025 sıcaklık')
    expect(first).toContain('belirsizliğini')
    expect(second).toContain('yağış ve bitki örtüsü (NDVI)')
    expect(second).toContain('korelasyonu neden olarak sunma')
    expect(third).toContain('2030')
    expect(third).toContain('koşullu değişimi')
    const rain = buildSuggestions({ ...base, ...site, activeView: 'explore', variable: 'PRECTOTCORR' })
    expect(rain[0].message).toContain('yağış değişimini')
    expect(rain[1].message).toContain('sıcaklık ve bitki örtüsü (NDVI)')
  })

  it('NDVI için uzun dönem veya desteklenmeyen sayısal tahmin vaat etmez', () => {
    const [first, , third] = buildSuggestions({ ...base, ...site, activeView: 'explore', variable: 'NDVI' })
    expect(first.message).toContain('uzun dönem eğilimi çıkarma')
    expect(first.message).not.toContain('2001–2025')
    expect(third.message).toContain('desteklenen bir model yoksa')
    expect(third.message).not.toContain('2030')
  })

  it('yağış sorusu veri/model gereksinimini sorar; sıcaklık devam senaryosunu vaat etmez', () => {
    const [, , third] = buildSuggestions({ ...base, ...site, activeView: 'data', variable: 'PRECTOTCORR' })
    expect(third.message).toContain('yağış')
    expect(third.message).toContain('ek veri ve modelleri')
    expect(third.message).not.toContain('2030')
  })

  it('analiz yüklenmeden dönem yazmaz', () => {
    const [first] = buildSuggestions({ ...base, siteName: 'Ankara', activeView: 'explore' })
    expect(first.message).toContain('Ankara için sıcaklık değişimini')
    expect(first.message).not.toMatch(/20\d\d/)
  })

  it('iki alanı ve ülkeleri adıyla, seçili yıl ve senaryoyla sorar', () => {
    const pair = buildSuggestions({ ...base, ...site, activeView: 'explore', compareSiteName: 'Trabzon (iç kesim)' })
    expect(pair[0].message).toContain('Ankara (Gölbaşı güneyi) ile Trabzon (iç kesim) alanlarını sıcaklık açısından karşılaştır.')
    expect(pair[2].message).toContain('Her alanın bölgesel gelecek değerlendirmesini')
    expect(pair[2].message).toContain('belirsizlik aralıklarını')
    const one = buildSuggestions({ ...base, activeView: 'emissions', countries: ['EGY'], startYear: 2010, scenario: 'ssp370', projectionYear: 2080 })
    expect(one[0].message).toContain('Mısır için 2010–2025 CO₂')
    expect(one[0].message).toContain('kişi başına')
    expect(one[1].message).toContain('2080 yılı SSP3-7.0')
    expect(one[1].message).toContain('ülke ortalaması')
    expect(one[2].message).toContain('SSP3-7.0 ve SSP1-2.6')
    expect(buildSuggestions({ ...base, activeView: 'future' })[0].message).toContain('Türkiye, Çin, Mısır, ABD')
  })

  it('düşük emisyon seçiliyse karşılaştırma için farklı bir senaryo sorar', () => {
    const one = buildSuggestions({ ...base, activeView: 'future', countries: ['TUR'], scenario: 'ssp126' })
    expect(one[2].message).toContain('SSP1-2.6 ve SSP3-7.0')
    expect(one[2].message).toContain('ayrı ayrı incele')
  })

  it('bölgesel gelecek ufkunu ülke modelinin yılından ayırır', () => {
    const regional = buildSuggestions({ ...base, ...site, activeView: 'explore', projectionYear: 2100 })
    expect(regional[2].message).toContain('2030')
    expect(regional[2].message).not.toContain('2100')
    const country = buildSuggestions({ ...base, activeView: 'emissions', projectionYear: 2100 })
    expect(country[1].message).toContain('2100')
  })

  it('seçim değişince kimlikler değişir', () => {
    const ids = (context: SuggestionContext) => buildSuggestions(context).map((item) => item.id)
    const ankara = { ...base, ...site, activeView: 'explore' as const }
    expect(ids(ankara)).not.toEqual(ids({ ...ankara, siteName: 'Trabzon (iç kesim)' }))
    expect(ids(ankara)).not.toEqual(ids({ ...ankara, variable: 'NDVI' }))
    expect(ids(ankara)).not.toEqual(ids({ ...ankara, compareSiteName: 'Trabzon (iç kesim)' }))
    expect(ids(ankara)).not.toEqual(ids({ ...ankara, period: { start: 2010, end: 2025 } }))
    const countries = { ...base, activeView: 'emissions' as const }
    expect(ids(countries)).not.toEqual(ids({ ...countries, countries: ['TUR', 'CHN'] }))
    expect(ids(countries)).not.toEqual(ids({ ...countries, projectionYear: 2080 }))
    expect(ids(ankara)).toEqual(ids({ ...ankara }))
  })
})

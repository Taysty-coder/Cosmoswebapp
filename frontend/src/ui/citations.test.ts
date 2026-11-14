import { describe, expect, it } from 'vitest'
import type { Finding } from '../store/types'
import { parseCitations } from './citations'

const trend: Finding = { id: 'trend:ankara-golbasi:T2M', kind: 'trend', title: 'Sıcaklık eğilimi', summary: '+0,66 °C/10 yıl' }
const rate: Finding = { id: 'rate:ankara-golbasi:high_temperature', kind: 'rate', title: 'Oran', summary: '%24,3' }

describe('parseCitations', () => {
  it('bilinen kimlikleri sırayla numaralar ve tekrar edeni aynı numarayla gösterir', () => {
    const { parts, cited } = parseCitations(
      `Isınma var [${trend.id}]. Sıcak aylar arttı [${rate.id}, ${trend.id}].`, [rate, trend])
    expect(cited).toEqual([trend, rate])
    expect(parts.map((part) => part.type === 'text' ? part.text : part.number))
      .toEqual(['Isınma var ', 1, '. Sıcak aylar arttı ', 2, 1, '.'])
  })

  it('hesaplanmamış bir kimliği kanıt gibi göstermez', () => {
    const text = `Uydurma [trend:mars:T2M] ve dizi [1, 2] ile karışık [${trend.id}, trend:yok:T2M].`
    const { parts, cited } = parseCitations(text, [trend])
    expect(cited).toEqual([])
    expect(parts).toEqual([{ type: 'text', text }])
  })

  it('bulgu yokken metni olduğu gibi bırakır', () => {
    expect(parseCitations('Merhaba [x]')).toEqual({ parts: [{ type: 'text', text: 'Merhaba [x]' }], cited: [] })
  })
})

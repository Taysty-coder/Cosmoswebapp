import { useEffect, useState } from 'react'
import { sendChatMessage } from '../api/chat'
import { useCosmicStore } from '../store/useCosmicStore'
import { fetchReductions, type Country, type ReductionsResult } from './types'

const format = (n: number) => n.toLocaleString('tr-TR', { maximumFractionDigits: 3 })

/** Seçilen yılın kayıtlı değerine uygulanan aritmetik azaltım. Sayıları backend hesaplar. */
export function ReductionView({ data }: { data: ReductionsResult }) {
  const unit = data.metric === 'co2' ? 'Milyon ton CO₂' : 'Ton CO₂/kişi'
  return <>
    <div className="mt-2 overflow-x-auto pb-2"><table className="w-full min-w-max text-left text-xs [&_td]:whitespace-nowrap [&_td]:pr-4 [&_th]:pr-4">
      <caption className="mb-2 text-left text-metal">{data.year} · {unit} · azaltılan → kalan</caption>
      <thead><tr className="border-b border-metal/20"><th className="py-2">Ülke</th><th>{data.year} değeri</th>
        {data.percents.map(p => <th key={p}>%{p} azaltım</th>)}</tr></thead>
      <tbody>{data.countries.map(c => <tr key={c.iso} className="border-b border-metal/10">
        <th className="py-2 font-normal">{c.name}</th>
        {c.value === null ? <td colSpan={data.percents.length + 1}>Veri yok; senaryo üretilmedi.</td> : <>
          <td>{format(c.value)}</td>
          {c.scenarios.map(s => <td key={s.percent}>−{format(s.reduced)} → {format(s.remaining)}</td>)}
        </>}
      </tr>)}</tbody>
    </table></div>
    <p className="mt-2 text-[11px] leading-relaxed text-metal">{data.notes.join(' ')}</p>
  </>
}

export function ReductionTable({ countries, year, metric }: { countries: Country[]; year: number; metric: 'co2' | 'co2_per_capita' }) {
  const key = JSON.stringify({ countries, year, metric })
  const [retry, setRetry] = useState(0)
  const [response, setResponse] = useState<{ key: string; data?: ReductionsResult; error?: string } | null>(null)
  useEffect(() => {
    const controller = new AbortController()
    let live = true
    fetchReductions(JSON.parse(key), controller.signal)
      .then(data => { if (live) setResponse({ key, data }) })
      .catch(error => { if (live) setResponse({ key, error: String(error.message ?? error) }) })
    return () => { live = false; controller.abort() }
  }, [key, retry])
  const current = response?.key === key ? response : null
  const openChat = useCosmicStore(s => s.openChat)
  const chatLoading = useCosmicStore(s => s.chat.isLoading)
  return <section aria-labelledby="reduction-title" className="mt-5 border-t border-electric/15 pt-4">
    <h3 id="reduction-title" className="text-xs text-cyan">Matematiksel azaltım senaryosu</h3>
    {current?.error ? <div role="alert" className="mt-2 text-xs text-amber-200">{current.error}<button className="ml-3 underline" onClick={() => setRetry(retry + 1)}>Tekrar dene</button></div>
      : !current?.data ? <p role="status" className="mt-2 text-xs text-metal">Senaryo hesaplanıyor…</p>
      : <><ReductionView data={current.data} />
        <button disabled={chatLoading} className="mt-3 rounded border border-cyan/50 px-3 py-2 text-xs text-cyan disabled:opacity-50" onClick={() => { openChat(); void sendChatMessage('İncelenen yıl için azaltım senaryosu tablosunu gerçek bulgulara dayanarak açıkla. Bunun tahmin veya hedef olmadığını belirt.') }}>ASTRA ile senaryoyu yorumla</button></>}
  </section>
}

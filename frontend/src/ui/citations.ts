import type { Finding } from '../store/types'

export type TextPart = { type: 'text'; text: string } | { type: 'cite'; number: number; finding: Finding }

/**
 * ASTRA'nın metnindeki `[bulgu-kimliği]` atıflarını numaralı işaretlere çevirir.
 *
 * Yalnızca backend'in bu cevapta gerçekten hesapladığı bulgular atıf sayılır; bilinmeyen
 * bir kimlik kanıt gibi gösterilmez, metinde olduğu gibi kalır. Bir köşeli parantezde
 * virgülle ayrılmış birden çok kimlik olabilir.
 */
export function parseCitations(text: string, findings: Finding[] = []): { parts: TextPart[]; cited: Finding[] } {
  const known = new Map(findings.map((finding) => [finding.id, finding]))
  const cited: Finding[] = []
  const parts: TextPart[] = []
  const push = (chunk: string) => {
    if (!chunk) return
    const last = parts[parts.length - 1]
    if (last?.type === 'text') last.text += chunk
    else parts.push({ type: 'text', text: chunk })
  }
  let cursor = 0
  for (const match of text.matchAll(/\[([^[\]\n]{1,400})\]/g)) {
    const ids = match[1].split(/[,;\s]+/).filter(Boolean)
    if (ids.length === 0 || !ids.every((id) => known.has(id))) continue
    push(text.slice(cursor, match.index))
    for (const id of ids) {
      const finding = known.get(id)!
      if (!cited.includes(finding)) cited.push(finding)
      parts.push({ type: 'cite', number: cited.indexOf(finding) + 1, finding })
    }
    cursor = match.index + match[0].length
  }
  push(text.slice(cursor))
  return { parts, cited }
}

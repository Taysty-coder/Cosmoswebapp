import type { Finding } from '../store/types'

export interface NumberToken { text: string; start: number; end: number; key: string }

/** Conservative lexical check, not a claim that matching numbers prove the sentence. */
export function numberTokens(text: string): NumberToken[] {
  const ignored = [...text.matchAll(/\[[a-zA-Z_][a-zA-Z0-9_:-]*(?:[,;\s]+[a-zA-Z_][a-zA-Z0-9_:-]*)*\]|\b(?:MERRA-2|MOD13Q1|T2M)\b|^\s*\d+[.)](?=\s)/gm)]
  const pattern = /\b\d{4}\s*[–—-]\s*\d{4}\b|[+−-]?\d+(?:[.,]\d+)?/g
  return [...text.matchAll(pattern)].filter((m) =>
    !ignored.some((i) => m.index >= i.index && m.index < i.index + i[0].length),
  ).map((m) => ({
    text: m[0], start: m.index, end: m.index + m[0].length,
    key: /^\d{4}\s*[–—-]\s*\d{4}$/.test(m[0])
      ? m[0].replace(/\s/g, '').replace(/[–—]/g, '-')
      : String(Number(m[0].replace('−', '-').replace(',', '.'))),
  }))
}

export function unsupportedNumbers(text: string, findings: Finding[] = []): NumberToken[] {
  const known = new Set(findings.flatMap((finding) => numberTokens(finding.summary).map((t) => t.key)))
  for (const key of [...known]) {
    if (/^\d{4}-\d{4}$/.test(key)) key.split('-').forEach((year) => known.add(year))
  }
  return numberTokens(text).filter((token) => !known.has(token.key))
}
